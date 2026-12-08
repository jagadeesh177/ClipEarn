/**
 * Creates (or resets the password of) a MANAGER / ADMIN account.
 *
 *   npm run staff:create -- you@example.com "Your Name" ADMIN
 *
 * The password is read from the STAFF_PASSWORD environment variable so it never
 * appears in shell history or arguments:
 *   PowerShell:  $env:STAFF_PASSWORD="…"; npm run staff:create -- you@example.com "Your Name" ADMIN
 */
import bcrypt from "bcryptjs";
import { db } from "../src/server/db";
import { generateReferralCode } from "../src/server/services/users";

async function main() {
  const [email, name, roleArg = "ADMIN"] = process.argv.slice(2);
  const password = process.env.STAFF_PASSWORD ?? "";
  const role = roleArg.toUpperCase();
  if (!email || !name || !["ADMIN", "MANAGER"].includes(role)) {
    console.error('Usage: npm run staff:create -- <email> "<name>" [ADMIN|MANAGER]  (password in STAFF_PASSWORD)');
    process.exit(1);
  }
  if (password.length < 12) {
    console.error("Set STAFF_PASSWORD to a password of at least 12 characters.");
    process.exit(1);
  }
  const loginEmail = email.toLowerCase().trim();
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await db.user.findUnique({ where: { loginEmail } });
  const user = existing
    ? await db.user.update({ where: { id: existing.id }, data: { passwordHash, role: role as "ADMIN" | "MANAGER", status: "ACTIVE" } })
    : await db.user.create({
        data: { username: name, loginEmail, passwordHash, role: role as "ADMIN" | "MANAGER", referralCode: await generateReferralCode(name) },
      });
  await db.auditLog.create({
    data: { actorId: null, action: existing ? "USER_ROLE_CHANGED" : "MANAGER_CREATED", targetType: "user", targetId: user.id, newValue: { role, via: "cli" } },
  });
  console.log(`${existing ? "Updated" : "Created"} ${role} ${loginEmail}. Log in at /manager/login.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
