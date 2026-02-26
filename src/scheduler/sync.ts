import cron from "node-cron";
import { syncAllRepos } from "../collectors/github";
import { collectJiraTickets } from "../collectors/jira";
import { collectCalendarEvents } from "../collectors/google-calendar";
import { prisma } from "../db/client";

// Next.js のホットリロードでモジュールが再初期化されてもフラグが消えないよう global に保持
const g = global as unknown as { __schedulerInitialized?: boolean };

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
  // global フラグで多重登録を防ぐ（ホットリロード後もリセットされない）
  if (g.__schedulerInitialized) return;
  g.__schedulerInitialized = true;

  // 毎時0分に自動同期
  cron.schedule("0 * * * *", async () => {
    console.log("[Scheduler] Triggered hourly sync");
    await runSync();
  });

  console.log("[Scheduler] Initialized — syncing every hour");
}
