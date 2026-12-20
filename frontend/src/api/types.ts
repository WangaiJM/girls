// Shapes of the data the backend sends back.

export type Audience = "public" | "staff" | "student" | "parent";

export type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: Audience[];
  pinned: boolean;
  publishAt: string;
  expiresAt?: string;
  authorId: string;
  authorName?: string;
  emailedCount: number;
  emailedAt?: string;
  createdAt: string;
};

export type ContactMessage = {
  _id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  isRead: boolean;
  isSpam: boolean; // spam-trap field was filled (bot, or sometimes browser autofill)
  createdAt: string;
};

export type EmailLogEntry = {
  _id: string;
  to: string;
  subject: string;
  category: string;
  status: "sent" | "logged" | "failed";
  error?: string;
  createdAt: string;
};

export type SchoolClass = {
  id: string;
  grade: number;
  stream: string;
  year: number;
  name: string; // e.g. "Grade 10 Rose"
  classTeacherId?: string;
  classTeacherName?: string;
  studentCount: number; // active students in the class
};

export type StudentStatus = "active" | "transferred" | "graduated" | "left";

export type StudentParent = {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
};

export type Student = {
  id: string;
  admissionNo: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  dateOfBirth?: string;
  grade: number;
  classId?: string;
  className?: string; // e.g. "Grade 10 Rose (2027)"
  pathway?: string;
  subjects: string[];
  status: StudentStatus;
  admissionYear?: number;
  login?: { id: string; login?: string; isActive: boolean }; // her portal account, if she has one
  parents: StudentParent[];
  createdAt: string;
};

export type ImportRow = {
  line: number;
  admissionNo: string;
  name: string;
  action: "create" | "skip" | "error";
  className?: string;
  login?: string;
  parent?: string;
  messages: string[];
};

export type ImportResult = {
  dryRun: boolean;
  rows: ImportRow[];
  summary: { create: number; skip: number; error: number };
};
