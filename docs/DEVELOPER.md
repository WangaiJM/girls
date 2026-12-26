# Petal Girls Senior School system: developer guide

For developers working on the code. The plain-language project plan is in [README.md](README.md); the school's introduction is in the [main README](../README.md).

This file has two parts:
- **Setting up and running**: folders, running locally, the backend, the contact form, deploying, images.
- **Technical reference**: key decisions, the code layout, and every phase and feature in detail (the rules, limits and API routes behind each page).

Never add passwords, private credentials, student records or other confidential information to this public repository.

---

# Part 1: Setting up and running

## Folders

```
frontend/   React + TypeScript + Vite: the public website and the portal (/login, /portal)
backend/    Express + TypeScript + MongoDB: the API used by the portal and the website
docs/       project plan
```

## Run locally

Install dependencies, then start the Vite development server from the `frontend` folder:

```sh
cd frontend
npm install
npm run dev
```

The site runs on `http://localhost:5300`. (Not Vite's usual 5173: Windows can reserve a block of ports for Hyper-V/WSL that includes it, and Vite then fails with "listen EACCES".) In development, Vite forwards requests to `/api` to the backend at `http://localhost:5000`.

Check the production build and lint the project (inside `frontend/`) with:

```sh
npm run build
npm run lint
```

## Run the backend (school portal API)

The backend needs MongoDB: either installed locally, or a free MongoDB Atlas cluster.

```sh
cd backend
npm install
cp .env.example .env      # then edit .env: MONGODB_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run seed:admin        # creates the first admin account (run once)
npm run dev               # API on http://localhost:5000
```

With both `frontend` and `backend` running, open `http://localhost:5300/login` and sign in with the admin account. You will be asked to choose a new password, then you can create staff, student and parent accounts under **Users**.

To try the portal with sample data, `npm run seed:demo` adds demo classes, students, parents, teachers, marks and fees (local databases only; `npm run seed:demo -- --remove` takes it out again).

Useful backend commands: `npm run typecheck`, `npm run build` (compiles to `dist/`), `npm start` (runs the compiled build).

In development the backend needs no outside services:
- **Email:** with `SMTP_HOST` left empty, emails are printed in the backend terminal instead of being sent. Every email still appears in the portal's Email Log. With the school mailbox set, emails go out through a queue that keeps under the hosting's hourly limit (`MAIL_MAX_PER_HOUR`), and bounces are read back from the mailbox over IMAP (`IMAP_HOST`). The **Principal's Email** page (principal@ in the portal) needs `PRINCIPAL_MAIL_USER` and `PRINCIPAL_MAIL_PASS`; it is off while the password is empty. The crest inside emails is `backend/assets/email-logo.png` (made by `npm run images:shrink`).
- **M-Pesa:** runs in a test mode (`MPESA_ENV=simulate`, the default in development) that makes no calls to Safaricom. Payment prompts succeed after a few seconds, and the bursar can fake a paybill payment.
- **Safaricom's Daraja API:** using its sandbox or the school's real paybill needs Daraja keys and an HTTPS address for the API. The settings are listed in `.env.example`.

## Contact form

The Contact page checks entries in the browser and sends them to the school's backend (`/api/contact`). Each message is saved, emailed to the school office, and the sender gets an automatic reply. Admins read and answer messages in the portal under **Website Messages**. Never add passwords, private credentials, student records or other confidential information to this public repository.

## Deploy the website to shared hosting

Run `npm run build` inside `frontend/`, then upload the contents of the generated `frontend/dist` directory to the hosting account’s website document root, **including the hidden `.htaccess` file**.

The build also writes each public page as its own HTML file with its text, search title and description already in it (`about.html`, `admission.html`, …), so search engines, AI assistants and link previews see the real page even without running JavaScript. It also writes `sitemap.xml` and `llms.txt`; `robots.txt` lets AI search assistants read the public pages but blocks AI training crawlers and the portal. `.htaccess` sends `/about` to `about.html` and every other address to the app. The page text is the original text unless `PRERENDER_API_URL` is set to the live API's address (e.g. `PRERENDER_API_URL=https://<api address>/api npm run build`): then the edits saved in the portal are written in. Each page's search title and description are edited in the portal under **Website Pages → a page → Search engines**.

The website now needs the backend for several features: the contact form, login and the portal, announcements, upcoming events, the photo gallery, edited page content and uploaded pictures. Host the backend before uploading a new website build; otherwise, the contact form shows "The school server is not responding". Pages fall back to their original text when the backend can't be reached.

M-Pesa payments need the backend on HTTPS, because Safaricom sends payment results to it.

> **Image assets:** Large school photos under `frontend/src/assets/images/` are excluded by `.gitignore` to keep Git pushes small. Keep the local assets available when building, or arrange separate image hosting before building from a fresh clone. The pages use the website-sized copies in `assets/images/site/` (1600 px, plus a 960 px copy that phones download). After adding a photo, run `npm run images:shrink` in `backend/` and import it from `site/`: the script makes both copies and keeps the full-size photo in `originals/`.

---

# Part 2: Technical reference

## 1. Key decisions

| Topic | Decision | Why |
|---|---|---|
| Repository | One git repo with two folders: `frontend/` and `backend/` | Keeps the site and API together, simple to manage |
| Backend | **Node.js + Express 5 + TypeScript** | Same language as the website; type checking catches mistakes early |
| Database | **MongoDB** with Mongoose | Flexible records (students, marks, fees, page content) |
| Portal location | Same React app, under `/portal/...` | Shares styles and one deployment; public site stays as it is |
| Login | Email **or** student admission number + password. Session kept in a secure httpOnly cookie for 7 days | Students may not have email; the cookie can't be stolen by page scripts |
| Roles | `admin`, `staff` (with a position such as Teacher or Bursar), `student`, `parent` | Matches the school's users; staff positions allow finer access later |
| New accounts | Admin emails a one-use link to choose a password (or sets a temporary password the user must change at first login) | No passwords are ever emailed, and only the user knows their final password |
| Code style | Simple, straightforward code; one folder per feature; descriptive commit messages | Easy for the school's developer to read and maintain |

### Hosting
- All settings come from environment variables (`backend/.env`), so the system can move between hosts without code changes.
- Current hosting arrangements are kept in the admins' private notes.

---

## 2. Code layout

```
girls/
├── frontend/                 React website + portal
│   └── src/
│       ├── pages/            public pages (Home, About, …)
│       ├── components/       Header, Nav, Footer, News, Lightbox, …
│       ├── utils/            dates, file links, announcement formatting
│       ├── api/client.ts     one helper for calling the backend
│       ├── auth/             logged-in user state (AuthProvider, useAuth)
│       ├── siteContent/      editable page content: each page's fields and original text
│       └── portal/           login, portal layout, dashboard, admin pages
├── backend/                  Express API
│   ├── src/
│   │   ├── config/           .env settings, database connection
│   │   ├── middleware/       requireAuth, requireRole, requireSuperAdmin, error handling
│   │   ├── modules/<feature>/  model + routes for each feature
│   │   ├── services/         email: mailer, queue, templates, bounce check
│   │   └── utils/
│   └── scripts/              one-off tasks (first admin, super admin, demo data, gallery import, M-Pesa setup)
└── docs/                     README.md (project plan), DEVELOPER.md (this file)
```

**Adding a new feature** usually means:
- **Backend:** a new folder `backend/src/modules/<feature>/` with a `*.model.ts` and a `*.routes.ts`, mounted in `backend/src/app.ts`.
- **Frontend:** a portal page in `frontend/src/portal/`, a route in `frontend/src/routes/AppRoutes.tsx`, and a menu link in the right section of `menuSections` in `frontend/src/portal/PortalLayout.tsx` (or a new section).

---

## 3. Phases and features in detail

Status key: ✅ done · 🔜 next · ⏳ planned

### ✅ Phase 0: Repository restructure
- The existing website moved into `frontend/`, with git history kept.
- `.gitignore` updated for the new paths (school photos and documents stay out of git).
- The Vite dev server forwards `/api` requests to the backend at `localhost:5000`.
- Commit: `2d4b246`

### ✅ Phase 1: Backend foundation, login and user management
**Backend**
- Express API with security headers, CORS, request logging and one consistent JSON error format.
- `User` accounts: name, email or admission number, phone, role, staff position, active flag.
- Auth routes: login, logout, "who am I", change password. Login is limited to 10 attempts per 15 minutes.
- Admin-only user management: list, filter, search, create, edit, activate/deactivate, reset password, delete.
- Edit rules: staff, parents and admins must keep an email; students must keep an admission number or email; clearing a field removes it; a staff position is dropped when the role changes away from staff.
- Safety rules: deactivated users are locked out immediately, and admins can't lock out or delete themselves.
- `npm run seed:admin` creates the first admin account.

**Frontend**
- `/login` page, and a **Portal** link in the site menu.
- `/portal` with a role-based side menu, a dashboard and a change-password page.
- An admin **Users** page: add users, and **Edit** any user's name, role, position, email, admission number or phone (admins can edit their own details but not their own role).
- New or reset accounts must set their own password first.

- Commit: `7632d80`

### ✅ Phase 2: Announcements + email
**Email**
- `backend/src/services/mailer.ts` sends through the school's SMTP mailbox (settings `SMTP_*` in `backend/.env`).
- With `SMTP_HOST` empty (development), emails are printed in the backend terminal instead of being sent.
- Every email is recorded in the **Email Log** (super admin page): sent, failed (with the error), or not sent (development).
- _Since improved: emails now go through a queue, with HTML templates and bounce checks (see **Email ready for going live** below)._

**Contact form**
- `POST /api/contact` saves each message, emails the office (`SCHOOL_OFFICE_EMAIL`, "Reply" goes to the sender) and sends the visitor an automatic confirmation.
- Same validation as the website form, and at most 5 messages per hour per visitor. (A hidden spam-trap field was removed in December 2026: browser autofill filled it for real visitors, whose messages were then held back without emails.)
- Admins read messages under **Website Messages**: opening one marks it read, with reply-by-email, mark unread and delete. Whoever can open Principal's Email gets **Reply from principal@** instead: it opens a reply there with the address, "Re:" subject and the visitor's message quoted, and once sent the message shows **Replied** with the date. Other admins' button opens their own mail program.
- Formspree has been removed: the website's contact form always uses the school's backend.

**Announcements**
- Fields: title, message, audience (public website / staff / students / parents), important (pinned), publish date, hide-after date.
- Public announcements appear in **News & Announcements** on the Home page. The section stays hidden if there are none or the backend can't be reached.
- Each portal user sees their role's announcements plus public ones; admins see all. The dashboard shows the latest three.
- Admins and staff post from **Manage Announcements**, with status Scheduled / Live / Expired. Staff can change only their own; admins can change any. Only admins and the principal (staff with position Principal) can post to **parents or the public website**; other teachers post to staff and students (added later).
- Optional "email it to the audience" when posting.

### ✅ Phase 3: Student management
**Classes** (`/api/classes`)
- A class is one stream of a grade for one school year (e.g. Grade 10 Rose, 2027), with an optional class teacher.
- Stream names are typed in by the admin, so the school can use any names. No duplicates per grade and year (capitals ignored).
- A class with students can't be deleted, and its grade can't change.

**Student records** (`/api/students`)
- Admission number, first/middle/last name, date of birth, grade (10–12), class, CBC pathway (STEM, Social Sciences, Arts and Sports Science), subjects, status (active, transferred, graduated, left), year admitted.
- Changing a student's status away from Active (transferred, graduated or left) switches her login off; setting it back to Active switches it on again. A login created for, or linked to, a student who has left starts switched off. Parent accounts are not changed.
- A student's class must be for her grade.
- **Login account:** an admin can create one from her record (she logs in with her admission number). An existing student account with the same admission number is linked instead of duplicated. Editing the record keeps the login's name and admission number in step.
- **Parents:** link existing parent accounts, or create a new parent account from her record (emailing them a link to choose a password, or with a temporary password). **Edit** beside a linked parent changes their name, email (also their login) and phone; it is their account, so the change shows for all their daughters. One parent can be linked to several daughters.
- Deleting a user account removes it from any student record and class.

**Who sees what**
- Admins manage everything. Staff can view students and classes.
- Students see **My Details**; parents see **My Daughters**.

**Bulk import** (`POST /api/students/import`, admin)
- The Import Students page offers a CSV template to download. Only admission number, first name, last name and grade are required.
- The file is checked first and a preview shows each row as Add, Skip or Problem. Nothing is saved until the admin confirms.
- The stream column is matched to that year's classes. Students already in the system are skipped, never overwritten.
- Each new student can get a login, and each parent email becomes a parent account (or links an existing one). Sisters with the same parent email share one account. All new accounts get the temporary password entered on the page and must change it at first login.
- Subjects are stored as plain names for now; Phase 4 adds a proper subject list.

### ✅ Phase 4: Results management (marks)
**Subjects and subject teachers** (`/api/subjects`)
- A subject list. **Core** subjects are taken by every student; **electives** are ticked on each student's record.
- Students' electives must be on the list, in the student form and in the CSV import. Renaming a subject updates students' records. A subject with marks can't be deleted.
- **Subject Teachers:** for each class, admins pick who teaches each subject. Only that teacher (and admins) can enter the class's marks for it.

**Assessments** (`/api/results/assessments`)
- Each CAT or exam has a name, type, year, term (1–3), the grades that sit it, "out of" and a **weight** in the term result (e.g. CATs 30%, exam 70%).
- Marks stay hidden from students and parents until an admin **releases** the assessment. After release, teachers can no longer change marks; admins still can, to fix mistakes.
- "Out of" can't change once marks exist, and an assessment with marks can't be deleted.

**Grading scale** (`/api/results/scale`)
- Starts as the 8-level KNEC CBC scale (EE1 90–100 … BE2 0–10, with 8 to 1 points). Admins can edit it or reset it to the default.
- A percentage is rounded to a whole number before its level is looked up.

**Mark entry** (`/api/results/marks`)
- Pick an assessment, then a class and subject. The sheet lists the class's active students who take that subject.
- The % and level show as you type. Each mark can carry an optional comment. An empty box clears the mark.
- **From a spreadsheet** (added later): **Download sheet (CSV)** gives the open sheet (admission number, name, score, comment) to fill in with Excel; **Upload CSV** reads it in the browser and fills in the boxes, matching students by admission number (capitals and spaces ignored) and the columns by their headings ("Adm…", "Score…" or "Mark…", optional "Comment…"). A blank score, or a student missing from the file, leaves that box as it was, so a half-filled file can't wipe marks. Scores outside 0 to the total, and admission numbers not on the sheet, are listed and skipped. Nothing is saved until **Save marks**, so the usual checks apply (only the subject's teacher, no changes by teachers after release, which also hides the upload).

**Report cards** (`/api/results/report/:studentId`)
- Each subject shows its scores per assessment, the **weighted term %**, the CBC level and points.
- An assessment with no mark is left out of the average instead of counting as zero.
- Overall: the average of the subject results, with its level and the mean points.
- Students see **My Results**; parents see **Results** and pick a daughter. Both see released assessments only. Staff open a report card from the student's record and also see unreleased marks, marked as such. Report cards print cleanly.
- The header shows the class she was in **that year**, not her class today (added later). A student record keeps only her current class, so for a past year it comes from the year-end promotion log (her class before she moved up), else that year's attendance registers, else that year's fee bills (grade only). If none of them knows, the header says "Not recorded".
- Last year's results stay visible after a student moves up a grade.

**PDF report cards** (`/api/results/report/:studentId/pdf`, `/api/results/report-cards/pdf`; added later)
- **Download PDF** on every report card gives an A4 PDF made by the server: the letterhead, her details and passport photo, the marks table, both remarks, the levels key, and spaces for the class teacher's and principal's signatures with dates and for the school stamp, with her name and the date at the foot of each page. It shows the same figures as the page, because both are built by the same code. Students and parents can download their own; a long report carries on over a second page.
- **Report cards (PDF)** on the Class Marks Report (when a whole term is picked) gives one PDF with every student's report card for that term, each starting on a new page, for printing a whole class at once. The students are those on the marks report.
- A PDF downloaded by staff that includes marks not yet released says so in red at the top ("Draft: …"), so it isn't handed out by mistake.
- The PDFs use the standard PDF fonts: English and Western European letters, accents, curly quotes and dashes are fine; other characters lose their accent or are left out (e.g. emoji).
- The letterhead on the PDFs is the one admins choose on Header & Footer (see Letterhead below). Until they do, it is the image `backend/assets/letterhead.jpg`, a copy of the website's letterhead kept out of Git like the other school images. Without either, the PDF starts with the school's name and address in plain text.
- These PDFs are the first step towards emailing report cards to parents.

**Emailing report cards to parents** (`/api/results/report-emails`, admins only; added later)
- Academics → **Email Report Cards**: pick a term and one class or the whole school. A preview shows each class, how many of its students' parents can be emailed, and the students whose parents can't be (no parent account, no email, account switched off, an address that bounced before, or a student who has left), so the office can fix those first.
- The email says the term's report card is ready and links to **Results** in the portal, opening that daughter and term. The marks are not in the email, so they stay behind the login; parents can download the PDF there. A parent with two daughters gets one email naming both.
- A class is only emailed once at least one of its term's assessments is released, because parents see released results only. Classes without released results are listed as skipped.
- The emails go through the email queue as a mailing (under the hourly limit, after single emails such as receipts) and show as one mailing in the Email Log. The page lists earlier sendings with how far each has got, and warns when a class has already been emailed for that term.

**Report remarks** (`/api/results/remarks`; added later)
- Academics → **Report Remarks**: pick a class and a term. Each student shows her term mean, level and position, with a box for the **class teacher's remark** and one for the **principal's remark**. A whole class is saved at once; an empty box clears a remark.
- The class's class teacher writes the class teacher's remarks; admins and staff whose position is Principal write the principal's. Admins can write both. A class teacher sees only her own classes; under each saved remark is who wrote it and when.
- Both remarks show under the table on the report card and print with it. A printed report card (and the PDF) ends with signature and date lines for the class teacher and principal and a box for the school stamp. Students and parents see them once at least one of that term's assessments is released.
- Remarks are kept per student and term (at most 500 characters each). Deleting a student deletes her remarks.

**Class Marks Report** (`/api/results/broadsheet`, admins and staff; added later)
- Pick a class, then a whole term or one assessment. Every student is a row and every subject a column, showing each subject's % and level. A term shows the weighted term %, the same figures as each student's report card.
- Each student gets the number of subjects with a result, her total, mean %, level, mean points and **position**. Positions go by mean %, not total, so students taking different electives compare fairly. Equal means share a position (1, 2, 2, 4).
- Below the table: each subject's mean and level, and how many of its students have marks. Above it: the class mean and how many students got each level.
- "–" means she takes the subject but has no mark; an empty box means she doesn't take it. Unreleased marks are included, with a note saying which assessments those are.
- A past year's class still lists its students: those promoted out of it come from the year-end promotion log. A student who left during the term still shows if she has marks.
- **Print** puts it on one landscape page under the letterhead; **Download CSV** gives a file for Excel.

### ✅ Phase 5: Year-end promotion
**Year-End Promotion page** (`/api/promotion`, admin only)
- The admin picks the school year that is ending. Every active student in that year's classes moves on: Grade 10 → 11, 11 → 12, and Grade 12 → graduated.
- Each student keeps her stream: Grade 10 Rose 2026 becomes Grade 11 Rose 2027. Next year's classes are created automatically if they don't exist yet, without class teachers or subject teachers (the admin adds those afterwards).
- A **preview** shows where every student goes before anything changes. Ticking **Repeats** keeps a student in her grade (she moves to the same grade's class for next year).
- The preview also lists active students who would be missed: those with no class, or still in a class from an earlier year.
- Graduates get the status *graduated*, stay linked to their last class, and their login is switched off. Their record and results stay. Parent accounts are not changed.
- Students already placed in next year's classes (e.g. the new Grade 10 intake) are not touched. A year can only be promoted once, unless that promotion is undone.

**Log and undo**
- Every promotion is logged with each student's grade, class and status before and after, who ran it and when.
- **Undo** (the most recent promotion only) puts every student back, switches graduates' logins back on, and removes the classes it created unless someone has since put students in them. Changes made to those students after the promotion are overwritten.

### ✅ Phase 6: Timetable and attendance
**Bell times** (`/api/timetable/periods`)
- The periods of the school day, lessons and breaks, shared by every class timetable. It starts with 8 lessons of 40 minutes (8:00 to 4:00, with a short break, tea break, lunch and games). Admins edit the times on the Bell Times page.
- Changing a period's times keeps the lessons in it. A period that has lessons can't be removed or turned into a break.

**Class timetables** (`/api/timetable`)
- A Monday-to-Friday grid per class. Admins pick the subject for each lesson; staff can view any class.
- The teacher isn't entered on the timetable: it comes from **Subject Teachers**, so changing a subject's teacher updates the timetable.
- Setting a lesson warns (without blocking) if that teacher already has another class at the same time, since some lessons are combined.
- **My Timetable:** teachers see the lessons they teach across classes; students see their class; parents see each daughter's.

**Attendance** (`/api/attendance`)
- One register per class per day: each student is Present, Absent, Late or Excused, with an optional note. Everyone starts as Present, so the teacher only marks the exceptions.
- The class teacher, any teacher of a subject in that class, and admins can take or correct the register. Registers can't be taken for future dates.
- When a student is marked **Absent**, her parents are emailed straight away, once per day only, even if the register is saved again. Late and Excused don't send an email. The page says which absent students have no parent email on record.
- **Reports:** per class over a date range (present, late, absent, excused, and % in school, where late counts as in school). Click a student, or open Attendance from her record, for the days she missed. Students see **My Attendance** and parents see **Attendance** for the year.
- A class with attendance records can't be deleted. Deleting a student deletes her attendance.

### ✅ Phase 7: Calendar, planner and to-do list
**School calendar** (`/api/events`)
- A month view (Monday first) with the month's events listed below; click a day to see only that day. On phones each day shows a dot instead of event names.
- Each event has a title, type (term dates, exams, meeting, sports, holiday, other), a date or date range, optional times and place, details, and an **audience** like announcements: website, staff, students, parents.
- Admins and staff add events. Staff change only their own; admins change any.
- **Repeating events** (added later): every week, every 2 weeks, every month or every year, until a chosen date (yearly ones may repeat with no end; at most two years otherwise). Each date shows on the calendar, the dashboard and the Home page. A date can be changed or removed on its own (**Edit this date** / **Delete this date**: a changed date becomes an event of its own), or the whole series at once. A monthly event on the 31st skips months without one; 29 February only repeats in leap years.
- **Add to my calendar** (added later, everyone): a private link to the user's own school calendar (the events they see in the portal, repeating ones included, from 2 months back to 18 months ahead) for Google Calendar, an iPhone or Outlook, which then keeps itself up to date. The page shows how to add it. **Make a new link** replaces it (the old one stops working) and **Turn off** removes it. Works once the backend is hosted on the internet.
- Staff and admins see every event, so they can plan around them. Students and parents see events for their role and public ones.
- **Website:** the next 4 public events show as **Upcoming Events** on the Home page, below News & Announcements, as cards with a date tile and a tag coloured by category (term dates, exams, meeting, sports, holiday, other), the time, place and up to four lines of description. The section is hidden when there are none.

**To-do list** (`/api/todos`)
- Every user has a private list: a task, an optional due date and note, ticked when done. Overdue and due-today tasks are highlighted; tasks are sorted by due date.
- Finished tasks can be shown, un-ticked, or cleared. Deleting a user deletes their tasks (their calendar events stay).

**Dashboard:** shows the user's open tasks (with how many are due) and the events coming up in the next 30 days.

### ✅ Phase 8: Fees management, with M-Pesa
_Built after Phase 9 and the UI pass. M-Pesa was added next (8b) and runs in test mode until the Daraja keys are set._

**Who:** admins, and staff whose position on the Users page is **Bursar** or **Principal**, manage fees (the **Fees** menu). Other staff don't see fees. Students see **My Fees** and parents **Fees** (picking a daughter).

**Day or boarding** is now part of each student record (on the student form, and a `residence` column in the CSV import, Day if empty), because the two pay different fees.

**Fee structures** (`/api/fees/structures`)
- What a student pays per term, for each year, term (1–3), grade and day/boarding, made of named items (e.g. Tuition, Boarding, Activity), in whole shillings.
- A new year can start as a copy of last year's structures.

**Billing** (`/api/fees/invoices`)
- **Bill Students** makes one invoice per student per term for every current student placed in a class for that year, from the structure for her grade and day/boarding. A **preview** shows each student and amount first, and lists students with no matching structure and students not placed in a class.
- **Invoice emails:** every new invoice is emailed to her parents (active parents with an email address): the term's items, any bursary, the term's total and her whole balance now due, with a button to the fee statement. Billing the whole school is one mailing in the Email Log (sent after single emails such as receipts); billing one student from her fee page emails at once. The preview sends nothing.
- **Forgot password and new-account links:** "Forgot your password?" on the login page (email or admission number) emails a link to choose a new password, valid for one hour and one use. The page answers the same whether or not the account exists, at most 5 requests an hour per visitor and one link per account every 5 minutes. Accounts without an email (some students) still ask the office. The super admin's account can't be reset this way (only by the server script). When adding a user with an email, admins can email a welcome link (valid 3 days) instead of a temporary password, and **Send password link** on the Users list sends one at any time. Only a fingerprint (hash) of each link is stored.
- **Fee reminders** (Fees → Fee Reminders, or Send reminders on Fee Balances): the bursar chooses the smallest balance to remind about (Ksh 1 by default) and previews every current student owing that much, her balance and how many parents can be emailed; students with no reachable parent are marked so the office can call. Sending emails each parent her balance and how to pay, as one mailing in the Email Log. Reminders can be sent once every 7 days; the page shows when they were last sent and by whom.
- **Email invoice:** each invoice on a student's fee page has an **Email invoice** button (bottom right) to send it to her parents again, e.g. after editing it. It shows when the invoice was last emailed and waits an hour before the same invoice can be sent again, so repeated presses don't flood the parents.
- Students already billed for the term are skipped, so billing can be run again after new students join. One student can also be billed from her fee page.
- The items are copied onto the invoice, so later changes to a structure don't change invoices already made. The bursar can edit an invoice (add a trip, remove boarding, change the bursary, add a note) or delete one made by mistake.
- **Bursary:** a percentage set on the student's fee page and taken off each new invoice (rounded to whole shillings). It isn't shown on the student record, which teachers can see.

**Payments** (`/api/fees/payments`)
- The bursar records money received: amount, cash, bank deposit, M-Pesa, cheque or other, a reference, the date paid and a note. Each payment gets a receipt number (RCT-00001, …) that is never reused.
- An M-Pesa code can only be recorded once, so the same payment isn't counted twice.
- The receipt can be emailed to the parents, with the new balance.
- A payment entered by mistake is **voided** with a reason, never deleted: it stays listed (struck through) with who voided it, and stops counting.
- **Payments Received** lists the payments in a period (this month by default) with the total, per payment method.

**Balances and statements**
- A student's balance is everything invoiced minus everything paid, over all years, so arrears and overpayments carry forward on their own.
- **Fee Balances** lists students with what they were billed, paid and owe, by class or name, with totals; "Only those who owe" narrows it down.
- Each student's **statement** lists charges and payments by date with a running balance, each term's invoice in detail, and her payments. Parents and students see the same statement, without voided payments.
- A student with fee records can't be deleted (set her status to Left instead).

**M-Pesa** (`/api/mpesa`, Safaricom Daraja)
- **For the super admin only for now** (since 24 December 2026): until M-Pesa works with the school's own paybill, parents, students and the bursar don't see the Pay with M-Pesa box, the bursar's prompt or the M-Pesa page, and the server refuses their M-Pesa requests. The setting `MPESA_OPEN_TO_ALL=true` opens it to everyone. Recording an M-Pesa payment by hand with its code stays open to the bursar.
- **Pay with M-Pesa:** on My Fees, a parent (or the student) enters a phone number and an amount (her balance by default). The M-Pesa PIN prompt (STK Push) appears on that phone, the page waits for the answer, and once paid the payment is recorded with a receipt number and the statement updates.
- **The bursar can send a prompt** from a student's fee page, e.g. to a parent who is on the phone or at the office. Her parents' numbers are suggested.
- **Paybill:** a payment made from the M-Pesa menu to the school's paybill, with the admission number as the account number, is recorded for that student automatically (capitals and spaces in the account number don't matter).
- Every M-Pesa payment emails the receipt to the parents, like a payment recorded by hand.
- **Unmatched paybill payments** (an account number that is no student's admission number) wait on the **M-Pesa** page, where the bursar picks the student, or sets the payment aside with a reason (e.g. sent to the wrong paybill). The page also lists the prompts sent and how each ended (paid, cancelled, not paid, waiting), with a **Check now** button for one still waiting.
- **Until M-Pesa is switched on** (added later): the M-Pesa page tells the bursar that parents pay through the school bank's paybill (`schoolBank` in `portal/fees/feeOptions.ts`, a placeholder), and that those payments are recorded by hand on the student's fee page with the M-Pesa code. The school may go live with M-Pesa off.
- **Nothing counted twice:** an M-Pesa code is recorded once. Safaricom posts each result to the server, and the page waiting for a prompt also asks Safaricom, so a lost message doesn't lose a payment; whichever arrives first records it. If the same money still ends up recorded twice, the extra receipt is voided automatically with the reason.
- **Modes** (`MPESA_ENV` in the backend settings): *off* (hidden); *simulate*, a test mode with no Safaricom calls, where prompts succeed after a few seconds and the bursar can fake a paybill payment; *sandbox*, Safaricom's test system; *production*, the school's paybill. Simulate is the default in development and can't be used in production; production defaults to off.
- Safaricom posts results to the API, so the API must be on HTTPS for M-Pesa to work. The addresses include a secret so no one else can post fake payments.

**Printing** (added later)
- **Receipts:** every receipt number on a statement and on Payments Received opens a printable receipt: the school header, receipt number, date, student and class, how it was paid, the amount, and her balance straight after that payment. Students and parents can print their own; the bursar can also print a voided receipt, which is stamped VOID.
- **Statements:** a **Print statement** button on the bursar's student fee page and on My Fees prints the statement with a school header and her details, without the forms, the M-Pesa box and the buttons.
- **Timetables:** a **Print** button on Class Timetables and My Timetable prints each timetable on one landscape page with a heading (a parent's daughters each get their own page). An admin's printout shows the subjects, not the dropdowns.
- **Letterhead:** receipts, statements, timetables, report cards and the class marks report all print under the school's letterhead (logo, name, address, phones and email). Admins choose it in **Website → Website Pages → Header & Footer → Letterhead** (a wide JPG or PNG from the Media Library; WebP and GIF are refused because the PDF report cards can't show them), with one undo like other page edits. Printouts and PDF report cards use it at once. Until one is chosen, the original image is used (`frontend/src/assets/images/letterhead.jpg` for printouts and `backend/assets/letterhead.jpg` for PDFs, both outside Git). Passport photos on the PDF report cards were left out by a bug until this change; they now show.
- **Logo:** the school logo is chosen the same way (Header & Footer → Logo). It shows at the top of every website page, in the portal menu and on the browser tab. Until one is chosen, the original logo is used, and the tab shows a square icon made from it (`favicon.png` and `apple-touch-icon.png`, made by `npm run images:shrink`).

**Dashboard fees card** (added later)
- Admins, the bursar and the principal see a **Fees** card on the dashboard: the total owed across the school (students who have left included, since they may still owe), how many students owe, money held as credit, and the money received this term with the number of payments and the share of the term's bills paid. Other staff don't see it.
- There are no term dates in the system, so "this term" is the latest term that has been billed, counted from the day its first bill was made.
- The demo data (`npm run seed:demo`, local only) now includes fee structures, Term 2 and 3 bills and payments, so the fees pages and the card can be tried out.

### ✅ Phase 9: Site management (CMS)
_Built before Phase 8, by choice: the website comes first, then a UI pass, then fees._

**Website pages** (`/api/site`)
- Admins edit the public pages from the portal (**Website → Website Pages**): Home, About Us, Admission, Programmes, Facilities, Donate, Contact Us, the Gallery's heading, and the header and footer shown on every page. The Gallery's albums and photos have their own pages (see Gallery below).
- **Admission → How to pay fees** (added later): a highlighted box under the fees table with the school's bank, paybill, account number and account name, plus a short note. Admins edit the details and note on the Admission page; emptying the details hides the box.
- Each page's editor follows the page from top to bottom: headings, paragraphs, bullet lists, pictures, links, and repeating items such as carousel slides, fee table rows, downloadable forms, programme cards and partners (add, remove and reorder them).
- The original text stays in the website's code. Only the parts an admin changes are saved, so the site still shows its full content if the server can't be reached, and **Restore original page** puts the original back.
- **A save goes live straight away.** The version before the last save is kept: **Undo last save** brings it back (pressing it again redoes the save). Changed fields are marked, each with a **Use the original** link.
- **School in Numbers** on the Home page is counted from the school's records (`GET /api/site/numbers`): active students, active staff logins, subjects offered, or this year's classes. Each figure in the editor has a **Count from** choice, or shows a typed number instead (e.g. years since founding). A count of zero is not shown.
- Text is never treated as HTML. The only formatting is a blank line between paragraphs and `**bold**`. Links must start with `https://`, `mailto:`, `tel:` or `/`; others are not shown. Phone numbers and email addresses on the Contact and Donate pages become links automatically. Only a Google Maps embed address is shown in the map.

**Media library** (`/api/media`)
- Pictures (JPG, PNG, WebP, GIF, up to 5 MB) and PDFs (up to 10 MB), uploaded from the **Media Library** or straight from a page's editor.
- Files are stored **in the database**, so they move and are backed up with the rest of the data, whichever host the API ends up on. The file's first bytes are checked against its type, and SVG and HTML are refused.
- Large JPG and WebP photos are shrunk in the browser to at most 1600 pixels wide before upload (a 5 MB phone photo becomes a few hundred KB).
- The built-in photos (the original pictures of each page) are website-sized copies in `assets/images/site/`, made with `npm run images:shrink`: 1600 pixels wide for computers and a 960-pixel copy that phones download instead (pictures and page banners pick it on small screens). The full-size photos stay in `assets/images/originals/`. On the Home page, slides and the wide picture bands load only when they are about to be seen. All 21 built-in photos together are about 3.6 MB, and their phone copies about 1.4 MB (down from about 29 MB at first).
- No picture makes a page scroll sideways: the Home page's wide picture bands sit between the page's containers instead of being sized to the window.

**Search engines and AI assistants** (added later)
- Every public page has a **Search engines** section in its editor: a search title (the link in Google and the browser tab, under 60 characters) and a search description (the line under it, 120 to 160 characters). Sensible ones are filled in.
- **Pages written at build time:** the site is drawn by JavaScript, which most AI crawlers (and WhatsApp/Facebook link previews) don't run. So `npm run build` also writes each public page as its own HTML file (`index.html`, `about.html`, `admission.html`, …) with its text, search title and description, a canonical address, social preview tags (with a 1200 × 630 picture, `og-image.jpg`) and the school's details for Google (schema.org `HighSchool`: name, motto, address, phone, email, map position). The browser then draws the page as usual and swaps in any newer text saved since the build. The text is the original text, or the live site's saved edits when the build is given `PRERENDER_API_URL`.
- **Other files from the build:** `app.html` (the plain app, for the portal, login and album pages), `sitemap.xml` (the public pages and published albums), and `llms.txt` (a short plain-text guide to the school and its pages for AI assistants).
- **robots.txt:** search engines and AI assistants that search the web to answer a question (ChatGPT search, Claude, Perplexity) may read the public pages; crawlers that collect text to train AI models (GPTBot, ClaudeBot, Google-Extended, CCBot and others) are blocked; nobody may read the portal or login, which are also marked "don't index" in the page.
- **`.htaccess`** (Apache): `/about` is served from `about.html`, any other address that isn't a file from `app.html`, and `/about/` redirects to `/about`.
- The library shows which pages use each file. A file in use, or kept for undo, can't be deleted.

---

### ✅ UI pass: portal look and dashboard
_Built after Phase 9, before Phase 8._
- New portal frame: a white rounded panel on a tinted page, a side menu with the school logo, icons and the current page as a pink pill, and a top row with search (pages, and students for staff), a notification bell (unread website messages for admins) and the user.
- **Log out** is the last item of the side menu, just after the sections. On computers the menu stays in view while the page scrolls (when the sections don't fit in the window, only their list scrolls).
- On computers the side menu can be shrunk to icons only (the menu button under the logo; remembered on that computer). A section's pages then pop out beside its icon. Phones and tablets keep the slide-in drawer.
- On phones and tablets the menu slides in from the left.
- New dashboard (`GET /api/dashboard/stats`, read-only): four summary tiles, a bar chart (students per class, or a daughter's latest results by subject), an attendance ring (today's registers, or her attendance this year), the latest marks, quick links, and a side column with a month calendar, upcoming events and the notice board.
- Admins and staff see school-wide figures; students and parents see her / their daughters' (released results only).

### ✅ Email ready for going live
_Built after Phase 8, so email works well before the portal goes live._

**Sending through the school mailbox, in a queue**
- Emails are sent through a mailbox on the school's domain (noreply@), with Reply going to the school office.
- Every email first joins a queue (the Email Log) and the server sends it, keeping under the hosting's **hourly sending limit** (`MAIL_MAX_PER_HOUR`). A mailing to all parents goes out over a few hours instead of being refused by the mail server.
- Emails to one person (receipts, absences, contact replies) go before bulk mailings, so a big announcement never holds up a receipt.
- A temporary problem (server busy, connection lost) is retried after 5 minutes, 30 minutes and 2 hours, then marked failed. An address the receiving server refuses fails at once. Nothing is lost if the server restarts, and an email is never sent twice by the queue.

**Nicer emails**
- Every email has an HTML version with the school's name and colours, the details in a neat table (e.g. a receipt's number, amount and date) and a button to the right portal page, plus a plain-text version for simple mail programs. Everything put into an email is escaped, never treated as HTML.

**Delivery checks**
- Every 15 minutes the server reads the noreply mailbox for **bounce reports** ("could not deliver"). The bounced email is marked in the Email Log, and the person's address is flagged on the Users page so an admin can correct it. The receiving server's reason is shown in full, on one line. Changing the address, or "Address is right", clears the flag.
- The **Email Log** has tiles for what is waiting, how many were sent in the last hour (against the limit), and failed and bounced emails in the last 7 days, plus when the bounce check last ran.
- A mailing (e.g. an announcement emailed to every parent) is **one row** with its counts ("36 sent · 3 failed"), which opens to list each email. Status tabs with counts, a search by address or subject, a type filter and dates help find an email; older rows load 50 at a time.
- Clicking an email opens it in a **side panel**: its details, the full error for a failed or bounced one, the email as sent (or its plain text), and **Send again** for a failed one. **Send test email** checks the mailbox settings straight away; it goes to `MAIL_TEST_TO` when that is set in the backend settings, otherwise to the super admin's own address.
- **Manage Announcements** shows each mailing's progress: how many are waiting, failed or bounced.
- In development (no `SMTP_HOST`), emails are still printed in the backend terminal and nothing is sent.
- Emails carry the school crest beside the name **Petal Girls Senior School**. The crest travels inside each email as a small attached picture (`backend/assets/email-logo.png`, made by `npm run images:shrink` and kept out of Git like the other school images), so it shows even in mail programs that block pictures from the web. Without that file, the website's `logo.png` is used instead.

### ✅ Principal's Email
_The principal's own mailbox (principal@), inside the portal under Communication._
- Only for the person who logs in with the principal@ address, and the super admin. Nobody else sees the menu link or can open the page.
- It is the **same mailbox as in webmail**: nothing is copied into the school database, so reading, starring or deleting in one shows in the other.
- Folders (Inbox, Sent, Junk, Trash…) with unread counts, newest first, 50 at a time, and a search by sender, recipient or subject. The list checks for new mail every minute.
- Opening an email marks it read. HTML emails are shown in a closed-off frame (no scripts; links open in a new tab), and pictures from the internet stay hidden until **Show pictures** is pressed, because loading them tells the sender the email was opened. Attachments are downloaded, never opened in the portal.
- **Reply**, **Reply all** (everyone except principal@), **Forward** (the attachments go along), **New email**, with files attached (up to 10 MB together). Emails are sent from principal@ straight away, not through the school's email queue, and a copy is kept in Sent. A reply is threaded with the original, which is marked "replied".
- Star, mark unread, move to Trash, back to the Inbox, or delete for good from Trash.
- Every send and change is in the Audit Log. The mailbox password is a server setting (`PRINCIPAL_MAIL_PASS`); with it empty the page is off.

### ✅ Announcements: formatting and attachments
**Formatting**
- The message box has a toolbar: **bold**, *italic*, headings, bullet and numbered lists, and links (Ctrl+B and Ctrl+I work too), with a **Preview** tab.
- The buttons add simple marks to the text (`**bold**`, `*italic*`, `## heading`, `- point`, `[text](address)`). The text is never treated as HTML, so a message can't carry harmful code. Web addresses typed into a message become links. Older announcements show as before.
- Emails show the same text without the marks: bullet points stay, and a link shows its address.

**Attachments**
- Up to 5 pictures or PDFs per announcement (pictures up to 5 MB, PDFs up to 10 MB). Big phone photos are shrunk before upload, as on the website pages.
- Pictures show as thumbnails and PDFs as links, in the portal and in News & Announcements on the Home page.
- Only the people who can see the announcement can open its files: a parents-only circular stays with parents (staff and admins can open all). Files on a public announcement open for anyone.
- The files are kept in the database, apart from the website's media library. Removing a file from an announcement, or deleting the announcement, deletes the file. An upload from a form that was never saved is deleted after a day.
- Emails name the attachments and link to the portal instead of carrying the files, so a mailing to every parent stays small.

### ✅ Gallery: albums managed in the portal
**On the website**
- The Gallery lists **albums** (e.g. "Sports Day 2026"), newest first, each with a cover photo, its date and number of photos. Opening an album shows its photos as a grid.
- Selecting a photo opens a **viewer** over the page: the photo large with its caption, Previous / Next, the arrow keys, swiping on phones, and Esc to close.
- The grids load small copies (about 40 KB each); the full photo (at most 1600 pixels wide) loads only when opened. The old Gallery loaded about 45 MB of original photos.

**In the portal** (**Website → Gallery**, admins only)
- Create an album (title, date of the event, description). It stays a **draft**, hidden from the website, until it is published, so photos can be uploaded and captioned first.
- Add many photos at once. Each one is shrunk in the browser before upload (a 6 MB phone photo becomes about 250 KB) and a small copy is made for the grids. JPG, PNG and WebP are accepted.
- Caption photos, reorder them (drag a photo to its new place, or use the ← → buttons on keyboards and phones; added later), choose the album's cover (otherwise its first photo), move a photo (with its caption) to the end of another album, delete photos, publish or hide the album, and delete it with its photos. An album whose last photo is deleted or moved away is hidden automatically.
- The Gallery's heading and introduction are edited under **Website Pages → Gallery**.
- Photos are stored in the database like the other website pictures, apart from the Media Library.
- The 15 photos the Gallery showed before were loaded into a first album, "Life at Petal Girls School", with a one-off script.

### ✅ My Profile and passport photos
- **My Account → My Profile** (everyone): a passport photo and the phone number can be changed. Name, email, admission number and role are shown but changed only by admins, because they are logins and appear on school records.
- **Passport photo:** the chosen picture is cut to passport shape (7 : 9) from the middle and shrunk in the browser to a small JPG (about 40 KB) before upload. JPG, PNG and WebP are accepted.
- **Students:** a student's photo is on her school record and her login at once. She can set it herself, her parents can set it from **My Daughters**, and admins from her record (also for students without a login). Giving her a login later uses her record's photo.
- **Where photos show:** the top bar and the dashboard (your own), the Users list, a student's record, My Daughters / My Details, and the report card (printed too).
- **Private:** photos are only shown to people logged in. Staff and admins see everyone's; students and parents see their own and their daughters'. A replaced or removed photo is deleted, and so is the photo of a deleted account or record, unless the student's record or login still uses it.

### ✅ Super admin and audit log
- **Super admin:** an admin account (the school's developer) set up only by a script on the server (`npm run superadmin -- <email>`), so it can't be granted from the portal. Other admins (e.g. the principal and the ICT officer) keep everything they could do before, except:
  - **Admin accounts:** only the super admin can create an admin, make someone an admin, or edit, deactivate, reset the password of or delete another admin. Every admin can still edit their own name, email and phone. Nobody can change the super admin's account from the portal.
  - **Hidden account:** other admins don't see the super admin's account in the Users list or in the class teacher and subject teacher choices; the API answers "User not found" for it. Their name is also left out wherever others see who did something (announcements, events, website files and pages, promotions, remarks, registers, timetables, receipts, mailings), and their photo answers "not found". Only the Audit Log keeps it. Names go through `users/hiddenUsers.ts`: `personFor()` for `.populate()`, `namesFor()` for names saved as text. Text that others can read (pages, error messages, the school's guides) calls the super admin "the author"; the code keeps `isSuperAdmin`.
  - **Email Log** (test email, retries) is for the super admin only.
  - **Risky actions:** undoing a year-end promotion and restoring a website page to its original text. "Undo last save" on a page stays open to all admins.
- **Audit Log** (super admin only, under User Management): every change made in the portal (who, when, what, and what was sent), plus every login and failed login with its address. Passwords are never recorded; long content (e.g. a full mark sheet) is cut down to its field names. Personal to-do lists aren't recorded. Rows can't be edited or deleted. Filter by dates, area and name. **Download CSV** saves every row matching the filters shown (not just the 50 on screen; at most the newest 5,000, so choose dates for older ones), with the same plain wording, Kenyan times, the item, area, address and details, ready for Excel.

### ✅ Maintenance mode
- **User Management → Maintenance Mode** (super admin only): **Close the portal for maintenance**, with a message (500 characters at most, a default is filled in) and an optional expected end time (Kenyan time). **Open the portal again** ends it. Both are in the Audit Log ("Portal closed" / "Portal open"). The page shows a preview of what everyone else sees.
- **While it is on** (`maintenanceGate` in `modules/maintenance/maintenance.ts`, mounted in `app.ts` before every route):
  - Every API request gets `503 { error, maintenance: true }` unless the user is the super admin, or it is one of these:
    - `/api/health`, `/api/maintenance`, `/api/payhooks/…` (Safaricom), login and logout;
    - website reads (GET only): `/api/auth/me`, `/api/site/…`, `/api/media/…`, the public gallery, public announcements and their files, `/api/events/public`, calendar feeds.
  - Login refuses everyone but the super admin with the same message.
  - The contact form gets its own message ("Messages can't be sent while the school system is being updated…").
- **On the website and in the portal** (`portal/maintenance/`):
  - `useMaintenance()` asks `GET /api/maintenance` every minute, and at once when any request comes back with `maintenance: true` (`api/client.ts` fires the `portal-maintenance` event).
  - The portal (`PortalLayout`) and `/login` show `MaintenancePage` (logo, "We'll be back soon", the message, expected back, Try again, a link to the website, the office phone from Header & Footer). The login page has an **Administrator login** link under it, for the super admin.
  - The super admin sees an orange reminder bar in the portal, and the public website shows a blue notice bar at the top (`MaintenanceBar`).
- **Storage:** one `maintenance` document (on, message, until, who and when), read again at most every 10 seconds by each server.

### ✅ Website and portal: no right-click or inspect shortcuts
- On every page of the built site, the portal and login pages included (`frontend/src/protect.ts`, called in `main.tsx`), the right-click menu and the shortcuts for the developer tools (F12, Ctrl+Shift+I/J/C/K), View source (Ctrl+U) and Save page (Ctrl+S) are blocked, on Macs too. Off in development.
- Left alone: form fields, long press on phones, copying and printing.
- **Only a deterrent:** the browser's own menu still opens these tools, so nothing secret may be in the website's code. Real protection is in the API, which checks every request.

### ⏳ Card payments (Paystack): fees and donations
_Planned, not built yet. Some parents pay fees by card, and donors (many abroad) want to give by card._

**Why Paystack, not Stripe:** Stripe doesn't open accounts for Kenyan-registered businesses. Paystack, a Stripe company, does: it takes Visa and Mastercard (local and foreign) and pays out in Kenyan shillings to the school's bank.

**Step 1: payments core (backend)**
- A new `cardpay` module, built like M-Pesa: one file holds all calls to Paystack (start a payment, check a payment), and a record is kept of every card checkout (fees or donation; pending, paid, failed, abandoned, or amount mismatch).
- The payer goes to Paystack's secure page and comes back to the website, which asks Paystack whether the payment went through. Paystack also notifies the API directly (a signed message, checked before use). Whichever arrives first records the payment; the other changes nothing, so a payment is never counted twice.
- The amount and currency are checked against what was asked for; a mismatch is set aside for the bursar.
- Modes, like M-Pesa: *off*, *simulate* (a pretend checkout for development, no Paystack account needed), *test* (Paystack's test keys and test cards) and *live*.

**Step 2: fees by card**
- **Pay by card** on My Fees, next to Pay with M-Pesa (amount = her balance by default), and on a student's fee page for the bursar.
- A paid card payment is recorded automatically as a fee payment (method "Card") with a receipt number, and the receipt is emailed to her parents, the same as M-Pesa.
- "Card" also becomes a method the bursar can choose when recording a payment by hand (e.g. a card machine at the office).
- A **Card Payments** page for the bursar: every attempt with its status and the card's last 4 digits.

**Step 3: donations by card**
- A **Give by card** form on the Donate page: suggested amounts or another amount, name, email, an optional message, and "don't show my name". Foreign cards are charged in Kenyan shillings and converted by the donor's bank.
- A thank-you page, a thank-you email to the donor, and an email to the school office.
- The form's heading, text, suggested amounts and thank-you text are edited under **Website Pages → Donate**. The form is hidden when card payments are off.
- A **Donations** page in the portal (admins and finance staff): donations by date with totals per month and year, and a copy-as-spreadsheet button.

**Before going live (the school's part)**
- Open a Paystack Kenya business account (school registration certificate, KRA PIN, a director's ID, the payout bank account). Test keys are available straight after signing up.
- Decide who pays Paystack's per-payment fee (planned: the school, so a parent paying Ksh 10,000 is credited Ksh 10,000).
- Host the API on HTTPS and give its address to Paystack for payment notifications.

## 4. Planned improvements (to revisit)

These are known follow-ups, deliberately left simple for now:

- **Email:** an unsubscribe option for announcement emails, email templates editable in the portal, and SMS for urgent messages.
- **Gallery:** moving several photos at once (one at a time today), and showing an album's photos on other pages.
- **Announcements:** pictures inside the text (today they show below it), and formatting in the HTML email (today the email gets plain text).
- **Student import:** if the school's own spreadsheet uses different column names, add a column-matching step; optionally allow updating existing students from a file. Excel (.xlsx) upload if CSV proves awkward.
- **Results and reports:** subject analysis (e.g. how each subject did across classes and terms); remark suggestions by level; a position in class on the report card (if the school wants it); later, one Reports page listing every report a user can open.
- **Calendar and to-do:** email reminders for tasks due (needs a scheduled job on the server), and turning an event into a to-do.
- **Timetable:** Saturday lessons (only Monday to Friday today), and a whole-school view to spot clashes.
- **Attendance:** taking it per lesson instead of once a day; an email or SMS when an absence is corrected; SMS to parents instead of only email.
- **Website pages:** more than one undo step (a version history); a preview before publishing; new page sections or whole new pages (today each page's layout is fixed and only its content changes).
- **Fees:** card payments through Paystack (planned in steps, see **Card payments** above); M-Pesa extras (a Till / Buy Goods number, Safaricom's transaction status check for disputed payments, refunds); automatic fee reminders on a schedule (the bursar sends them by hand today); payment plans; exporting balances to a spreadsheet.
- **Roles and permissions:** four roles plus a super admin today. Later: finer access for staff by position (e.g. Teacher, Bursar, Principal) and per-feature permissions.
- **Audit log:** keeping rows for a set time only (today they are kept forever), exporting to a spreadsheet, and showing the old value next to the new one.

---

## 5. Running the project locally (short version)

See **Run locally** at the top of this file. In short:

```sh
# Terminal 1: backend (needs MongoDB running)
cd backend
npm install
npm run seed:admin   # first time only
npm run dev

# Terminal 2: website + portal
cd frontend
npm install
npm run dev          # http://localhost:5300, portal login at /login
```

In development, emails are printed in the backend terminal and M-Pesa runs in its test mode (simulate). Neither needs outside accounts.
