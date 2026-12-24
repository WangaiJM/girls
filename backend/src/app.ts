// Builds the Express app: security, parsing, logging, then the routes.
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env, isProduction } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { auditTrail } from "./modules/audit/audit.js";
import auditRoutes from "./modules/audit/audit.routes.js";
import attendanceRoutes from "./modules/attendance/attendance.routes.js";
import announcementRoutes from "./modules/announcements/announcements.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import classRoutes from "./modules/classes/classes.routes.js";
import contactRoutes from "./modules/contact/contact.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";
import feeRoutes from "./modules/fees/fees.routes.js";
import mpesaRoutes from "./modules/mpesa/mpesa.routes.js";
import payhookRoutes from "./modules/mpesa/payhooks.routes.js";
import eventRoutes from "./modules/events/events.routes.js";
import { maintenanceGate } from "./modules/maintenance/maintenance.js";
import maintenanceRoutes from "./modules/maintenance/maintenance.routes.js";
import emailRoutes from "./modules/email/email.routes.js";
import mailboxRoutes from "./modules/mailbox/mailbox.routes.js";
import promotionRoutes from "./modules/promotion/promotion.routes.js";
import mediaRoutes from "./modules/site/media.routes.js";
import galleryRoutes from "./modules/gallery/gallery.routes.js";
import profileRoutes from "./modules/profile/profile.routes.js";
import resultRoutes from "./modules/results/results.routes.js";
import siteRoutes from "./modules/site/site.routes.js";
import studentRoutes from "./modules/students/students.routes.js";
import subjectRoutes from "./modules/subjects/subjects.routes.js";
import timetableRoutes from "./modules/timetable/timetable.routes.js";
import todoRoutes from "./modules/todos/todos.routes.js";
import userRoutes from "./modules/users/users.routes.js";

const app = express();

// Needed behind a hosting proxy so rate limiting sees the real visitor address.
if (isProduction) app.set("trust proxy", 1);

app.use(helmet());
// exposedHeaders: lets the site read a download's file name when the API is on another address.
app.use(cors({ origin: env.FRONTEND_URL, credentials: true, exposedHeaders: ["Content-Disposition"] }));
// Emails from the Principal's Email page carry attachments (up to 10 MB, a third more as base64).
app.use("/api/mailbox/send", express.json({ limit: "15mb" }));
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
// Calendar feed links carry a secret: keep it out of the request log.
morgan.token("url", (req: express.Request) => (req.originalUrl ?? req.url ?? "").replace(/(\/api\/events\/feed\/)[a-f0-9]+/, "$1…"));
app.use(morgan(isProduction ? "combined" : "dev"));

// Records every change made by a logged-in user, once the response is sent (see audit.ts).
app.use(auditTrail);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// Maintenance mode: closes the portal (not the public website) for all but the super admin.
app.use(maintenanceGate);
app.use("/api/maintenance", maintenanceRoutes);

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/email-log", emailRoutes);
app.use("/api/mailbox", mailboxRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/results", resultRoutes);
app.use("/api/promotion", promotionRoutes);
app.use("/api/timetable", timetableRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/todos", todoRoutes);
app.use("/api/fees", feeRoutes);
app.use("/api/mpesa", mpesaRoutes);
app.use("/api/payhooks", payhookRoutes); // Safaricom posts payment results here (no login)
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/site", siteRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/gallery", galleryRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/audit", auditRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
