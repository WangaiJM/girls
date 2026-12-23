// Website contact form (public), and the admin inbox for those messages.
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { sendEmail } from "../../services/mailer.js";
import { ApiError } from "../../utils/ApiError.js";
import { ContactMessage } from "./contactMessage.model.js";

const router = Router();

// At most 5 messages per hour from one address, to stop spam floods.
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { error: "You have sent several messages already. Please try again later or call the school." },
});

// Same rules as the form on the Contact page (frontend/src/pages/Contacts/Contacts.tsx).
const contactSchema = z.object({
  firstname: z.string().trim().min(2, "First name must be at least 2 characters.").max(80),
  lastname: z.string().trim().min(2, "Last name must be at least 2 characters.").max(80),
  phone: z.string().trim().regex(/^\+?[\d\s().-]{7,20}$/, "Enter a valid phone number."),
  email: z.email("Enter a valid email address.").max(254),
  subject: z.string().trim().min(3, "Subject must be at least 3 characters.").max(120),
  message: z.string().trim().min(10, "Message must be at least 10 characters.").max(5000),
  // Hidden "honeypot" field. People never see it; spam bots fill it in.
  _gotcha: z.string().optional(),
});

// POST /api/contact (public)
router.post("/", contactLimiter, async (req, res) => {
  const data = contactSchema.parse(req.body);

  // The hidden spam-trap field was filled in: most likely a bot, but browser autofill
  // can do this too. Keep the message (marked as possible spam) but send no emails.
  const isSpam = Boolean(data._gotcha);

  const saved = await ContactMessage.create({
    firstName: data.firstname,
    lastName: data.lastname,
    phone: data.phone,
    email: data.email,
    subject: data.subject,
    message: data.message,
    isSpam,
  });

  if (isSpam) {
    console.warn(`Contact form: spam trap filled, message from ${saved.email} saved as possible spam.`);
    res.status(201).json({ message: "Thank you. Your message has been sent." });
    return;
  }

  const fullName = `${saved.firstName} ${saved.lastName}`;

  // 1. Tell the school office. "Reply" in their mail app goes straight to the sender.
  // 2. Send the visitor an automatic confirmation.
  await Promise.all([
    sendEmail({
      to: env.SCHOOL_OFFICE_EMAIL,
      replyTo: saved.email,
      category: "contact-office",
      subject: `Website enquiry: ${saved.subject}`,
      content: {
        paragraphs: [
          "New message from the website contact form.",
          [
            ["Name", fullName],
            ["Phone", saved.phone],
            ["Email", saved.email],
            ["Subject", saved.subject],
          ],
          saved.message,
          `Reply to this email to answer ${saved.firstName} directly. The message is also in the portal under Website Messages.`,
        ],
        button: { label: "Open Website Messages", path: "/portal/messages" },
      },
    }),
    sendEmail({
      to: saved.email,
      category: "contact-autoreply",
      subject: "We received your message – Petal Girls Senior School",
      content: {
        greeting: `Dear ${saved.firstName},`,
        paragraphs: [
          `Thank you for contacting Petal Girls Senior School. We have received your message "${saved.subject}" ` +
            "and will get back to you as soon as possible.",
          "If your enquiry is urgent, please call the school office on +254 768 455 739.",
        ],
      },
    }),
  ]);

  res.status(201).json({ message: "Thank you. Your message has been sent." });
});

// ---------- Admin inbox ----------

// GET /api/contact?unread=true
router.get("/", requireAuth, requireRole("admin"), async (req, res) => {
  const filter = req.query.unread === "true" ? { isRead: false } : {};
  const messages = await ContactMessage.find(filter).sort({ createdAt: -1 }).limit(200);
  const unreadCount = await ContactMessage.countDocuments({ isRead: false, isSpam: { $ne: true } });
  res.json({ messages, unreadCount });
});

// PATCH /api/contact/:id  { isRead: true | false }
router.patch("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  const { isRead } = z.object({ isRead: z.boolean() }).parse(req.body);
  const message = await ContactMessage.findByIdAndUpdate(req.params.id, { isRead }, { returnDocument: "after" }).catch(() => null);
  if (!message) throw new ApiError(404, "Message not found.");
  res.json({ message });
});

router.delete("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  const message = await ContactMessage.findByIdAndDelete(req.params.id).catch(() => null);
  if (!message) throw new ApiError(404, "Message not found.");
  res.json({ message: "Message deleted." });
});

export default router;
