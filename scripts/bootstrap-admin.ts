/**
 * One-shot admin bootstrap. Usage:
 *   ALLOW_DEFAULT_ADMIN_SEED=true DEFAULT_ADMIN_PASSWORD='StrongPass!' npx tsx scripts/bootstrap-admin.ts
 */
import "dotenv/config";
import { storage } from "../server/storage";

async function main() {
  process.env.ALLOW_DEFAULT_ADMIN_SEED = "true";
  if (!process.env.DEFAULT_ADMIN_PASSWORD || process.env.DEFAULT_ADMIN_PASSWORD.length < 8) {
    console.error("Set DEFAULT_ADMIN_PASSWORD (≥8 chars)");
    process.exit(1);
  }
  await storage.seedAdmin();
  console.log("Done.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
