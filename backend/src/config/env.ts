// Reads settings from the .env file and stops the server early if any are missing.
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  FRONTEND_URL: z.string().default("http://localhost:5300"),

  // Email. Leave SMTP_HOST empty in development: emails are then printed in the
  // terminal and saved in the email log instead of being sent.
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().default(465),
  SMTP_SECURE: z.enum(["true", "false"]).default("true"),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  MAIL_FROM: z.string().default("Petal Girls Senior School <noreply@petalgirlsschool.ac.ke>"),
  // Where contact form messages are sent
  SCHOOL_OFFICE_EMAIL: z.string().default("principal@petalgirlsschool.ac.ke"),
  // Where "Reply" goes on school emails (the noreply mailbox isn't read by people). Empty = SCHOOL_OFFICE_EMAIL.
  MAIL_REPLY_TO: z.string().default(""),
  // The hosting's limit on emails sent per hour. Larger mailings wait in the queue and go out over several hours.
  MAIL_MAX_PER_HOUR: z.coerce.number().int().min(1).default(100),
  // Where the Email Log's "Send test email" goes. Empty = the address of the admin who presses it.
  MAIL_TEST_TO: z.string().default(""),

  // Bounce check: reads the sending mailbox over IMAP for "could not deliver" reports.
  // Leave IMAP_HOST empty to turn it off. User and password default to the SMTP ones.
  IMAP_HOST: z.string().default(""),
  IMAP_PORT: z.coerce.number().default(993),
  IMAP_USER: z.string().default(""),
  IMAP_PASS: z.string().default(""),

  // Principal's Email page: the principal@ mailbox, read and answered from the portal by the person
  // who logs in with that address and by the super admin. Off while the user or password is empty.
  // The server defaults to IMAP_HOST, then SMTP_HOST (IMAP on 993, sending on 465, both SSL).
  PRINCIPAL_MAIL_USER: z.string().default(""),
  PRINCIPAL_MAIL_PASS: z.string().default(""),
  PRINCIPAL_MAIL_HOST: z.string().default(""),
  PRINCIPAL_MAIL_NAME: z.string().default("Principal, Petal Girls Senior School"),

  // M-Pesa (Safaricom Daraja). MPESA_ENV is one of:
  //   off        M-Pesa payments are hidden (the default in production)
  //   simulate   no Safaricom calls: prompts "succeed" after a few seconds (the default in development)
  //   sandbox    Daraja's test system, with the keys from developer.safaricom.co.ke
  //   production the school's real paybill
  MPESA_ENV: z.enum(["off", "simulate", "sandbox", "production"]).optional(),
  // Until M-Pesa is working with the school's own paybill, only the super admin sees and uses it.
  // "true" opens it to parents, students and the bursar (prompts, the M-Pesa page).
  MPESA_OPEN_TO_ALL: z.enum(["true", "false"]).default("false"),
  MPESA_CONSUMER_KEY: z.string().default(""),
  MPESA_CONSUMER_SECRET: z.string().default(""),
  MPESA_PASSKEY: z.string().default(""), // the Lipa Na M-Pesa Online passkey, for STK prompts
  MPESA_SHORTCODE: z.string().default("174379"), // the paybill number (174379 is Daraja's sandbox paybill)
  // Public HTTPS address of this API, e.g. https://api.petalgirlsschool.ac.ke. Safaricom sends
  // payment results there.
  MPESA_CALLBACK_URL: z.string().default(""),
  // Long random string put in the callback addresses, so only Safaricom (who is given them) can post there.
  MPESA_CALLBACK_SECRET: z.string().default(""),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment settings in .env:");
  for (const issue of result.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = result.data;
export const isProduction = env.NODE_ENV === "production";

export const mpesaMode = env.MPESA_ENV ?? (isProduction ? "off" : "simulate");

// Stop early on M-Pesa settings that would lose or fake payments.
const mpesaProblems: string[] = [];
if (mpesaMode === "simulate" && isProduction) {
  mpesaProblems.push("MPESA_ENV=simulate is not allowed in production (it would record payments nobody made)");
}
if (mpesaMode === "sandbox" || mpesaMode === "production") {
  for (const key of ["MPESA_CONSUMER_KEY", "MPESA_CONSUMER_SECRET", "MPESA_PASSKEY", "MPESA_SHORTCODE"] as const) {
    if (!env[key]) mpesaProblems.push(`${key} is required when MPESA_ENV=${mpesaMode}`);
  }
  if (!env.MPESA_CALLBACK_URL.startsWith("https://")) {
    mpesaProblems.push("MPESA_CALLBACK_URL must be the API's https:// address");
  }
  if (env.MPESA_CALLBACK_SECRET.length < 24) {
    mpesaProblems.push("MPESA_CALLBACK_SECRET must be at least 24 characters (letters and numbers)");
  }
  if (!/^[A-Za-z0-9]*$/.test(env.MPESA_CALLBACK_SECRET)) {
    mpesaProblems.push("MPESA_CALLBACK_SECRET may contain only letters and numbers");
  }
}
if (mpesaProblems.length > 0) {
  console.error("Invalid M-Pesa settings in .env:");
  for (const problem of mpesaProblems) console.error(`  ${problem}`);
  process.exit(1);
}
