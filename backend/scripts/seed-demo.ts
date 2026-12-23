// Adds demo data for trying out the portal locally: classes, subjects, teachers, students,
// parents, assessments and marks, and fees (fee structures, Term 2 and 3 bills, payments).
//   npm run seed:demo             add the demo data (safe to run again: existing items are skipped)
//   npm run seed:demo -- --remove delete the demo data again
//
// Demo data is easy to spot: admission numbers start with DEMO-, and teacher and parent
// emails end with @demo.example.com. Never run this against the live database.
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "../src/config/db.js";
import { SchoolClass } from "../src/modules/classes/schoolClass.model.js";
import { FeeStructure, type FeeItem } from "../src/modules/fees/feeStructure.model.js";
import { Invoice, invoiceTotals } from "../src/modules/fees/invoice.model.js";
import { Payment, type PaymentMethod } from "../src/modules/fees/payment.model.js";
import { Assessment } from "../src/modules/results/assessment.model.js";
import { Mark } from "../src/modules/results/mark.model.js";
import { PATHWAYS, STUDENT_STATUSES, Student } from "../src/modules/students/student.model.js";
import { Subject, takesSubject } from "../src/modules/subjects/subject.model.js";
import { TeachingAssignment } from "../src/modules/subjects/teachingAssignment.model.js";
import { User } from "../src/modules/users/user.model.js";

const YEAR = new Date().getFullYear();
const DEMO_PASSWORD = "DemoPass123";
const EMAIL_DOMAIN = "@demo.example.com";

const classes = [
  { grade: 10, stream: "Rose", teacher: "nduta" },
  { grade: 10, stream: "Lily", teacher: "achieng" },
  { grade: 11, stream: "Rose", teacher: "kiptoo" },
  { grade: 12, stream: "Rose", teacher: "omondi" },
];

// Demo teachers, and the subjects each one teaches in every class.
const teachers: Record<string, { first: string; last: string; position: string; subjects: string[] }> = {
  achieng: { first: "Mary", last: "Achieng", position: "Teacher", subjects: ["Biology", "Chemistry", "Agriculture"] },
  kiptoo: { first: "John", last: "Kiptoo", position: "Teacher", subjects: ["Mathematics", "Physics", "Computer Studies"] },
  nduta: { first: "Ruth", last: "Nduta", position: "Teacher", subjects: ["History", "Geography", "Business Studies", "CRE", "Community Service Learning"] },
  omondi: {
    first: "Paul",
    last: "Omondi",
    position: "Teacher",
    subjects: ["English", "Kiswahili", "Literature in English", "Music", "Fine Art", "Sports Science", "Theatre and Film", "Physical Education"],
  },
};

const coreSubjects = ["English", "Kiswahili", "Mathematics", "Community Service Learning", "Physical Education"];
const electiveSubjects = [
  "Biology", "Chemistry", "Physics", "Agriculture", "Computer Studies",
  "History", "Geography", "Business Studies", "CRE", "Literature in English",
  "Music", "Fine Art", "Sports Science", "Theatre and Film",
];

// Released ones show on student and parent report cards; the Term 3 exam is left unreleased
// so you can see the difference between the staff and parent views.
const assessments = [
  { name: "Demo Term 2 Exam", type: "exam" as const, term: 2, weight: 100, released: true },
  { name: "Demo Term 3 CAT", type: "cat" as const, term: 3, weight: 30, released: true },
  { name: "Demo Term 3 Exam", type: "exam" as const, term: 3, weight: 70, released: false },
];

// parent: key into `parents` below. Sisters share a parent. login: give her a portal login.
type DemoStudent = {
  no: string;
  first: string;
  middle?: string;
  last: string;
  dob: string;
  grade: number;
  stream?: string; // left out = not placed in a class yet
  pathway?: (typeof PATHWAYS)[number];
  subjects: string[]; // electives
  status?: (typeof STUDENT_STATUSES)[number];
  parent?: string;
  login?: boolean;
};

const students: DemoStudent[] = [
  { no: "001", first: "Amina", middle: "Achieng", last: "Otieno", dob: "2010-01-05", grade: 10, stream: "Rose", pathway: "STEM", subjects: ["Biology", "Chemistry", "Physics"], parent: "otieno", login: true },
  { no: "002", first: "Wanjiru", middle: "Njeri", last: "Kamau", dob: "2010-03-25", grade: 10, stream: "Rose", pathway: "STEM", subjects: ["Physics", "Chemistry", "Computer Studies"], parent: "kamau", login: true },
  { no: "003", first: "Faith", last: "Mwangi", dob: "2010-07-14", grade: 10, stream: "Rose", pathway: "Social Sciences", subjects: ["History", "Geography", "Business Studies"], parent: "mwangi" },
  { no: "004", first: "Grace", middle: "Chebet", last: "Kiprop", dob: "2010-11-02", grade: 10, stream: "Rose", pathway: "Arts and Sports Science", subjects: ["Music", "Sports Science", "Fine Art"] },
  { no: "005", first: "Mercy", last: "Wambui", dob: "2010-05-30", grade: 10, stream: "Lily", pathway: "STEM", subjects: ["Biology", "Chemistry", "Agriculture"], parent: "wambui", login: true },
  { no: "006", first: "Sharon", middle: "Akinyi", last: "Ouma", dob: "2010-09-18", grade: 10, stream: "Lily", pathway: "Social Sciences", subjects: ["Literature in English", "History", "CRE"] },
  { no: "007", first: "Esther", last: "Mutua", dob: "2010-02-11", grade: 10, stream: "Lily", pathway: "Social Sciences", subjects: ["Geography", "Business Studies", "CRE"], parent: "mutua" },
  { no: "008", first: "Joy", last: "Nyambura", dob: "2010-12-07", grade: 10, pathway: "STEM", subjects: [] }, // new, not placed yet
  { no: "009", first: "Zawadi", middle: "Atieno", last: "Otieno", dob: "2009-04-21", grade: 11, stream: "Rose", pathway: "STEM", subjects: ["Biology", "Chemistry", "Physics"], parent: "otieno", login: true }, // Amina's sister
  { no: "010", first: "Naliaka", last: "Wekesa", dob: "2009-08-09", grade: 11, stream: "Rose", pathway: "Arts and Sports Science", subjects: ["Theatre and Film", "Music", "Sports Science"], parent: "wekesa" },
  { no: "011", first: "Purity", last: "Kariuki", dob: "2009-06-15", grade: 11, stream: "Rose", pathway: "Social Sciences", subjects: ["History", "Geography", "CRE"] },
  { no: "012", first: "Lucy", middle: "Wairimu", last: "Kamau", dob: "2008-10-03", grade: 12, stream: "Rose", pathway: "STEM", subjects: ["Chemistry", "Biology", "Physics"], parent: "kamau", login: true }, // Wanjiru's sister
  { no: "013", first: "Diana", last: "Cherono", dob: "2008-01-27", grade: 12, stream: "Rose", pathway: "Social Sciences", subjects: ["Business Studies", "Geography", "History"] },
  { no: "014", first: "Brenda", last: "Moraa", dob: "2008-03-19", grade: 12, stream: "Rose", pathway: "STEM", subjects: ["Physics", "Chemistry", "Computer Studies"], status: "transferred" },
];

const parents: Record<string, { first: string; last: string; phone: string }> = {
  otieno: { first: "Rose", last: "Otieno", phone: "0712000001" },
  kamau: { first: "Peter", last: "Kamau", phone: "0712000002" },
  mwangi: { first: "Jane", last: "Mwangi", phone: "0712000003" },
  wambui: { first: "Ann", last: "Wambui", phone: "0712000004" },
  mutua: { first: "James", last: "Mutua", phone: "0712000005" },
  wekesa: { first: "Agnes", last: "Wekesa", phone: "0712000006" },
};

// ---- Fees ----

// Fees per term, the same for every grade. Used only where the school hasn't set its own
// structure for that term, grade and day/boarding.
const demoFeeItems: Record<"day" | "boarding", FeeItem[]> = {
  day: [
    { name: "Tuition", amount: 15000 },
    { name: "Activity fee", amount: 2000 },
    { name: "Lunch", amount: 6000 },
  ],
  boarding: [
    { name: "Tuition", amount: 15000 },
    { name: "Boarding", amount: 18000 },
    { name: "Activity fee", amount: 2000 },
  ],
};

// Day each term was billed (the dashboard counts "this term" from it), and when payments came in.
const feeTerms = [
  { term: 2, billed: "05-04", paidOn: ["05-06", "05-15", "06-02"] },
  { term: 3, billed: "08-31", paidOn: ["09-02", "09-12", "10-01"] },
];

// Per student (by admission number): day or boarding, bursary %, and the share of each term's bill
// paid (1 = all, 0 = nothing, more than 1 = overpaid). Sisters 001/009 and 002/012 share a parent.
// 008 isn't in a class, so she isn't billed. 014 left after Term 2 still owes part of it.
const demoFees: Record<string, { residence: "day" | "boarding"; bursary?: number; paid: Record<number, number> }> = {
  "001": { residence: "boarding", paid: { 2: 1, 3: 1 } },
  "002": { residence: "day", paid: { 2: 1, 3: 0.5 } },
  "003": { residence: "boarding", bursary: 50, paid: { 2: 1, 3: 1 } },
  "004": { residence: "day", paid: { 2: 1, 3: 0 } },
  "005": { residence: "boarding", paid: { 2: 1, 3: 0.75 } },
  "006": { residence: "day", paid: { 2: 1, 3: 1.1 } },
  "007": { residence: "day", paid: { 2: 1, 3: 0.5 } },
  "009": { residence: "boarding", paid: { 2: 1, 3: 0.5 } },
  "010": { residence: "day", paid: { 2: 1, 3: 1 } },
  "011": { residence: "day", bursary: 25, paid: { 2: 1, 3: 0.25 } },
  "012": { residence: "boarding", paid: { 2: 1, 3: 1 } },
  "013": { residence: "day", paid: { 2: 0.8, 3: 0 } },
  "014": { residence: "day", paid: { 2: 0.6 } },
};

const paymentMethods: PaymentMethod[] = ["mpesa", "bank", "mpesa", "cash"];

const parentEmail = (key: string) => `${key}.parent${EMAIL_DOMAIN}`;
const teacherEmail = (key: string) => `${key}.teacher${EMAIL_DOMAIN}`;

// A made-up but repeatable score from 30 to 94 (same every run), or null for a missed sitting.
function demoScore(text: string) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) % 100003;
  if (hash % 23 === 0) return null;
  return 30 + (hash % 65);
}

async function removeDemo() {
  const demoStudents = await Student.find({ admissionNo: /^DEMO-/ });
  const marks = await Mark.deleteMany({ student: { $in: demoStudents.map((s) => s._id) } });

  // Fees: demo students' bills and payments (voided ones too), then the demo fee structures
  // that no other student's bill came from. Structures the school typed in differ, so they stay.
  const studentIds = demoStudents.map((s) => s._id);
  const payments = await Payment.deleteMany({ student: { $in: studentIds } });
  const invoices = await Invoice.deleteMany({ student: { $in: studentIds } });
  let structureCount = 0;
  for (const { term } of feeTerms) {
    for (const structure of await FeeStructure.find({ year: YEAR, term })) {
      const demoItems = demoFeeItems[structure.residence as "day" | "boarding"];
      const sameItems = JSON.stringify(structure.items.map((i) => [i.name, i.amount])) === JSON.stringify(demoItems.map((i) => [i.name, i.amount]));
      const inUse = await Invoice.exists({ year: YEAR, term, grade: structure.grade, residence: structure.residence });
      if (sameItems && !inUse) {
        await structure.deleteOne();
        structureCount++;
      }
    }
  }

  const demoUsers = await User.find({ email: { $regex: `${EMAIL_DOMAIN.replace(/\./g, "\\.")}$` } });
  await TeachingAssignment.deleteMany({ teacher: { $in: demoUsers.map((u) => u._id) } });
  const studentLogins = await User.deleteMany({ admissionNo: /^DEMO-/ });
  await User.deleteMany({ _id: { $in: demoUsers.map((u) => u._id) } });
  await Student.deleteMany({ admissionNo: /^DEMO-/ });

  // Demo assessments go only if no real marks were entered in them.
  let assessmentCount = 0;
  for (const a of assessments) {
    const found = await Assessment.findOne({ name: a.name, year: YEAR });
    if (found && !(await Mark.exists({ assessment: found._id }))) {
      await found.deleteOne();
      assessmentCount++;
    }
  }

  // Only delete a demo class if no real student has been placed in it.
  let classCount = 0;
  for (const c of classes) {
    const found = await SchoolClass.findOne({ grade: c.grade, stream: c.stream, year: YEAR });
    if (found && !(await Student.exists({ schoolClass: found._id }))) {
      await TeachingAssignment.deleteMany({ schoolClass: found._id });
      await found.deleteOne();
      classCount++;
    }
  }
  console.log(
    `Removed ${demoStudents.length} students, ${studentLogins.deletedCount} student logins, ` +
      `${demoUsers.length} teachers and parents, ${marks.deletedCount} marks, ` +
      `${assessmentCount} assessments, ${classCount} classes, ${invoices.deletedCount} bills, ` +
      `${payments.deletedCount} payments and ${structureCount} fee structures.`,
  );
  console.log("Subjects were kept: they are the school's real subject list. Delete any you don't want on the Subjects page.");
}

// Fee structures for Terms 2 and 3, a bill per placed demo student per term, and payments.
// Payments get "DEMO-RCT-..." receipt numbers instead of the school's counter (nextReceiptNo),
// so the real receipts still start at RCT-00001.
async function addDemoFees() {
  // Fees settings go on a demo student only before her first bill, so changes made in the
  // portal afterwards are kept when this runs again.
  for (const [no, f] of Object.entries(demoFees)) {
    const student = await Student.findOne({ admissionNo: `DEMO-${no}` });
    if (!student || (await Invoice.exists({ student: student._id }))) continue;
    student.set("residence", f.residence);
    student.set("bursaryPercent", f.bursary ?? 0);
    await student.save();
  }

  let invoiceCount = 0;
  let paymentCount = 0;
  for (const t of feeTerms) {
    const billedAt = new Date(`${YEAR}-${t.billed}T09:00:00+03:00`);
    for (const [no, f] of Object.entries(demoFees)) {
      if (f.paid[t.term] === undefined) continue; // not billed this term (she had left)
      const student = await Student.findOne({ admissionNo: `DEMO-${no}` }).populate("schoolClass", "grade year").lean();
      const schoolClass = student?.schoolClass as unknown as { grade: number; year: number } | null;
      if (!student || !schoolClass || schoolClass.year !== YEAR) continue;
      const residence = (student.residence ?? "day") as "day" | "boarding";

      // The school's own structure if it has one, otherwise the demo one.
      const key = { year: YEAR, term: t.term, grade: schoolClass.grade, residence };
      const structure = (await FeeStructure.findOne(key)) ?? (await FeeStructure.create({ ...key, items: demoFeeItems[residence] }));

      let invoice = await Invoice.findOne({ student: student._id, year: YEAR, term: t.term });
      if (!invoice) {
        const items = structure.items.map((i) => ({ name: i.name, amount: i.amount }));
        const bursaryPercent = student.bursaryPercent ?? 0;
        // Saved without automatic timestamps, so the bill is dated the day the term was billed.
        invoice = new Invoice({
          student: student._id,
          ...key,
          items,
          bursaryPercent,
          ...invoiceTotals(items, bursaryPercent),
          createdAt: billedAt,
          updatedAt: billedAt,
        });
        await invoice.save({ timestamps: false });
        invoiceCount++;
      }

      // One payment for the share she paid (none if she paid nothing); part payments in round hundreds.
      const share = f.paid[t.term];
      const amount = share === 1 ? invoice.total : Math.round((invoice.total * share) / 100) * 100;
      const receiptNo = `DEMO-RCT-${no}-${t.term}`;
      if (amount <= 0 || (await Payment.exists({ receiptNo }))) continue;
      const n = Number(no);
      const method = paymentMethods[n % paymentMethods.length];
      await Payment.create({
        receiptNo,
        student: student._id,
        amount,
        method,
        reference: method === "mpesa" ? `DEMO${no}T${t.term}` : method === "bank" ? `SLIP-${no}${t.term}` : undefined,
        date: `${YEAR}-${t.paidOn[n % t.paidOn.length]}`,
        recordedByName: "Demo data",
      });
      paymentCount++;
    }
  }

  // One voided payment, to show how a mistake looks on the Payments page and her statement.
  const voidNo = "DEMO-RCT-004-VOID";
  const grace = await Student.findOne({ admissionNo: "DEMO-004" });
  if (grace && (await Invoice.exists({ student: grace._id })) && !(await Payment.exists({ receiptNo: voidNo }))) {
    await Payment.create({
      receiptNo: voidNo,
      student: grace._id,
      amount: 5000,
      method: "cash",
      date: `${YEAR}-09-03`,
      recordedByName: "Demo data",
      isVoid: true,
      voidedAt: new Date(`${YEAR}-09-03T15:00:00+03:00`),
      voidedByName: "Demo data",
      voidReason: "Recorded against the wrong student.",
    });
    paymentCount++;
  }

  return { invoiceCount, paymentCount };
}

async function addDemo() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // Subjects: kept if the school already added them.
  const subjectIds: Record<string, mongoose.Types.ObjectId> = {};
  for (const [names, isCore] of [[coreSubjects, true], [electiveSubjects, false]] as const) {
    for (const name of names) {
      const found =
        (await Subject.findOne({ name }).collation({ locale: "en", strength: 2 })) ??
        (await Subject.create({ name, isCore }));
      subjectIds[name] = found._id;
    }
  }

  const teacherIds: Record<string, mongoose.Types.ObjectId> = {};
  for (const [key, t] of Object.entries(teachers)) {
    const email = teacherEmail(key);
    const found =
      (await User.findOne({ email })) ??
      (await User.create({
        firstName: t.first,
        lastName: t.last,
        email,
        role: "staff",
        position: t.position,
        passwordHash,
        mustChangePassword: false, // demo only: log straight in
      }));
    teacherIds[key] = found._id;
  }

  // Classes, each with a class teacher and a teacher for every subject.
  const classIds: Record<string, mongoose.Types.ObjectId> = {};
  for (const c of classes) {
    const key = { grade: c.grade, stream: c.stream, year: YEAR };
    const found =
      (await SchoolClass.findOne(key)) ?? (await SchoolClass.create({ ...key, classTeacher: teacherIds[c.teacher] }));
    classIds[`${c.grade} ${c.stream}`] = found._id;

    for (const [teacherKey, t] of Object.entries(teachers)) {
      for (const subjectName of t.subjects) {
        const assignment = { schoolClass: found._id, subject: subjectIds[subjectName] };
        if (!(await TeachingAssignment.exists(assignment))) {
          await TeachingAssignment.create({ ...assignment, teacher: teacherIds[teacherKey] });
        }
      }
    }
  }

  const parentIds: Record<string, mongoose.Types.ObjectId> = {};
  for (const [key, p] of Object.entries(parents)) {
    const email = parentEmail(key);
    const found =
      (await User.findOne({ email })) ??
      (await User.create({
        firstName: p.first,
        lastName: p.last,
        email,
        phone: p.phone,
        role: "parent",
        passwordHash,
        mustChangePassword: false,
      }));
    parentIds[key] = found._id;
  }

  let added = 0;
  for (const s of students) {
    const admissionNo = `DEMO-${s.no}`;
    if (await Student.exists({ admissionNo })) continue;

    let userId;
    if (s.login) {
      const login = await User.create({
        firstName: s.first,
        lastName: s.last,
        admissionNo,
        role: "student",
        passwordHash,
        mustChangePassword: false,
      });
      userId = login._id;
    }

    await Student.create({
      admissionNo,
      firstName: s.first,
      middleName: s.middle,
      lastName: s.last,
      dateOfBirth: new Date(s.dob),
      grade: s.grade,
      schoolClass: s.stream ? classIds[`${s.grade} ${s.stream}`] : undefined,
      pathway: s.pathway,
      subjects: s.subjects,
      status: s.status ?? "active",
      admissionYear: YEAR - (s.grade - 10),
      user: userId,
      parents: s.parent ? [parentIds[s.parent]] : [],
    });
    added++;
  }

  // Assessments, and a mark for each demo student in each subject she takes.
  const allSubjects = await Subject.find().lean();
  let markCount = 0;
  for (const a of assessments) {
    const assessment =
      (await Assessment.findOne({ name: a.name, year: YEAR })) ??
      (await Assessment.create({ ...a, year: YEAR, grades: [10, 11, 12], outOf: 100, releasedAt: a.released ? new Date() : undefined }));

    const demoStudents = await Student.find({ admissionNo: /^DEMO-/, schoolClass: { $ne: null } }).lean();
    for (const student of demoStudents) {
      for (const subject of allSubjects.filter((sub) => takesSubject(student.subjects ?? [], sub))) {
        const score = demoScore(`${student.admissionNo}|${subject.name}|${a.name}`);
        if (score === null) continue;
        const key = { assessment: assessment._id, student: student._id, subject: subject._id };
        if (await Mark.exists(key)) continue;
        await Mark.create({ ...key, score });
        markCount++;
      }
    }
  }

  const fees = await addDemoFees();

  console.log(
    `Demo data ready for ${YEAR}: ${classes.length} classes, ${allSubjects.length} subjects, ` +
      `${Object.keys(teachers).length} teachers, ${added} new students, ${Object.keys(parents).length} parents, ` +
      `${assessments.length} assessments, ${markCount} new marks, ` +
      `${fees.invoiceCount} new bills, ${fees.paymentCount} new payments.`,
  );
  console.log(`Demo logins (password ${DEMO_PASSWORD}):`);
  console.log(`  teacher: ${teacherEmail("achieng")}  (Biology, Chemistry, Agriculture in every class)`);
  console.log(`  parent:  ${parentEmail("otieno")}  (two daughters: Amina and Zawadi)`);
  console.log(`  student: DEMO-001  (Amina Otieno)`);
  console.log("Remove it all with: npm run seed:demo -- --remove");
}

await connectDatabase();
if (process.argv.includes("--remove")) await removeDemo();
else await addDemo();
await mongoose.disconnect();
