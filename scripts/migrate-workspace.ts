import "dotenv/config";
import mysql from "mysql2/promise";
import { readFile } from "node:fs/promises";
const connection = await mysql.createConnection(process.env.DATABASE_URL!);
try {
  const sql = await readFile(new URL("../migrations/add_workspace_operations.sql", import.meta.url), "utf8");
  for (const statement of sql.split(";").map(s => s.trim()).filter(Boolean)) await connection.query(statement);
  console.log("Workspace tables ready (existing data preserved).");
} finally { await connection.end(); }
