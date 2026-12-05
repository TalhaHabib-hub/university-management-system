// Creates the first Super Admin for a real deployment (the demo seeder is disabled in production).
// Usage: ADMIN_NAME="Jane Doe" ADMIN_EMAIL=jane@uni.edu ADMIN_PASSWORD='<strong password>' npm run create-admin
import mongoose from "mongoose";
import { env, assertSecrets } from "./config/env";
import { User } from "./models";
import { hash } from "./services/auth.service";

(async () => {
  assertSecrets();
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD)
    throw new Error("Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD");
  if (
    ADMIN_PASSWORD.length < 10 ||
    !/[A-Z]/.test(ADMIN_PASSWORD) ||
    !/[a-z]/.test(ADMIN_PASSWORD) ||
    !/\d/.test(ADMIN_PASSWORD)
  )
    throw new Error("Password must be 10+ chars with upper, lower and a digit");
  await mongoose.connect(env.mongoUri);
  const email = ADMIN_EMAIL.toLowerCase().trim();
  if (await User.exists({ email }))
    throw new Error("A user with that e-mail already exists");
  await User.create({
    name: ADMIN_NAME,
    email,
    role: "super_admin",
    passwordHash: await hash(ADMIN_PASSWORD),
    emailVerified: true,
  });
  console.log("Super Admin created:", email);
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
