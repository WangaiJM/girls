# Petal Girls Senior School

**With God We Triumph**

Petal Girls Senior School provides education and opportunities for girls in the community, alongside Petal Vocational Training Centre. We aim to create a safe, supportive environment where learners can build knowledge, confidence, practical skills, and opportunities for the future.

## Our Mission

To provide a conducive environment for girls and offer high-quality, holistic education that enables learners to become responsible and reliable members of their families and communities.

## Our Vision

To provide high-quality, holistic education and learning opportunities that help girls reach their potential.

## Our Objectives

We work to expand girls’ access to education, support their continued learning, and help them develop the skills and self-reliance to contribute to their communities.

## Learning at PGSS

The Senior School follows the Competency-Based Curriculum (CBC). Learning engages students through practical tasks, creativity, contemporary teaching methods, and strong values. Programs include core learning areas, STEM, talent development, leadership, and life skills. Vocational training provides additional opportunities to develop practical skills.

## Supporting Our Students

Donor support helps the school provide learning opportunities and assistance to students. We believe a strong partnership between parents and the school community is essential, and encourage families to engage in school life and support learners’ progress.

## About This Website and School System

This project holds the school's **public website** and its **school management system** (the portal), where the school office, teachers, the bursar, parents and students log in.

### What it does

**On the public website**
- Information about the school, admissions (with fees and forms), programmes, facilities, donations and contacts.
- News and announcements, upcoming events and a photo gallery in albums.
- A contact form that reaches the school office directly.
- The school office updates all of this itself, without a developer.

**In the portal** (each person sees only what concerns them)
- **School office and administrators:**
  - accounts for staff, students and parents;
  - student records and classes, timetables and bell times;
  - announcements and email;
  - the website and photo gallery;
  - moving students up a grade at the end of the year.
- **Principal:** everything administrators do, plus announcements to parents, remarks on report cards and the principal's school email inside the portal.
- **Teachers:** marks (typed in or from a spreadsheet), daily attendance (parents of absent students are emailed), class reports with positions, report-card remarks and their timetable.
- **Bursar:**
  - fee structures and billing for a whole term;
  - payments with receipts, balances and statements;
  - invoices emailed to parents, and weekly fee reminders;
  - M-Pesa payments, being connected.
- **Parents:** for each daughter, released results and PDF report cards, attendance, timetable, fee statement and receipts, announcements and the school calendar (which can also be added to a phone or Google Calendar).
- **Students:** their own results, attendance, timetable, fees and announcements.
- **Everyone:**
  - a dashboard;
  - a profile with a passport photo;
  - a school calendar and a personal to-do list;
  - "forgot password" by email.

### Keeping information safe
- **Private records:** results, fees and photos are only shown to people who are logged in and allowed to see them.
- **Results:** they stay hidden until the school releases them.
- **Money:** payments are never deleted, only cancelled with a reason.
- **Audit log:** every change and login is recorded for the super administrator.
- **Maintenance mode:** while work is done on the system, the super administrator can close the portal for everyone else, who then see a "We'll be back soon" page; the public website stays open.

### Progress
- All ten features the school asked for are built and tested (December 2026), with many improvements since.
- The new website and the portal went live on 24 December 2026. The school's own data (staff, classes, fees, students) is being entered next.
- M-Pesa (the school's own paybill), SMS and card payments come next, as the accounts for them are opened.

### More information
- **[Project plan and progress report](docs/README.md):** what was built, when and why, the decisions made, what the school needs to provide, and what comes next. Written for the school's management.
- **[Developer guide](docs/DEVELOPER.md):** how to run, build and deploy the system, and the technical details of every feature.

The website and portal are built with React and TypeScript; the server part with Node.js, Express and MongoDB. Never add passwords, private credentials, student records or other confidential information to this public repository.
