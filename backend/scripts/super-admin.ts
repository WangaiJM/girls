// Makes an account the super admin, run on the server by someone with access to it.
// The super admin is the only one who can manage admin accounts, see the email log and the audit log,
// undo a promotion and restore website pages. It can't be given from the portal, so no one can grant it
// to themselves.
//
//   npm run superadmin -- you@example.com                    make this account the super admin
//   npm run superadmin -- you@example.com Jane Doe           create it first if it doesn't exist
//   npm run superadmin -- --remove you@example.com           take it away again (stays an admin)
//   npm run superadmin -- --list                             show who is super admin
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "../src/config/db.js";
import { AuditLog } from "../src/modules/audit/auditLog.model.js";
import { User } from "../src/modules/users/user.model.js";

const args = process.argv.slice(2);
const remove = args.includes("--remove");
const list = args.includes("--list");
const [emailArg, firstName, lastName] = args.filter((arg) => !arg.startsWith("--"));
const email = emailArg?.trim().toLowerCase();

if (!list && !email) {
  console.error("Usage: npm run superadmin -- <email> [first name] [last name]   (or --remove <email>, or --list)");
  process.exit(1);
}

await connectDatabase();

// Each change is written to the audit log as done by "server script".
async function logScript(label: string) {
  await AuditLog.create({ actorName: "Server script", action: "script", area: "users", label });
}

if (list) {
  const supers = await User.find({ isSuperAdmin: true });
  console.log(supers.length ? supers.map((u) => `${u.firstName} ${u.lastName} <${u.email}>`).join("\n") : "No super admin yet.");
} else {
  const user = await User.findOne({ email });

  if (remove) {
    if (!user || !user.isSuperAdmin) {
      console.log(`${email} is not a super admin. Nothing changed.`);
    } else {
      user.isSuperAdmin = false;
      await user.save();
      await logScript(`Super admin removed from ${user.firstName} ${user.lastName}`);
      console.log(`${user.firstName} ${user.lastName} is no longer the super admin (still an admin).`);
    }
  } else if (user) {
    user.role = "admin";
    user.set("position", undefined); // only staff have a position
    user.isSuperAdmin = true;
    user.isActive = true;
    await user.save();
    await logScript(`${user.firstName} ${user.lastName} made super admin`);
    console.log(`${user.firstName} ${user.lastName} <${email}> is now the super admin.`);
  } else {
    if (!firstName || !lastName) {
      console.error(`No account for ${email}. To create one, give a first and last name after the email.`);
      process.exitCode = 1;
    } else {
      const temporaryPassword = `Petal-${crypto.randomBytes(4).toString("hex")}`;
      await User.create({
        firstName,
        lastName,
        email,
        role: "admin",
        isSuperAdmin: true,
        passwordHash: await bcrypt.hash(temporaryPassword, 10),
        mustChangePassword: true,
      });
      await logScript(`Super admin account created for ${firstName} ${lastName}`);
      console.log(`\nSuper admin account created for ${firstName} ${lastName} <${email}>.`);
      console.log(`Temporary password: ${temporaryPassword}`);
      console.log("Log in with it, and you will be asked to choose a new password.\n");
    }
  }
}

await mongoose.disconnect();
