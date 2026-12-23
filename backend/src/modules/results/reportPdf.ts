// Report cards as PDF files (A4, one or more pages per student), drawn with pdfkit.
// The same figures as the report card page: both come from reportCard() in report.ts.
//
// The letterhead is backend/assets/letterhead.jpg, a copy of the website's
// frontend/src/assets/images/letterhead.jpg (kept out of Git like the other school
// images). Without it the PDF starts with the school's name in plain text.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import type { Types } from "mongoose";
import { ProfilePhoto } from "../profile/profilePhoto.model.js";
import type { ReportCardResult } from "./report.js";

const LETTERHEAD_FILE = fileURLToPath(new URL("../../../assets/letterhead.jpg", import.meta.url));

const PAGE = { width: 595.28, height: 841.89 }; // A4 in points
const MARGIN = 40;
const CONTENT_WIDTH = PAGE.width - 2 * MARGIN;
const BOTTOM = PAGE.height - 50; // leave room for the footer line
const GREY = "#555555";
const LINE = "#bbbbbb";

const TYPE_NAMES: Record<string, string> = { cat: "CAT", exam: "Exam", other: "Other" }; // as typeNames in the frontend

export type ReportPage = { card: ReportCardResult; photo?: Buffer };

// The built-in PDF fonts only have the Windows-1252 characters (English and Western European
// letters, curly quotes, dashes). One character outside them garbles the whole line, so
// others lose their accent (Ŵ → W) or are dropped (e.g. emoji).
const EXTRA_CHARS = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
const drawable = (ch: string) => {
  const code = ch.codePointAt(0) ?? 0;
  return ch === "\n" || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || EXTRA_CHARS.includes(ch);
};
export function pdfText(text: string) {
  return [...text]
    .map((ch) => (drawable(ch) ? ch : ch.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")))
    .join("")
    .split("")
    .filter(drawable)
    .join("");
}

// Every piece of text on the card, made drawable.
const drawableCard = (card: ReportCardResult): ReportCardResult =>
  JSON.parse(JSON.stringify(card), (_key, value) => (typeof value === "string" ? pdfText(value) : value));

// Her passport photo's bytes (JPEG), if she has one.
export async function photoBytes(id: Types.ObjectId | null | undefined) {
  if (!id) return undefined;
  const photo = await ProfilePhoto.findById(id).select("data").lean();
  return photo?.data ? Buffer.from(photo.data as unknown as Uint8Array) : undefined;
}

// The letterhead, read once per PDF and embedded once however many pages use it.
// (pdfkit's openImage() isn't in its type definitions.)
type OpenedImage = { width: number; height: number };
const openImage = (doc: PDFKit.PDFDocument, data: Buffer) =>
  (doc as unknown as { openImage: (src: Buffer) => OpenedImage }).openImage(data);

function drawLetterhead(doc: PDFKit.PDFDocument, letterhead: OpenedImage | null) {
  if (letterhead) {
    const height = (CONTENT_WIDTH * letterhead.height) / letterhead.width;
    doc.image(letterhead as unknown as Buffer, MARGIN, 30, { width: CONTENT_WIDTH });
    doc.y = 30 + height + 4;
  } else {
    doc.font("Helvetica-Bold").fontSize(18).fillColor("black").text("Petal Girls Senior School", MARGIN, 36, { align: "center", width: CONTENT_WIDTH });
    doc.font("Helvetica").fontSize(9).fillColor(GREY).text("P.O. Box 659 – 20117, Naivasha, Kenya", { align: "center", width: CONTENT_WIDTH });
    doc.moveDown(0.5);
    doc.moveTo(MARGIN, doc.y).lineTo(PAGE.width - MARGIN, doc.y).lineWidth(1).strokeColor("black").stroke();
    doc.moveDown(0.8);
  }
}

function drawDetails(doc: PDFKit.PDFDocument, { card, photo }: ReportPage) {
  const { student, report } = card;
  doc.font("Helvetica-Bold").fontSize(14).fillColor("black").text("REPORT CARD", MARGIN, doc.y, { align: "center", width: CONTENT_WIDTH });
  doc.moveDown(0.6);

  const top = doc.y;
  const rows: [string, string][] = [
    ["Student", student.name],
    ["Admission No.", student.admissionNo],
    ["Class", student.className ?? "Not recorded"],
  ];
  if (student.pathway) rows.push(["Pathway", student.pathway]);
  if (report) rows.push(["Term", `Term ${report.term}, ${report.year}`]);

  let y = top;
  for (const [label, value] of rows) {
    doc.font("Helvetica-Bold").fontSize(10).fillColor(GREY).text(label, MARGIN, y, { width: 90 });
    doc.font("Helvetica").fontSize(10).fillColor("black").text(value, MARGIN + 95, y, { width: 320 });
    y = doc.y + 3;
  }

  // Passport photo on the right (420 × 540 as saved, so 66 × 85 points keeps its shape).
  let bottom = y;
  if (photo) {
    try {
      doc.image(photo, PAGE.width - MARGIN - 66, top, { width: 66, height: 85 });
      bottom = Math.max(bottom, top + 85);
    } catch {
      // A photo pdfkit can't read is left out rather than failing the whole report.
    }
  }
  doc.y = bottom + 8;
}

// The marks table. Columns: subject, one per assessment, term %, level, points.
function drawTable(doc: PDFKit.PDFDocument, report: NonNullable<ReportCardResult["report"]>) {
  const subjectWidth = report.assessments.length > 3 ? 115 : 150; // narrower when many assessments share the row
  const endWidths = [48, 38, 40]; // Term %, Level, Points
  const assessmentWidth =
    report.assessments.length > 0
      ? (CONTENT_WIDTH - subjectWidth - endWidths.reduce((a, b) => a + b, 0)) / report.assessments.length
      : 0;
  const widths = [subjectWidth, ...report.assessments.map(() => assessmentWidth), ...endWidths];
  const xs = widths.map((_, i) => MARGIN + widths.slice(0, i).reduce((a, b) => a + b, 0));
  const pad = 3.5;

  // Draws one row of cells, each a main line and an optional small grey line under it.
  // Returns the row's height; with `measure` it only measures.
  const row = (cells: { text: string; small?: string; bold?: boolean }[], y: number, options: { fill?: string; measure?: boolean } = {}) => {
    const heights = cells.map((cell, i) => {
      const width = widths[i] - 2 * pad;
      doc.font(cell.bold ? "Helvetica-Bold" : "Helvetica").fontSize(9);
      let h = doc.heightOfString(cell.text || " ", { width });
      if (cell.small) h += doc.font("Helvetica").fontSize(7.5).heightOfString(cell.small, { width }) + 1;
      return h;
    });
    const height = Math.max(...heights) + 2 * pad;
    if (options.measure) return height;

    if (options.fill) doc.rect(MARGIN, y, CONTENT_WIDTH, height).fillColor(options.fill).fill();
    cells.forEach((cell, i) => {
      const width = widths[i] - 2 * pad;
      const align = i === 0 ? "left" : "center";
      doc.font(cell.bold ? "Helvetica-Bold" : "Helvetica").fontSize(9).fillColor("black");
      doc.text(cell.text, xs[i] + pad, y + pad, { width, align });
      if (cell.small) doc.font("Helvetica").fontSize(7.5).fillColor(GREY).text(cell.small, xs[i] + pad, doc.y + 1, { width, align });
    });
    doc.moveTo(MARGIN, y + height).lineTo(PAGE.width - MARGIN, y + height).lineWidth(0.5).strokeColor(LINE).stroke();
    return height;
  };

  const header = [
    { text: "Subject", bold: true },
    ...report.assessments.map((a) => ({ text: a.name, small: `${TYPE_NAMES[a.type] ?? a.type} · /${a.outOf} · ${a.weight}%`, bold: true })),
    { text: "Term %", bold: true },
    { text: "Level", bold: true },
    { text: "Points", bold: true },
  ];

  let y = doc.y;
  const drawHeader = () => {
    doc.moveTo(MARGIN, y).lineTo(PAGE.width - MARGIN, y).lineWidth(0.5).strokeColor(LINE).stroke();
    y += row(header, y, { fill: "#eeeeee" });
  };
  drawHeader();

  for (const s of report.subjects) {
    const cells = [
      { text: s.name, small: s.comments.length > 0 ? s.comments.join(" · ") : undefined },
      ...report.assessments.map((a) => {
        const score = s.scores[a.id];
        return { text: score ? `${score.score} (${Math.round(score.percent)}%)` : "–" };
      }),
      { text: s.percent === null ? "–" : String(s.percent) },
      { text: s.level ?? "–", bold: true },
      { text: s.points === undefined ? "–" : String(s.points) },
    ];
    // A long report carries on over the page, with the header again.
    if (y + row(cells, y, { measure: true }) > BOTTOM) {
      doc.addPage();
      y = MARGIN;
      drawHeader();
    }
    y += row(cells, y);
  }

  const overall = report.overall;
  y += row(
    [
      { text: `Overall (${overall.subjectsGraded} subject${overall.subjectsGraded === 1 ? "" : "s"})`, bold: true },
      ...report.assessments.map(() => ({ text: "" })),
      { text: overall.percent === null ? "–" : String(overall.percent), bold: true },
      { text: overall.level ?? "–", bold: true },
      { text: overall.meanPoints === null ? "–" : String(overall.meanPoints), small: "mean", bold: true },
    ],
    y,
    { fill: "#f5f5f5" },
  );
  doc.y = y + 12;
}

// Moves to a new page when the next block won't fit.
function makeRoom(doc: PDFKit.PDFDocument, height: number) {
  if (doc.y + height > BOTTOM) {
    doc.addPage();
    doc.y = MARGIN;
  }
}

function drawRemarks(doc: PDFKit.PDFDocument, remarks: { classTeacher?: string; principal?: string }) {
  const items: [string, string | undefined][] = [
    ["Class teacher's remark", remarks.classTeacher],
    ["Principal's remark", remarks.principal],
  ];
  for (const [label, text] of items) {
    if (!text) continue;
    doc.font("Helvetica").fontSize(10);
    const textHeight = doc.heightOfString(text, { width: CONTENT_WIDTH - 16 });
    makeRoom(doc, textHeight + 34);
    doc.font("Helvetica-Bold").fontSize(10).fillColor("black").text(label, MARGIN, doc.y);
    const top = doc.y + 3;
    doc.rect(MARGIN, top, CONTENT_WIDTH, textHeight + 12).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.font("Helvetica").fontSize(10).fillColor("black").text(text, MARGIN + 8, top + 6, { width: CONTENT_WIDTH - 16 });
    doc.y = top + textHeight + 12 + 10;
  }
}

function drawKey(doc: PDFKit.PDFDocument, report: NonNullable<ReportCardResult["report"]>) {
  const levels = report.bands.map((b, i) => `${b.code} ${b.min}–${i === 0 ? 100 : report.bands[i - 1].min - 1}%`).join(", ");
  const text =
    "Term % is the weighted average of the term's assessments; a missed assessment is left out rather than " +
    `counted as zero. Levels: ${levels}.`;
  doc.font("Helvetica").fontSize(8);
  makeRoom(doc, doc.heightOfString(text, { width: CONTENT_WIDTH }) + 6);
  doc.fillColor(GREY).text(text, MARGIN, doc.y, { width: CONTENT_WIDTH });
}

// Lines for the class teacher's and principal's signatures with dates, and a box for the
// school stamp, kept together on one page.
function drawSignatures(doc: PDFKit.PDFDocument) {
  const height = 86;
  makeRoom(doc, height + 16);
  const top = doc.y + 16;
  const stampWidth = 150;
  const linesWidth = CONTENT_WIDTH - stampWidth - 20;
  const dateWidth = 110;
  const signWidth = linesWidth - dateWidth - 16;

  const signatureRow = (label: string, y: number) => {
    doc.font("Helvetica").fontSize(9).fillColor("black");
    doc.text(label, MARGIN, y, { width: signWidth, lineBreak: false });
    doc.text("Date", MARGIN + signWidth + 16, y, { width: dateWidth, lineBreak: false });
    const lineY = y + 30;
    doc.moveTo(MARGIN, lineY).lineTo(MARGIN + signWidth, lineY).lineWidth(0.5).strokeColor("black").stroke();
    doc.moveTo(MARGIN + signWidth + 16, lineY).lineTo(MARGIN + linesWidth, lineY).stroke();
  };
  signatureRow("Class teacher's signature", top);
  signatureRow("Principal's signature", top + 46);

  const stampX = PAGE.width - MARGIN - stampWidth;
  doc.rect(stampX, top, stampWidth, height).lineWidth(0.5).dash(3, { space: 3 }).strokeColor(GREY).stroke().undash();
  doc.font("Helvetica").fontSize(8).fillColor(GREY).text("School stamp", stampX, top + 4, { width: stampWidth, align: "center", lineBreak: false });
  doc.y = top + height;
}

// A line at the foot of every page: who it is for and the date it was made.
function drawFooters(doc: PDFKit.PDFDocument, footers: string[]) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    doc.font("Helvetica").fontSize(7.5).fillColor(GREY);
    // Writing below the bottom margin would start a new page, so lift the margin first.
    doc.page.margins.bottom = 0;
    doc.text(footers[i] ?? "", MARGIN, PAGE.height - 32, { width: CONTENT_WIDTH, align: "center", lineBreak: false });
  }
}

const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

// Builds one PDF holding every given report card, each starting on a new page.
export function reportCardsPdf(pages: ReportPage[]): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true, info: { Title: "Report cards", Author: "Petal Girls Senior School" } });
  const letterhead = existsSync(LETTERHEAD_FILE) ? openImage(doc, readFileSync(LETTERHEAD_FILE)) : null;
  if (pages.length === 1) {
    const { student, report } = pages[0].card;
    doc.info.Title = `Report card: ${student.name}${report ? `, Term ${report.term} ${report.year}` : ""}`;
  }

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const footers: string[] = [];
  const printed = today();
  pages.forEach((original, index) => {
    const page = { ...original, card: drawableCard(original.card) };
    if (index > 0) doc.addPage();
    const firstPage = doc.bufferedPageRange().count - 1;
    const { student, report } = page.card;

    drawLetterhead(doc, letterhead);
    drawDetails(doc, page);
    if (!report) {
      doc.font("Helvetica").fontSize(10).fillColor(GREY).text("No results have been published yet.", MARGIN, doc.y);
    } else {
      // Staff can download marks students can't see yet: say so, so a draft isn't handed out by mistake.
      const unreleased = report.assessments.filter((a) => !a.released).map((a) => a.name);
      if (unreleased.length > 0) {
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#b00020")
          .text(`Draft: ${unreleased.join(", ")} ${unreleased.length === 1 ? "is" : "are"} not released to students and parents yet.`, MARGIN, doc.y, { width: CONTENT_WIDTH });
        doc.moveDown(0.5);
      }
      drawTable(doc, report);
      drawRemarks(doc, report.remarks);
      drawKey(doc, report);
      drawSignatures(doc);
    }

    const pageCount = doc.bufferedPageRange().count - firstPage;
    for (let i = 0; i < pageCount; i++) {
      const pageNote = pageCount > 1 ? ` · page ${i + 1} of ${pageCount}` : "";
      footers.push(`${student.name} (${student.admissionNo})${report ? ` · Term ${report.term}, ${report.year}` : ""}${pageNote} · printed ${printed}`);
    }
  });

  drawFooters(doc, footers);
  doc.end();
  return done;
}
