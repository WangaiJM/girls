// Bulk import of students from a CSV file (the template is downloadable on the Import page).
//
// Every row is checked first. With dryRun the checks are returned as a preview and nothing
// is saved; without it, the rows that passed are saved. Rows whose admission number is
// already in the system are skipped, never overwritten.
//
// Columns (only the first four are required):
//   admission_no, first_name, last_name, grade, middle_name, date_of_birth, stream, pathway,
//   subjects, admission_year, residence, parent_first_name, parent_last_name, parent_email, parent_phone
import bcrypt from "bcryptjs";
import type { Types } from "mongoose";
import { z } from "zod";
import { ApiError } from "../../utils/ApiError.js";
import { csvToRecords, parseCsv } from "../../utils/csv.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { Subject, matchSubjectNames } from "../subjects/subject.model.js";
import { User } from "../users/user.model.js";
import { PATHWAYS, Student } from "./student.model.js";

const REQUIRED_COLUMNS = ["admission_no", "first_name", "last_name", "grade"];
const MAX_ROWS = 2000;

type ImportOptions = {
  year: number; // academic year whose classes the "stream" column is matched against
  createLogins: boolean; // also create a student login for each new student
  tempPassword: string; // for every new account (student logins and new parents)
  dryRun: boolean;
};

export type ImportRow = {
  line: number; // line in the file, counting the header as line 1
  admissionNo: string;
  name: string;
  action: "create" | "skip" | "error";
  className?: string;
  login?: string; // what happens with her login account
  parent?: string; // what happens with the parent account
  messages: string[];
};

// What is needed to save one row once it has passed the checks.
type StudentData = {
  admissionNo: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  dateOfBirth?: Date;
  grade: number;
  schoolClass?: Types.ObjectId;
  pathway?: (typeof PATHWAYS)[number];
  subjects: string[];
  admissionYear?: number;
  residence: "day" | "boarding";
  status: "active";
};

type PlannedRow = {
  result: ImportRow;
  student?: StudentData;
  loginUserId?: Types.ObjectId; // existing login to link
  newLogin?: boolean;
  parentEmail?: string; // parent to link (existing, or created from newParents)
};

type NewParent = { firstName: string; lastName: string; email: string; phone?: string };

// "10", "Grade 10", "G10" all mean grade 10.
function parseGrade(value: string) {
  const match = value.match(/1[012]/);
  return match ? Number(match[0]) : null;
}

// Accepts 2010-03-25, 25/03/2010 and 25-03-2010 (day first, as used in Kenya).
function parseDate(value: string) {
  let year: number, month: number, day: number;
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dayFirst = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (iso) [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dayFirst) [day, month, year] = [Number(dayFirst[1]), Number(dayFirst[2]), Number(dayFirst[3])];
  else return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  // Rejects dates like 31/02/2010, which JavaScript would roll over into March.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

// Matches "stem", "Social Science", "arts & sports" etc. to the official pathway names.
function parsePathway(value: string) {
  const simple = (text: string) => text.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
  const typed = simple(value);
  if (typed.length < 3) return null;
  return PATHWAYS.find((p) => simple(p).startsWith(typed) || typed.startsWith(simple(p))) ?? null;
}

// "Day", "day scholar", "D" mean day; "Boarding", "boarder", "B" mean boarding.
function parseResidence(value: string) {
  const typed = value.trim().toLowerCase();
  if (typed.startsWith("d")) return "day";
  if (typed.startsWith("b")) return "boarding";
  return null;
}

const isEmail = (value: string) => z.email().safeParse(value).success;

export async function importStudents(csv: string, options: ImportOptions) {
  const records = csvToRecords(parseCsv(csv));
  if (records.length === 0) throw new ApiError(400, "The file has no student rows.");
  if (records.length > MAX_ROWS) {
    throw new ApiError(400, `The file has ${records.length} rows. Import at most ${MAX_ROWS} at a time.`);
  }
  const missing = REQUIRED_COLUMNS.filter((column) => !(column in records[0]));
  if (missing.length > 0) {
    throw new ApiError(400, `The file is missing these columns: ${missing.join(", ")}. Use the template.`);
  }

  // Load everything the checks need up front, instead of one query per row.
  const classes = await SchoolClass.find({ year: options.year });
  const classByKey = new Map(classes.map((c) => [`${c.grade}|${c.stream.toLowerCase()}`, c]));

  const admissionNos = records.map((r) => (r.admission_no ?? "").toUpperCase()).filter(Boolean);
  const existingStudents = await Student.find({ admissionNo: { $in: admissionNos } }).select("admissionNo");
  const takenNos = new Set(existingStudents.map((s) => s.admissionNo));
  const loginsByNo = new Map(
    (await User.find({ admissionNo: { $in: admissionNos } })).map((u) => [u.admissionNo as string, u]),
  );
  const linkedLoginIds = new Set(
    (await Student.find({ user: { $in: [...loginsByNo.values()].map((u) => u._id) } })).map((s) => String(s.user)),
  );

  const parentEmails = records.map((r) => (r.parent_email ?? "").toLowerCase()).filter(Boolean);
  const usersByEmail = new Map(
    (await User.find({ email: { $in: parentEmails } })).map((u) => [u.email as string, u]),
  );

  const subjectList = await Subject.find().lean();

  const passwordOk = options.tempPassword.length >= 8;
  const newParents = new Map<string, NewParent>(); // by email, so a parent with two daughters is created once
  const seenNos = new Set<string>();
  const planned: PlannedRow[] = [];

  records.forEach((r, index) => {
    const admissionNo = (r.admission_no ?? "").toUpperCase();
    const result: ImportRow = {
      line: index + 2,
      admissionNo,
      name: [r.first_name, r.middle_name, r.last_name].filter(Boolean).join(" "),
      action: "create",
      messages: [],
    };
    const row: PlannedRow = { result };
    planned.push(row);
    const error = (message: string) => {
      result.action = "error";
      result.messages.push(message);
    };

    if (!admissionNo) return error("Admission number is missing.");
    if (seenNos.has(admissionNo)) return error("This admission number appears more than once in the file.");
    seenNos.add(admissionNo);
    if (takenNos.has(admissionNo)) {
      result.action = "skip";
      result.messages.push("Already in the system. Edit her record on the Students page instead.");
      return;
    }

    if (!r.first_name) error("First name is missing.");
    if (!r.last_name) error("Last name is missing.");

    const grade = parseGrade(r.grade ?? "");
    if (!grade) error(`Grade "${r.grade ?? ""}" is not 10, 11 or 12.`);

    let dateOfBirth: Date | undefined;
    if (r.date_of_birth) {
      dateOfBirth = parseDate(r.date_of_birth) ?? undefined;
      if (!dateOfBirth) error(`Date of birth "${r.date_of_birth}" is not a valid date (use DD/MM/YYYY).`);
    }

    let schoolClass;
    if (r.stream && grade) {
      schoolClass = classByKey.get(`${grade}|${r.stream.toLowerCase()}`);
      if (schoolClass) result.className = className(schoolClass);
      else error(`There is no class Grade ${grade} ${r.stream} for ${options.year}. Add it on the Classes page first.`);
    }

    let pathway;
    if (r.pathway) {
      pathway = parsePathway(r.pathway);
      if (!pathway) error(`Pathway "${r.pathway}" should be one of: ${PATHWAYS.join(", ")}.`);
    }

    // Subjects must be on the Subjects list (core subjects are implied, so they're dropped).
    const { electives, unknown } = matchSubjectNames((r.subjects ?? "").split(/[;,]/), subjectList);
    if (unknown.length > 0) error(`Not on the Subjects list: ${unknown.join(", ")}. Add them on the Subjects page first.`);

    let admissionYear;
    if (r.admission_year) {
      admissionYear = Number(r.admission_year);
      if (!Number.isInteger(admissionYear) || admissionYear < 2000 || admissionYear > 2100) {
        error(`Admission year "${r.admission_year}" is not a valid year.`);
      }
    }

    let residence: "day" | "boarding" = "day";
    if (r.residence) {
      const parsed = parseResidence(r.residence);
      if (parsed) residence = parsed;
      else error(`Residence "${r.residence}" should be Day or Boarding.`);
    }

    // Her login account: link one that already exists, or create one if asked to.
    const existingLogin = loginsByNo.get(admissionNo);
    if (existingLogin) {
      if (existingLogin.role !== "student" || linkedLoginIds.has(String(existingLogin._id))) {
        error("This admission number is already used by another login account.");
      } else {
        row.loginUserId = existingLogin._id;
        result.login = "Link existing login";
      }
    } else if (options.createLogins) {
      if (!passwordOk) error("Enter a temporary password (8+ characters) to create login accounts.");
      row.newLogin = true;
      result.login = "New login";
    }

    // The parent: link an existing parent account by email, or create one.
    const parentEmail = (r.parent_email ?? "").toLowerCase();
    if (parentEmail) {
      const existingUser = usersByEmail.get(parentEmail);
      if (!isEmail(parentEmail)) {
        error(`Parent email "${parentEmail}" is not valid.`);
      } else if (existingUser && existingUser.role !== "parent") {
        error(`${parentEmail} belongs to a ${existingUser.role} account, not a parent.`);
      } else if (existingUser) {
        row.parentEmail = parentEmail;
        result.parent = `Link ${existingUser.firstName} ${existingUser.lastName}`;
      } else if (newParents.has(parentEmail)) {
        if (!passwordOk) error("Enter a temporary password (8+ characters) to create parent accounts.");
        row.parentEmail = parentEmail;
        result.parent = `Link new parent ${parentEmail} (from an earlier row)`;
      } else if (!r.parent_first_name || !r.parent_last_name) {
        error("Parent first and last name are needed to create the parent account.");
      } else {
        // Still remembered when the password is missing, so a sister's row links to it.
        if (!passwordOk) error("Enter a temporary password (8+ characters) to create parent accounts.");
        newParents.set(parentEmail, {
          firstName: r.parent_first_name,
          lastName: r.parent_last_name,
          email: parentEmail,
          phone: r.parent_phone || undefined,
        });
        row.parentEmail = parentEmail;
        result.parent = `New parent ${r.parent_first_name} ${r.parent_last_name}`;
      }
    } else if (r.parent_first_name || r.parent_last_name || r.parent_phone) {
      // Not an error: the student is still imported, the parent can be added later.
      result.messages.push("Parent not added: a parent account needs an email address.");
    }

    if (result.action === "error") return;
    row.student = {
      admissionNo,
      firstName: r.first_name,
      middleName: r.middle_name || undefined,
      lastName: r.last_name,
      dateOfBirth,
      grade: grade!, // a missing grade is an error above, so this row would have stopped
      schoolClass: schoolClass?._id,
      pathway: pathway || undefined,
      subjects: electives,
      admissionYear,
      residence,
      status: "active",
    };
  });

  if (!options.dryRun) await saveRows(planned, newParents, usersByEmail, options.tempPassword);

  const rows = planned.map((p) => p.result);
  return {
    dryRun: options.dryRun,
    rows,
    summary: {
      create: rows.filter((r) => r.action === "create").length,
      skip: rows.filter((r) => r.action === "skip").length,
      error: rows.filter((r) => r.action === "error").length,
    },
  };
}

// Saves the rows that passed the checks. A row that fails here (e.g. someone added the same
// admission number a moment ago) is marked as an error; the other rows still go in.
async function saveRows(
  planned: PlannedRow[],
  newParents: Map<string, NewParent>,
  usersByEmail: Map<string, { _id: Types.ObjectId }>,
  tempPassword: string,
) {
  // Hash the temporary password once: hashing is slow on purpose, and it is the same for everyone.
  const passwordHash = tempPassword.length >= 8 ? await bcrypt.hash(tempPassword, 10) : "";
  const parentIdByEmail = new Map([...usersByEmail].map(([email, user]) => [email, user._id]));

  for (const row of planned) {
    if (row.result.action !== "create" || !row.student) continue;
    try {
      let parentId: Types.ObjectId | undefined;
      if (row.parentEmail) {
        parentId = parentIdByEmail.get(row.parentEmail);
        const newParent = newParents.get(row.parentEmail);
        if (!parentId && newParent) {
          const parent = await User.create({ ...newParent, role: "parent", passwordHash, mustChangePassword: true });
          parentId = parent._id;
          parentIdByEmail.set(row.parentEmail, parentId);
        }
      }

      let userId = row.loginUserId;
      if (row.newLogin) {
        const user = await User.create({
          firstName: row.student.firstName,
          lastName: row.student.lastName,
          admissionNo: row.student.admissionNo,
          role: "student",
          passwordHash,
          mustChangePassword: true,
        });
        userId = user._id;
      }

      await Student.create({ ...row.student, user: userId, parents: parentId ? [parentId] : [] });
    } catch (err) {
      row.result.action = "error";
      row.result.messages.push(err instanceof Error ? `Not saved: ${err.message}` : "Not saved.");
    }
  }
}
