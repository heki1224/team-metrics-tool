import cron from "node-cron";
import { syncAllRepos } from "../collectors/github";
import { collectJiraTickets } from "../collectors/jira";
import { collectCalendarEvents } from "../collectors/google-calendar";
import { prisma } from "../db/client";

let isInitialized = false;

export async function runSync(): Promise<{ success: boolean; message: string }> {
  const log = await prisma.syncLog.create({
    data: { source: "all", status: "running" },
  });

  try {
    console.log("[Sync] Starting data collection...");
    await syncAllRepos();
    await collectJiraTickets();
    try {
      await collectCalendarEvents();
    } catch (calErr) {
      console.error("[Sync] Google Calendar sync failed (non-fatal):", calErr);
    }

    await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: "success", endedAt: new Date() },
    });

    console.log("[Sync] Complete");
    return { success: true, message: "Sync completed successfully" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: "error", endedAt: new Date(), message },
    });
    console.error("[Sync] Failed:", message);
    return { success: false, message };
  }
}

export function initScheduler(): void {
  if (isInitialized) return;
  isInitialized = true;

  // Run every hour
  cron.schedule("0 * * * *", async () => {
    console.log("[Scheduler] Triggered hourly sync");
    await runSync();
  });

  console.log("[Scheduler] Initialized — syncing every hour");
}
