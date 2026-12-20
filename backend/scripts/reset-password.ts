// Emergency password reset, run on the server by someone with access to it.
// Use when an admin has forgotten their password and no other admin can reset it.
//
//   npm run reset-password -- admin@petalgirlsschool.ac.ke
//
// Sets a random temporary password, prints it, and makes the user choose a new one at next login.
// It also re-activates the account in case it was deactivated.
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "../src/config/db.js";
import { User } from "../src/modules/users/user.model.js";

const login = process.argv[2]?.trim();

if (!login) {
  console.error("Usage: npm run reset-password -- <email or admission number>");
  process.exit(1);
}

await connectDatabase();

const user = await User.findOne({
  $or: [{ email: login.toLowerCase() }, { admissionNo: login.toUpperCase() }],
});

if (!user) {
  console.error(`No account found for "${login}".`);
} else {
  // e.g. "Petal-3f9a1c7e"
  const temporaryPassword = `Petal-${crypto.randomBytes(4).toString("hex")}`;

  user.passwordHash = await bcrypt.hash(temporaryPassword, 10);
  user.mustChangePassword = true;
  user.isActive = true;
  await user.save();

  console.log(`\nPassword reset for ${user.firstName} ${user.lastName} (${login}).`);
  console.log(`Temporary password: ${temporaryPassword}`);
  console.log("Log in with it, and you will be asked to choose a new password.\n");
}

await mongoose.disconnect();
