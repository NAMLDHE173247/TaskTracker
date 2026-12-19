import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import mongoose from "mongoose";
import { seedDatabase } from "@/lib/db/seed";

async function main() {
  try {
    const summary = await seedDatabase();
    console.log("Seed completed successfully:", summary);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
