// Adds demo classes, students and parents for trying out the portal locally.
//   npm run seed:demo             add the demo data (safe to run again: existing items are skipped)
//   npm run seed:demo -- --remove delete the demo data again
//
// Demo data is easy to spot: admission numbers start with DEMO- and parent emails end
// with @demo.example.com. Never run this against the live database.
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "../src/config/db.js";
import { SchoolClass } from "../src/modules/classes/schoolClass.model.js";
import { PATHWAYS, STUDENT_STATUSES, Student } from "../src/modules/students/student.model.js";
import { User } from "../src/modules/users/user.model.js";

const YEAR = new Date().getFullYear();
const DEMO_PASSWORD = "DemoPass123";
const EMAIL_DOMAIN = "@demo.example.com";

const classes = [
  { grade: 10, stream: "Rose" },
  { grade: 10, stream: "Lily" },
  { grade: 11, stream: "Rose" },
  { grade: 12, stream: "Rose" },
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
  subjects: string[];
  status?: (typeof STUDENT_STATUSES)[number];
  parent?: string;
  login?: boolean;
};

const students: DemoStudent[] = [
  { no: "001", first: "Amina", middle: "Achieng", last: "Otieno", dob: "2010-01-05", grade: 10, stream: "Rose", pathway: "STEM", subjects: ["Biology", "Chemistry", "Physics"], parent: "otieno", login: true },
  { no: "002", first: "Wanjiru", middle: "Njeri", last: "Kamau", dob: "2010-03-25", grade: 10, stream: "Rose", pathway: "STEM", subjects: ["Mathematics", "Physics", "Computer Studies"], parent: "kamau", login: true },
  { no: "003", first: "Faith", last: "Mwangi", dob: "2010-07-14", grade: 10, stream: "Rose", pathway: "Social Sciences", subjects: ["History", "Geography", "Business Studies"], parent: "mwangi" },
  { no: "004", first: "Grace", middle: "Chebet", last: "Kiprop", dob: "2010-11-02", grade: 10, stream: "Rose", pathway: "Arts and Sports Science", subjects: ["Music", "Sports Science", "Fine Art"] },
  { no: "005", first: "Mercy", last: "Wambui", dob: "2010-05-30", grade: 10, stream: "Lily", pathway: "STEM", subjects: ["Biology", "Chemistry", "Agriculture"], parent: "wambui", login: true },
  { no: "006", first: "Sharon", middle: "Akinyi", last: "Ouma", dob: "2010-09-18", grade: 10, stream: "Lily", pathway: "Social Sciences", subjects: ["Literature in English", "History", "CRE"] },
  { no: "007", first: "Esther", last: "Mutua", dob: "2010-02-11", grade: 10, stream: "Lily", pathway: "Social Sciences", subjects: ["Geography", "Business Studies", "Kiswahili Fasihi"], parent: "mutua" },
  { no: "008", first: "Joy", last: "Nyambura", dob: "2010-12-07", grade: 10, pathway: "STEM", subjects: [] }, // new, not placed yet
  { no: "009", first: "Zawadi", middle: "Atieno", last: "Otieno", dob: "2009-04-21", grade: 11, stream: "Rose", pathway: "STEM", subjects: ["Biology", "Chemistry", "Physics"], parent: "otieno", login: true }, // Amina's sister
  { no: "010", first: "Naliaka", last: "Wekesa", dob: "2009-08-09", grade: 11, stream: "Rose", pathway: "Arts and Sports Science", subjects: ["Theatre and Film", "Music", "Sports Science"], parent: "wekesa" },
  { no: "011", first: "Purity", last: "Kariuki", dob: "2009-06-15", grade: 11, stream: "Rose", pathway: "Social Sciences", subjects: ["History", "Geography", "CRE"] },
  { no: "012", first: "Lucy", middle: "Wairimu", last: "Kamau", dob: "2008-10-03", grade: 12, stream: "Rose", pathway: "STEM", subjects: ["Mathematics", "Chemistry", "Biology"], parent: "kamau", login: true }, // Wanjiru's sister
  { no: "013", first: "Diana", last: "Cherono", dob: "2008-01-27", grade: 12, stream: "Rose", pathway: "Social Sciences", subjects: ["Business Studies", "Geography", "History"] },
  { no: "014", first: "Brenda", last: "Moraa", dob: "2008-03-19", grade: 12, stream: "Rose", pathway: "STEM", subjects: ["Physics", "Chemistry", "Mathematics"], status: "transferred" },
];

const parents: Record<string, { first: string; last: string; phone: string }> = {
  otieno: { first: "Rose", last: "Otieno", phone: "0712000001" },
  kamau: { first: "Peter", last: "Kamau", phone: "0712000002" },
  mwangi: { first: "Jane", last: "Mwangi", phone: "0712000003" },
  wambui: { first: "Ann", last: "Wambui", phone: "0712000004" },
  mutua: { first: "James", last: "Mutua", phone: "0712000005" },
  wekesa: { first: "Agnes", last: "Wekesa", phone: "0712000006" },
};

const parentEmail = (key: string) => `${key}.parent${EMAIL_DOMAIN}`;

async function removeDemo() {
  const demoStudents = await Student.find({ admissionNo: /^DEMO-/ });
  const studentLogins = await User.deleteMany({ admissionNo: /^DEMO-/ });
  const parentAccounts = await User.deleteMany({ email: { $regex: `${EMAIL_DOMAIN.replace(/\./g, "\\.")}$` } });
  await Student.deleteMany({ admissionNo: /^DEMO-/ });

  // Only delete a demo class if no real student has been placed in it.
  let classCount = 0;
  for (const c of classes) {
    const found = await SchoolClass.findOne({ ...c, year: YEAR });
    if (found && !(await Student.exists({ schoolClass: found._id }))) {
      await found.deleteOne();
      classCount++;
    }
  }
  console.log(
    `Removed ${demoStudents.length} students, ${studentLogins.deletedCount} student logins, ` +
      `${parentAccounts.deletedCount} parents and ${classCount} classes.`,
  );
}

async function addDemo() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const classIds: Record<string, mongoose.Types.ObjectId> = {};
  for (const c of classes) {
    const found =
      (await SchoolClass.findOne({ ...c, year: YEAR })) ?? (await SchoolClass.create({ ...c, year: YEAR }));
    classIds[`${c.grade} ${c.stream}`] = found._id;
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
        mustChangePassword: false, // demo only: log straight in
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

  console.log(`Demo data ready: ${classes.length} classes for ${YEAR}, ${added} new students, ${Object.keys(parents).length} parents.`);
  console.log(`Demo logins (password ${DEMO_PASSWORD}):`);
  console.log(`  parent:  ${parentEmail("otieno")}  (two daughters: Amina and Zawadi)`);
  console.log(`  student: DEMO-001  (Amina Otieno)`);
  console.log("Remove it all with: npm run seed:demo -- --remove");
}

await connectDatabase();
if (process.argv.includes("--remove")) await removeDemo();
else await addDemo();
await mongoose.disconnect();
