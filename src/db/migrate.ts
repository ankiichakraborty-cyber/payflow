import { readFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "../config";
import { createPool } from "./pool";

async function main() {
  const pool = await createPool(config);
  const schema = readFileSync(join(__dirname, "schema.sql"), "utf8");
  await pool.request().batch(schema);
  console.log("Schema applied");
  await pool.close();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
