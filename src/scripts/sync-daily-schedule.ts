import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import { RecurrenceRule, Task, TaskOccurrence } from "@/lib/db/models";
import { seedDatabase } from "@/lib/db/seed";

async function main() {
  try {
    await connectDB();
    // Remove old 3 generic placeholder daily tasks so the user's exact 15-block schedule takes their place
    const oldTitles = [
      "Học 10 từ vựng tiếng Anh",
      "Ôn C# trong 30 phút",
      "Đọc sách 20 phút",
    ];
    const oldTasks = await Task.find({
      taskType: "daily",
      title: { $in: oldTitles },
    })
      .select("_id")
      .lean();
    if (oldTasks.length > 0) {
      const ids = oldTasks.map((t) => t._id);
      await Promise.all([
        TaskOccurrence.deleteMany({ taskId: { $in: ids } }),
        RecurrenceRule.deleteMany({ taskId: { $in: ids } }),
        Task.deleteMany({ _id: { $in: ids } }),
      ]);
    }

    const summary = await seedDatabase();
    console.log("Daily schedule synced successfully:", summary);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to sync daily schedule:", err);
  process.exit(1);
});
