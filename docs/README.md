# Petal Girls Senior School: school management system

**Project plan and progress report**

_Last updated: 24 December 2026_

This document explains, in plain language, what the school's new system does, how it is being built, what has been delivered so far, and what comes next. It is written for the school's management, board and staff.

The technical details for developers are in the [developer guide](DEVELOPER.md).

---

## 1. Why this project

Petal Girls Senior School (Naivasha) is a girls' senior school following the Competency-Based Curriculum (CBC), for Grades 10, 11 and 12. The first Grade 10 class joins in 2026.

**Where we started:** the school had a public website with information pages (Home, About, Admission, Programmes, Facilities, Gallery, Donate, Contact). Its content could only be changed by a developer, and contact messages went through an outside form service.

**The goal:** grow the website into a **school management system**. Staff, students and parents log in to one place, called the **portal**, and each sees what concerns them. At the same time, the school office can update the public website itself, without a developer.

**What the school asked for:**
1. Student records
2. Class timetables and attendance
3. Email to parents, staff and students
4. Announcements
5. Accounts for staff, students and parents, each with the right access
6. Results (marks) and report cards
7. Moving students up a grade at the end of each year
8. School fees, including M-Pesa payments
9. A school calendar and a personal to-do list
10. Editing the public website

All ten are now built.

---

## 2. Who uses the system, and what they can do

### The school office and administrators
- **Accounts:** create accounts for staff, students and parents, switch them off, and send password links by email.
- **Students:** keep student records, link parents to their daughters, and import a whole intake from a spreadsheet.
- **Classes, timetables and attendance:** set up classes, bell times and timetables, and see attendance reports.
- **The website:** edit every page, change the logo, letterhead and photos, and run the photo gallery.
- **Communication:** send announcements, optionally by email. Read and answer messages sent from the website's Contact page.
- **End of year:** move every student up a grade with a preview first and an undo afterwards; graduates' accounts are switched off.

### The principal
- **Everything an administrator can do.**
- **Communication:** announce to parents and to the public website. Ordinary teachers post only to staff and students.
- **Report cards:** write the principal's remark on every report card.
- **Email:** read and send the principal's own school email (principal@) inside the portal, including replies to website messages.
- **Fees:** see the school's fees picture.

### Teachers
- **Marks:** enter marks for the subjects and classes they teach, typed in or uploaded from a spreadsheet.
- **Attendance:** take the daily register. Parents of absent students are emailed straight away.
- **Report cards:** class teachers write their remarks.
- **Planning:** see the class marks report (positions, means, levels), their own timetable, and the school calendar.

### The bursar
- **Fee structures and billing:** set fee structures per grade, term and day/boarding, and bill every student for a term in one step.
- **Payments:** record payments, print or email receipts, and void mistakes (nothing is ever deleted).
- **Balances and reminders:** see balances and statements, and send fee reminders to parents who owe (at most once a week).
- **Invoices:** invoices are emailed to parents automatically when students are billed.

### Parents
For each of their daughters:
- **School work:** results and report cards (once released by the school), downloadable as PDFs.
- **Attendance and timetable.**
- **Fees:** the fee statement and receipts.
- **News:** announcements and the school calendar. The calendar can be added to their phone or Google Calendar (once the system is online).
- **Photo:** her passport photo, which they can update.

### Students
- Their own results, report cards, attendance, timetable, fees, announcements and calendar.

### Visitors to the website
- **The pages:** up-to-date information pages, news and announcements, upcoming events, and the photo gallery in albums.
- **Contact:** a contact form that reaches the school office. The visitor gets an automatic reply.
- **Search and sharing:** the website is prepared for Google, AI assistants and WhatsApp link previews.

---

## 3. What has been delivered, and when

The work was done in **phases**, one area at a time, starting with what was easiest to connect to the existing website. Each phase was finished and checked before the next one began.

| Phase | What it delivered | Done |
|---|---|---|
| 0 | Preparing the website's code for the new system | 19 Dec 2026 |
| 1 | Logins for admins, staff, students and parents; managing accounts | 20 Dec 2026 |
| 2 | Announcements; website contact messages handled by the school itself; email | 20 Dec 2026 |
| 3 | Classes and student records, parents linked to daughters, spreadsheet import | 20 Dec 2026 |
| 4 | Subjects, teachers per subject, CATs and exams, the CBC grading scale, marks, report cards | 20 Dec 2026 |
| 5 | Year-end promotion with preview and undo | 20 Dec 2026 |
| 6 | Bell times, class timetables, daily attendance with emails to parents | 21 Dec 2026 |
| 7 | School calendar, to-do lists, upcoming events on the website | 21 Dec 2026 |
| 9 | Editing the public website and a library of pictures and documents | 21 Dec 2026 |
| — | A new look for the portal, with a dashboard for every user | 21 Dec 2026 |
| 8 | Fees: structures, billing, payments, receipts, balances, statements | 21 Dec 2026 |
| 8b | M-Pesa payments (in test mode until the school's paybill is connected) | 21 Dec 2026 |

Phase 9 was done before Phase 8 on purpose: fees with M-Pesa depend on accounts from outside the school, so the website work came first.

**Improvements added after the main phases:**
- **22 December:**
  - email made reliable (sent in a queue within the email host's hourly limit, failed emails retried, bad addresses flagged);
  - pictures and PDFs on announcements;
  - the photo gallery managed by the school;
  - profiles and passport photos for everyone;
  - a super administrator, and a record of every change (the audit log);
  - students who leave lose access automatically.
- **23 December:**
  - **Printing:** printouts on the school letterhead (receipts, statements, timetables, report cards).
  - **Reports:** the class marks report, teacher and principal remarks, PDF report cards for one student or a whole class, and emails telling parents their report cards are ready.
  - **Website:** a faster website with lighter photos, the 2027 Admission page, the bank paybill details, and search engine preparation.
  - **Marks:** marks can be uploaded from a spreadsheet.
  - **Fees:** a fees summary on the dashboard.
- **24 December:**
  - **Email:** the principal's email inside the portal, and replies to website messages.
  - **Fees:** invoices emailed to parents, and weekly fee reminders.
  - **Passwords:** "forgot password" by email, and welcome links for new accounts.
  - **Records:** editing a parent's details, and downloading the audit log for Excel.
  - **M-Pesa:** shown only to the super administrator until it is connected.
  - **Portal:** a side menu that can shrink to icons.
  - **Gallery:** photos can be moved between albums.
  - **Calendar:** repeating calendar events, and the calendar on phones and Google Calendar.
  - **Maintenance mode:** the super administrator can close the portal while work is done.
  - **Going live:** the new website and the portal are online, with a backup made every day.

---

## 4. Important decisions, in plain words

| Topic | What was decided | Why |
|---|---|---|
| One system | The public website and the portal are one system | One place to maintain, one look, one login page |
| Logging in | With an email address, or for students their admission number | Not every student has an email address |
| Passwords | New users get a link to choose their own password (or a temporary one they must change) | Nobody else ever knows a user's final password |
| Who sees what | Admins, staff (by position, e.g. Principal, Bursar), students, parents, plus one super administrator | Each person sees only what concerns them |
| Results | Hidden from students and parents until the school releases them; missed tests aren't counted as zero | The school controls when results are seen, and the averages stay fair |
| Money | Payments are never deleted, only cancelled with a reason; every payment has a receipt number | A complete, trustworthy record for audits |
| Website text | The school edits it in the portal; the original text is always kept and can be restored | Mistakes can be undone |
| Details not yet given by the school | Built as settings the school can change (stream names, grading scale, bell times, term dates) | Work didn't have to wait, and the school stays in control |
| Outside services | M-Pesa and email each have a test mode | Everything can be tried safely before going live |
| Code | Simple and well documented | The school's own developer can maintain it |

---

## 5. Keeping information safe

- **Private records:** results, fees, attendance and photos are only shown to people who are logged in, and only to those who should see them. A parent sees only her own daughters.
- **Locked out at once:** a switched-off account is locked out immediately, including students who leave the school.
- **A record of every change:** the audit log records every change and every login: who, what and when. It can't be edited.
- **Maintenance mode:** while the system is being worked on (for example when the school's data is first imported), the super administrator can close the portal with one switch. Everyone else sees a "We'll be back soon" page with a message and the expected time back, and can't log in. The public website stays open with a short notice, and M-Pesa payments are still received.
- **Risky actions are limited:** sensitive actions (managing administrator accounts, undoing a promotion, restoring a web page) are limited to the super administrator.
- **Passwords:** they are stored scrambled, and a password reset link works once and only for an hour.
- **Email:** emails never contain marks or other private details. They link to the portal instead.
- **Backups:** all records, including uploaded photos and documents, are kept in one database, so a backup covers everything. A backup is made automatically every day, and the last 14 are kept.

---

## 6. What the school needs to provide

These details are set by the school in the portal. Sensible defaults are in place until then:
- **Classes:** the real stream names, and a copy of the school's student spreadsheet to check against the import template.
- **Assessment:** the grading scale and how CATs and exams are weighted (the CBC scale is set by default).
- **Timetable:** bell times, and whether there are Saturday lessons.
- **Calendar:** the 2027 term dates, exam weeks and main events.
- **Confirmations:** a few choices, for example whether streams are reshuffled between grades, and whether graduates keep access to their results.

---

## 7. What comes next

**Smaller improvements, in progress one at a time:**
- **Student import:** matching the school's own spreadsheet columns.
- **Announcements:** pictures inside announcements.
- **Timetable:** Saturday lessons, and a whole-school timetable view.
- **Reports:** one page listing every report.
- **Staff access:** finer access for staff by position.

**Needing accounts from outside the school:**
- **M-Pesa:** connecting the school's own paybill (until then, payments to the bank paybill are recorded by the bursar).
- **SMS:** for urgent messages.
- **Card payments:** fees and donations by card, through Paystack, which serves Kenyan schools. This is planned in three steps, described in the developer guide.

**Live since 24 December 2026:** the new website, the portal and the school's email are running online. What remains is for the school to:
- add the principal and staff accounts;
- enter the subjects, classes and fees for 2027;
- import the students, and then invite parents to log in.

---

## 8. How the work is managed

- **One improvement at a time:** each is finished and checked before the next starts.
- **Tested before it is kept:** each change is tested with made-up records, never the school's real data, including how it looks on a phone.
- **Records of every change:** every change is saved with a description of what changed and why, so the history can be followed.
- **This plan is updated after every piece of work.**
