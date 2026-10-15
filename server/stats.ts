import { storage } from "./storage";
import { emitStatsUpdate } from "./websocket";

/** Pushes fresh message stats to connected dashboards; failures are logged, never thrown. */
export async function emitStats() {
  try {
    emitStatsUpdate(await storage.getMessageStats());
  } catch (e) {
    console.error("[Stats] Failed to emit stats update:", (e as Error).message);
  }
}
