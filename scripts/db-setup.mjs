// Creates the tables. Usage: npm run db:setup
import { readFile } from "node:fs/promises";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL in .env.local first. See .env.example.");
  process.exit(1);
}
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL.replace("sslmode=require", "sslmode=verify-full"),
});
await client.connect();
await client.query(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
await client.end();
console.log("Database is ready.");
