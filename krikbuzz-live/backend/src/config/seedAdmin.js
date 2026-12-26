import bcrypt from "bcryptjs";
import User from "../models/User.js";

export async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn("Admin seed skipped: ADMIN_EMAIL / ADMIN_PASSWORD not configured");
    return;
  }
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "admin") {
      existing.role = "admin";
      await existing.save();
    }
    console.log("Admin account already exists");
    return;
  }
  await User.create({
    name: "Krikbuzz Admin", email,
    password: await bcrypt.hash(password, 12), role: "admin"
  });
  console.log("Admin account created");
}
