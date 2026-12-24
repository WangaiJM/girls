// Shapes of the data the backend sends back.

export type Audience = "public" | "staff" | "student" | "parent";

// A picture or PDF attached to an announcement (open it with announcementFileUrl()).
export type AnnouncementAttachment = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
};

export type Announcement = {
  id: string;
  title: string;
  body: string; // with simple formatting marks: show it with <FormattedText>
  attachments: AnnouncementAttachment[];
  audience: Audience[];
  pinned: boolean;
  publishAt: string;
  expiresAt?: string;
  authorId: string;
  authorName?: string;
  emailedCount: number;
  emailedAt?: string;
  createdAt: string;
  // Only on the manage list, for announcements that were emailed: how far the mailing has got.
  emailProgress?: { waiting: number; sent: number; failed: number; bounced: number };
};

// The website's photo gallery.
export type GalleryAlbum = {
  id: string;
  title: string;
  description: string;
  date: string; // "YYYY-MM-DD"
  published: boolean;
  photoCount: number;
  coverId?: string; // the chosen cover, or the first photo
};

export type GalleryPhoto = {
  id: string;
  caption: string;
  width: number;
  height: number;
  size: number;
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
  repliedAt?: string; // answered from Principal's Email
  createdAt: string;
};

export type EmailStatus = "queued" | "sending" | "sent" | "failed" | "bounced" | "logged";

export type EmailLogEntry = {
  _id: string;
  to: string;
  subject: string;
  category: string;
  status: EmailStatus;
  error?: string;
  replyTo?: string;
  batch?: string; // set when the email is part of a bulk mailing
  attempts?: number;
  nextAttemptAt?: string;
  sentAt?: string;
  bouncedAt?: string;
  createdAt: string;
  updatedAt?: string;
  // Only when one email is opened
  text?: string;
  html?: string;
};

export type BounceCheckInfo = { enabled: boolean; lastRunAt?: string; lastError?: string; lastFound?: number };

// One row of the Email Log list: a single email, or a whole bulk mailing.
export type EmailMailingRow = {
  kind: "mailing";
  key: string;
  batch: string;
  lastAt: string;
  subject: string;
  category: string;
  matching: number; // emails in it that match the filters
  total: number; // all its emails
  counts: Partial<Record<EmailStatus, number>>;
};
export type EmailLogRow = (EmailLogEntry & { kind: "email"; key: string; lastAt: string }) | EmailMailingRow;

export type EmailLogSummary = {
  mode: "live" | "development";
  waiting: number;
  sentLastHour: number;
  maxPerHour: number;
  failedWeek: number;
  bouncedWeek: number;
  statusCounts: Partial<Record<EmailStatus, number>>;
  bounceCheck: BounceCheckInfo;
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
  residence: Residence;
  login?: { id: string; login?: string; isActive: boolean }; // her portal account, if she has one
  photo?: string; // passport photo id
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

export type Subject = {
  id: string;
  name: string;
  code?: string;
  isCore: boolean; // taken by every student
};

export type TeachingAssignment = {
  id: string;
  classId: string;
  className: string; // e.g. "Grade 10 Rose (2027)"
  grade: number;
  year: number;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
};

export type Band = { code: string; label?: string; min: number; points: number };

export type AssessmentType = "cat" | "exam" | "other";

export type Assessment = {
  id: string;
  name: string;
  type: AssessmentType;
  year: number;
  term: number;
  grades: number[];
  outOf: number;
  weight: number;
  released: boolean;
  releasedAt?: string;
  markCount?: number; // staff and admins only
};

export type MarkSheet = {
  assessment: Assessment;
  className: string;
  subjectName: string;
  canEdit: boolean;
  bands: Band[];
  students: { id: string; admissionNo: string; name: string; score?: number; comment?: string }[];
};

export type ReportSubject = {
  subjectId: string;
  name: string;
  isCore: boolean;
  scores: Record<string, { score: number; percent: number }>; // by assessment id
  percent: number | null; // weighted term result
  level?: string;
  levelLabel?: string;
  points?: number;
  comments: string[];
};

// The class marks report (broadsheet). A cell is null where she doesn't take the subject,
// and has percent null where she takes it but has no mark.
export type BroadsheetCell = { percent: number | null; level?: string; points?: number } | null;

export type Broadsheet = {
  className: string;
  year: number;
  term?: number;
  assessments: { id: string; name: string; type: AssessmentType; outOf: number; weight: number; released: boolean }[];
  subjects: { id: string; name: string; code?: string; isCore: boolean; takers: number; graded: number; mean: number | null; level?: string }[];
  rows: {
    id: string;
    admissionNo: string;
    name: string;
    status: StudentStatus;
    cells: BroadsheetCell[];
    subjectsGraded: number;
    total: number | null;
    mean: number | null;
    level?: string;
    meanPoints: number | null;
    position: number | null;
  }[];
  summary: { students: number; ranked: number; mean: number | null; level?: string; levelCounts: { code: string; count: number }[] };
  bands: Band[];
};

// Report-card remarks for one class and term, as the remarks page loads them.
export type RemarkKind = "classTeacher" | "principal";
export type SavedRemark = { text: string; by?: string; at?: string };

export type RemarkSheet = {
  className: string;
  year: number;
  term: number;
  canClassTeacher: boolean;
  canPrincipal: boolean;
  hasResults: boolean;
  students: {
    id: string;
    admissionNo: string;
    name: string;
    mean: number | null;
    level?: string;
    position: number | null;
    ranked: number;
    classTeacher?: SavedRemark;
    principal?: SavedRemark;
  }[];
};

export type ReportCardData = {
  // className: her class in the report's year (e.g. "Grade 10 Rose (2026)"), not necessarily today's.
  student: { id: string; admissionNo: string; name: string; grade: number; className?: string; pathway?: string; photo?: string };
  terms: { year: number; term: number }[];
  report: {
    year: number;
    term: number;
    assessments: { id: string; name: string; type: AssessmentType; outOf: number; weight: number; released: boolean }[];
    subjects: ReportSubject[];
    overall: { percent: number | null; level?: string; levelLabel?: string; meanPoints: number | null; subjectsGraded: number };
    bands: Band[];
    remarks: { classTeacher?: string; principal?: string };
  } | null;
};

// ---------- Year-end promotion ----------
export type PromotionAction = "promoted" | "repeated" | "graduated";

export type PromotionPlanRow = {
  studentId: string;
  admissionNo: string;
  name: string;
  action: PromotionAction;
  fromGrade: number;
  fromClassName: string;
  toGrade: number;
  toClassName?: string; // none for graduates
  toClassIsNew: boolean;
};

export type PromotionPlan = {
  fromYear: number;
  toYear: number;
  rows: PromotionPlanRow[];
  newClasses: { grade: number; stream: string; name: string }[];
  missed: { studentId: string; admissionNo: string; name: string; grade: number }[];
  alreadyRunAt?: string;
};

export type PromotionRun = {
  id: string;
  fromYear: number;
  toYear: number;
  runBy?: string;
  createdAt: string;
  undoneAt?: string;
  undoneBy?: string;
  counts: Record<PromotionAction, number>;
  classesCreated: number;
  canUndo: boolean;
};

export type PromotionEntry = {
  studentId: string;
  admissionNo?: string;
  name?: string;
  action: PromotionAction;
  fromClassName?: string;
  toClassName?: string;
  loginDeactivated: boolean;
};

// ---------- Timetable ----------
export type Period = { id: string; name: string; start: string; end: string; isBreak: boolean };

export type TimetableEntry = {
  id: string;
  day: number; // 1 = Monday … 5 = Friday
  periodId: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  teacherName?: string; // from Subject Teachers
};

// ---------- Attendance ----------
export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export type AttendanceCounts = Record<AttendanceStatus, number>;

export type RegisterData = {
  className: string;
  date: string;
  taken: boolean;
  takenBy?: string;
  takenAt?: string;
  students: { id: string; admissionNo: string; name: string; status?: AttendanceStatus; note?: string; parentNotified: boolean }[];
};

export type ClassAttendanceReport = {
  className: string;
  from: string;
  to: string;
  daysTaken: number;
  students: ({ id: string; admissionNo: string; name: string; rate: number | null } & AttendanceCounts)[];
};

export type StudentAttendanceReport = {
  student: { id: string; admissionNo: string; name: string };
  from: string;
  to: string;
  counts: AttendanceCounts;
  rate: number | null;
  days: { date: string; status: AttendanceStatus; note?: string; className?: string }[];
};

// ---------- Calendar and to-do ----------
export type EventCategory = "term" | "exam" | "meeting" | "sports" | "holiday" | "other";

export type SchoolEvent = {
  id: string;
  title: string;
  description?: string;
  category: EventCategory;
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // same as startDate for a one-day event
  startTime?: string; // "14:00"; none = all day
  endTime?: string;
  location?: string;
  audience: Audience[];
  authorId?: string;
  authorName?: string;
  // Repeating events only: each date comes as its own event (same id); these describe the series.
  repeat?: Exclude<EventRepeat, "none">;
  repeatUntil?: string; // last day a date may start; none = yearly with no end
  seriesStartDate?: string;
  seriesEndDate?: string;
};

export type EventRepeat = "none" | "weekly" | "fortnightly" | "monthly" | "yearly";

export type Todo = {
  id: string;
  title: string;
  notes?: string;
  dueDate?: string; // "YYYY-MM-DD"
  done: boolean;
  doneAt?: string;
  createdAt: string;
};

export type MediaFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
  uploadedByName?: string;
  usedOn: string[]; // website page ids, e.g. ["home"]
};

export type SitePageStatus = {
  page: string;
  changedFields: number;
  canUndo: boolean;
  updatedAt?: string;
  updatedByName?: string;
};

// GET /api/dashboard/stats: school-wide figures for admins and staff,
// or figures for her / their daughters for students and parents.
export type DashboardMark = {
  id: string;
  studentId: string;
  studentName: string;
  grade: number;
  subject: string;
  assessment: string;
  score: number;
  outOf: number;
  percent: number;
  level: string; // grading band code, e.g. "ME1"
  released: boolean;
  date: string;
};

export type DashboardChild = {
  id: string;
  name: string;
  className: string;
  attendance: AttendanceCounts; // this school year
  latest: { year: number; term: number; percent: number; level?: string; subjects: { name: string; percent: number }[] } | null;
};

// "This term" is the latest billed term, counted from the day its first invoice was made.
export type DashboardFees = {
  owing: number; // all students, including those who have left
  studentsOwing: number;
  credit: number;
  term: { year: number; term: number; since: string; billed: number; received: number; payments: number } | null;
};

export type DashboardStats =
  | {
      kind: "school";
      year: number;
      today: string;
      counts: { students: number; staff: number; parents: number; classes: number };
      enrolment: { label: string; name: string; count: number }[];
      attendance: AttendanceCounts; // today's registers
      recentMarks: DashboardMark[];
      fees?: DashboardFees; // finance users only
    }
  | { kind: "family"; year: number; children: DashboardChild[]; recentMarks: DashboardMark[] };

// ---- Fees ----

export type Residence = "day" | "boarding";
export type PaymentMethod = "cash" | "bank" | "mpesa" | "cheque" | "other";

export type FeeItem = { name: string; amount: number };

export type FeeStructure = {
  id: string;
  year: number;
  term: number;
  grade: number;
  residence: Residence;
  items: FeeItem[];
  total: number;
};

export type Invoice = {
  id: string;
  year: number;
  term: number;
  grade: number;
  residence: Residence;
  items: FeeItem[];
  bursaryPercent: number;
  bursaryAmount: number;
  total: number;
  note?: string;
  date: string; // "YYYY-MM-DD", when it was made
  emailedAt?: string; // when it was last emailed to her parents (finance users only see the button)
  canEmailAt?: string; // set while "Email invoice" must wait: when it can be sent again
};

export type Payment = {
  id: string;
  receiptNo: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  date: string; // "YYYY-MM-DD", when it was paid
  note?: string;
  recordedByName?: string;
  isVoid: boolean;
  voidedAt?: string;
  voidedByName?: string;
  voidReason?: string;
  student?: { id: string; admissionNo: string; name: string }; // on the payments list
};

// GET /api/fees/payments/:id/receipt. balanceAfter is left out for a voided payment.
export type FeeReceipt = {
  payment: Payment;
  student: { id: string; admissionNo: string; name: string; className: string };
  balanceAfter?: number;
};

export type FeeStatement = {
  student: {
    id: string;
    admissionNo: string;
    name: string;
    className?: string;
    grade: number;
    residence: Residence;
    bursaryPercent: number;
    status: StudentStatus;
  };
  invoices: Invoice[];
  payments: Payment[];
  lines: { date: string; description: string; charge: number; payment: number; balance: number }[];
  totals: { invoiced: number; paid: number; balance: number };
};

export type FeeBalanceRow = {
  studentId: string;
  admissionNo: string;
  name: string;
  className?: string;
  residence: Residence;
  bursaryPercent: number;
  status: StudentStatus;
  invoiced: number;
  paid: number;
  balance: number;
};

export type BillingRow = {
  studentId: string;
  admissionNo: string;
  name: string;
  className: string;
  residence: Residence;
  action: "create" | "skip" | "missing";
  total?: number;
  message?: string;
};

export type BillingResult = {
  dryRun: boolean;
  rows: BillingRow[];
  summary: { create: number; skip: number; missing: number; unplaced: number; emailed: number; totalAmount: number };
};

// M-Pesa (/api/mpesa). "off": hidden; "simulate": test mode, no real money moves.
export type MpesaMode = "off" | "simulate" | "sandbox" | "production";

export type MpesaStatus = {
  mode: MpesaMode;
  paybill?: string; // shown to parents: pay to this paybill with her admission number as the account
  testCancelPhone?: string; // test mode: prompts to this number are cancelled
};

type StudentRef = { id: string; admissionNo: string; name: string };

// A PIN prompt (STK Push) sent to a phone.
export type MpesaPrompt = {
  id: string;
  student?: StudentRef;
  phone: string; // "0712 345 678"
  amount: number;
  status: "pending" | "paid" | "failed" | "cancelled";
  resultDesc?: string;
  mpesaCode?: string;
  receiptNo?: string; // once paid
  requestedByName?: string;
  simulated: boolean;
  createdAt: string;
};

// A payment made straight to the paybill, as M-Pesa reported it.
export type PaybillPayment = {
  id: string;
  mpesaCode: string;
  amount: number;
  account: string; // what the payer typed as the account number
  payerName?: string;
  date: string; // "YYYY-MM-DD"
  status: "matched" | "unmatched" | "set-aside";
  student?: StudentRef;
  receiptNo?: string;
  resolvedByName?: string;
  note?: string;
  simulated: boolean;
  createdAt: string;
};

// Emailing report cards to parents (admins): what a mailing would do, and past mailings.
export type ReportMailing = {
  id: string;
  year: number;
  term: number;
  label: string; // a class name or "Whole school"
  students: number;
  emails: number;
  at?: string;
  by?: string;
  progress?: { waiting: number; sent: number; failed: number; bounced: number };
};

export type ReportEmailPreview = {
  year: number;
  term: number;
  label: string;
  classes: { id: string; name: string; released: boolean; students: number; reached: number }[];
  problems: { id: string; name: string; className: string; reason: string }[];
  totals: { students: number; emails: number };
  earlier: ReportMailing[];
};

// Principal's Email (the principal@ mailbox, read over IMAP by the backend).
export type MailAddress = { name: string; address: string };

export type MailFolder = {
  path: string; // the server's name, e.g. "INBOX.Sent"; sent back to the API as `folder`
  label: string; // e.g. "Sent"
  specialUse: string; // "\\Inbox", "\\Sent", "\\Trash", "\\Junk"… or ""
  messages: number;
  unseen: number;
};

export type MailSummary = {
  uid: number;
  subject: string;
  from: MailAddress[];
  to: MailAddress[];
  date?: string;
  seen: boolean;
  flagged: boolean;
  answered: boolean;
  attachments: boolean;
  size: number;
};

export type MailMessage = {
  uid: number;
  folder: string;
  subject: string;
  from: MailAddress[];
  to: MailAddress[];
  cc: MailAddress[];
  replyTo: MailAddress[];
  date?: string;
  text: string;
  html: string;
  messageId: string;
  flagged: boolean;
  attachments: { index: number; filename: string; contentType: string; size: number }[];
};

// Fee reminders (/api/fees/reminders/preview)
export type ReminderPreview = {
  minBalance: number;
  rows: { studentId: string; admissionNo: string; name: string; className: string; balance: number; parents: number }[];
  emails: number; // parent emails that would be sent
  last: { at: string; by: string; students: number; emails: number; minBalance: number } | null;
  canSendAt?: string; // set while reminders must wait (7 days after the last sending)
};
