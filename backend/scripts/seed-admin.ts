// Creates the first admin account from ADMIN_* settings in .env.
// Run once: npm run seed:admin
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "../src/config/db.js";
import { User } from "../src/modules/users/user.model.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!email || !password || password.length < 8) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 8 characters) in .env first.");
  process.exit(1);
}

await connectDatabase();

const existing = await User.findOne({ email });
if (existing) {
  console.log(`An account for ${email} already exists. Nothing changed.`);
} else {
  await User.create({
    firstName: process.env.ADMIN_FIRST_NAME || "School",
    lastName: process.env.ADMIN_LAST_NAME || "Admin",
    email,
    role: "admin",
    passwordHash: await bcrypt.hash(password, 10),
    mustChangePassword: true,
  });
  console.log(`Admin account created for ${email}. You will be asked to change the password at first login.`);
}

await mongoose.disconnect();
