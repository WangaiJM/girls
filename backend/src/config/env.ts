// Reads settings from the .env file and stops the server early if any are missing.
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  FRONTEND_URL: z.string().default("http://localhost:5173"),

  // Email. Leave SMTP_HOST empty in development: emails are then printed in the
  // terminal and saved in the email log instead of being sent.
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().default(465),
  SMTP_SECURE: z.enum(["true", "false"]).default("true"),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  MAIL_FROM: z.string().default("Petal Girls School <noreply@petalgirlsschool.ac.ke>"),
  // Where contact form messages are sent
  SCHOOL_OFFICE_EMAIL: z.string().default("principal@petalgirlsschool.ac.ke"),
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
