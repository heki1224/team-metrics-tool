export async function register() {
  // Only initialize the scheduler on the server side, not in Edge runtime
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initScheduler } = await import("./src/scheduler/sync");
    initScheduler();
  }
}
