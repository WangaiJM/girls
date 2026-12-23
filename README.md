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

## About This Website

This repository holds two things:

- **The public school website:** information about the school, admissions, programmes, facilities, donations, contacts, upcoming events and a photo gallery in albums. Admins edit the pages and manage the gallery from the portal, without changing code.
- **The school portal** at `/portal`, where admins, staff, students and parents log in. Each role sees what is relevant to it:
  - users and roles (with a super admin above the other admins, and an audit log of every change and login), a profile with a passport photo for everyone, and "forgot password" and new-account links by email
  - announcements (with formatting, pictures and PDFs), email, and the principal@ mailbox (with replies to website messages)
  - classes and student records
  - results (marks typed in or uploaded from a spreadsheet), report cards (with class teacher and principal remarks, downloadable as PDFs one at a time or a whole class at once, and an email telling parents when they are ready) and a class marks report
  - year-end promotion
  - timetable and attendance
  - school calendar and to-do list
  - fees, with M-Pesa payments and invoices and receipts emailed to parents
  - website page editing and the photo gallery

The website and portal are built with React, TypeScript, Vite and SCSS. The API is built with Node.js, Express and MongoDB.

> **Project plan:** the background, decisions, and what each phase includes are in [docs/README.md](docs/README.md).

### Project structure

```
frontend/   React + TypeScript + Vite: the public website and the portal (/login, /portal)
backend/    Express + TypeScript + MongoDB: the API used by the portal and the website
docs/       project plan
```

### Run locally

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

### Run the backend (school portal API)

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

### Contact form

The Contact page checks entries in the browser and sends them to the school's backend (`/api/contact`). Each message is saved, emailed to the school office, and the sender gets an automatic reply. Admins read and answer messages in the portal under **Website Messages**. Never add passwords, private credentials, student records or other confidential information to this public repository.

### Deploy to Host Africa shared hosting

Run `npm run build` inside `frontend/`, then upload the contents of the generated `frontend/dist` directory to the hosting account’s website document root, **including the hidden `.htaccess` file**.

The build also writes each public page as its own HTML file with its text, search title and description already in it (`about.html`, `admission.html`, …), so search engines, AI assistants and link previews see the real page even without running JavaScript. It also writes `sitemap.xml` and `llms.txt`; `robots.txt` lets AI search assistants read the public pages but blocks AI training crawlers and the portal. `.htaccess` sends `/about` to `about.html` and every other address to the app. The page text is the original text unless `PRERENDER_API_URL` is set to the live API's address (e.g. `PRERENDER_API_URL=https://<api address>/api npm run build`): then the edits saved in the portal are written in. Each page's search title and description are edited in the portal under **Website Pages → a page → Search engines**.

The website now needs the backend for several features: the contact form, login and the portal, announcements, upcoming events, the photo gallery, edited page content and uploaded pictures. Host the backend before uploading a new website build; otherwise, the contact form shows "The school server is not responding". Pages fall back to their original text when the backend can't be reached.

M-Pesa payments need the backend on HTTPS, because Safaricom sends payment results to it.

> **Image assets:** Large school photos under `frontend/src/assets/images/` are excluded by `.gitignore` to keep Git pushes small. Keep the local assets available when building, or arrange separate image hosting before building from a fresh clone. The pages use the website-sized copies in `assets/images/site/` (1600 px, plus a 960 px copy that phones download). After adding a photo, run `npm run images:shrink` in `backend/` and import it from `site/`: the script makes both copies and keeps the full-size photo in `originals/`.
