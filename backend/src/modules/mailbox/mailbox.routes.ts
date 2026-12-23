// Principal's Email: the principal@ mailbox in the portal (folders, reading, replying, sending).
// Only for the person who logs in with that address and the super admin (mailboxAccess.ts).
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  listFolders,
  listMessages,
  moveToInbox,
  readAttachment,
  readMessage,
  sendFromMailbox,
  setFlags,
  trashMessage,
} from "./mailbox.js";
import { canUseMailbox, mailboxAddress, mailboxConfigured } from "./mailboxAccess.js";
import { ContactMessage } from "../contact/contactMessage.model.js";

const router = Router();

function requireMailbox(req: Request, _res: Response, next: NextFunction) {
  if (!mailboxConfigured) throw new ApiError(503, "The principal's mailbox isn't set up on the server yet.");
  if (!canUseMailbox(req.user)) throw new ApiError(403, "Only the principal and the super admin can open this mailbox.");
  next();
}

router.use(requireAuth, requireMailbox);

const folderSchema = z.string().trim().min(1).max(200);
const uidSchema = z.coerce.number().int().positive();
const inFolder = z.object({ folder: folderSchema });

router.get("/folders", async (_req, res) => {
  res.json({ address: mailboxAddress, folders: await listFolders() });
});

router.get("/messages", async (req, res) => {
  const query = z
    .object({ folder: folderSchema.default("INBOX"), page: z.coerce.number().int().min(1).default(1), q: z.string().trim().max(100).default("") })
    .parse(req.query);
  res.json(await listMessages(query.folder, query.page, query.q));
});

router.get("/messages/:uid", async (req, res) => {
  const { folder } = inFolder.parse(req.query);
  res.json({ message: await readMessage(folder, uidSchema.parse(req.params.uid)) });
});

router.get("/messages/:uid/attachments/:index", async (req, res) => {
  const { folder } = inFolder.parse(req.query);
  const file = await readAttachment(folder, uidSchema.parse(req.params.uid), z.coerce.number().int().min(0).parse(req.params.index));
  const safeName = file.filename.replace(/[^\w .()-]/g, "_");
  res.setHeader("Content-Type", file.contentType || "application/octet-stream");
  // Always a download, never shown by the browser: an attachment could be a web page with scripts.
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.content);
});

router.patch("/messages/:uid", async (req, res) => {
  const body = z.object({ folder: folderSchema, seen: z.boolean().optional(), flagged: z.boolean().optional() }).parse(req.body);
  await setFlags(body.folder, uidSchema.parse(req.params.uid), body);
  res.json({ message: "Saved." });
});

router.post("/messages/:uid/trash", async (req, res) => {
  const { folder } = inFolder.parse(req.body);
  const done = await trashMessage(folder, uidSchema.parse(req.params.uid));
  res.json({ message: done === "deleted" ? "Deleted for good." : "Moved to Trash." });
});

router.post("/messages/:uid/inbox", async (req, res) => {
  const { folder } = inFolder.parse(req.body);
  await moveToInbox(folder, uidSchema.parse(req.params.uid));
  res.json({ message: "Moved to the Inbox." });
});

// Comma or semicolon separated addresses, e.g. "jane@example.com, Tom <tom@example.com>".
const addressListSchema = z
  .string()
  .max(5000)
  .default("")
  .transform((value) =>
    value
      .split(/[,;]/)
      .map((part) => (/<([^>]+)>/.exec(part)?.[1] ?? part).trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.email("One of the addresses isn't a valid email address.")).max(50, "At most 50 addresses."));

const MAX_FILES_BYTES = 10 * 1024 * 1024;
const sendSchema = z.object({
  to: addressListSchema,
  cc: addressListSchema,
  subject: z.string().trim().min(1, "Add a subject.").max(300),
  text: z.string().max(100000),
  files: z
    .array(z.object({ filename: z.string().trim().min(1).max(200), contentType: z.string().max(200).default("application/octet-stream"), data: z.base64() }))
    .max(10)
    .default([]),
  replyTo: z.object({ folder: folderSchema, uid: uidSchema }).optional(),
  forward: z.object({ folder: folderSchema, uid: uidSchema }).optional(),
  // A reply to a Website Messages message: marked answered once sent.
  contactMessageId: z.string().regex(/^[0-9a-f]{24}$/).optional(),
});

router.post("/send", async (req, res) => {
  const body = sendSchema.parse(req.body);
  if (body.to.length === 0) throw new ApiError(400, "Add at least one address to send to.");
  const files = body.files.map((file) => ({ filename: file.filename, contentType: file.contentType, content: Buffer.from(file.data, "base64") }));
  if (files.reduce((sum, file) => sum + file.content.length, 0) > MAX_FILES_BYTES) {
    throw new ApiError(400, "Attachments can be at most 10 MB together.");
  }
  res.locals.auditLabel = body.subject;
  await sendFromMailbox({ ...body, files });
  if (body.contactMessageId) {
    await ContactMessage.updateOne({ _id: body.contactMessageId }, { repliedAt: new Date(), isRead: true });
  }
  res.json({ message: `Sent to ${[...body.to, ...body.cc].join(", ")}.` });
});

export default router;
