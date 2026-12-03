import "dotenv/config";
import { connectDB, getPool } from "./db.js";
await connectDB();
console.log("Schema is up to date.");
await getPool().end();
