export async function registerNode() {
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.NODE_ENV !== "production" || process.env.ACADEMY_SERVER !== "1") return;
  try {
    const { getStore } = await import("./lib/academy/store");
    await getStore();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
