/**
 * Fill the database with sample Heroes (so the network has something to show) — development only.
 *   npm run seed
 * Sample Heroes are marked as subscribed with simulator chat ids, so they receive alerts in /dev/telegram.
 */
import "dotenv/config";
import crypto from "node:crypto";
import { db, now } from "../src/lib/db";

const AREAS = ["Maafannu (Malé)", "Hulhumalé", "Vilimalé", "HDh. Vaikaradhoo", "HDh. Kulhudhuffushi", "S. Hithadhoo"];

const names = ["Aishath", "Ibrahim", "Mariyam", "Hassan", "Fathimath", "Ahmed", "Hawwa", "Ali", "Aminath", "Mohamed", "Shifa", "Ismail",
  "Nashwa", "Yoosuf", "Zeena", "Hussain", "Mausoom", "Riya", "Naail", "Lamha", "Shaheem", "Eeman", "Boat Ali", "Night owl", "Moosa", "Sana",
  "Thoha", "Ihusan", "Fazy", "Nisha"];

const count = (db().prepare("SELECT COUNT(*) AS n FROM heroes").get() as { n: number }).n;
if (count > 0) {
  console.log(`There are already ${count} heroes; nothing added.`);
  process.exit(0);
}
const ins = db().prepare(
  "INSERT INTO heroes (nickname, area, phone, start_token, chat_id, linked_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
);
const tx = db().transaction(() => {
  names.forEach((n, i) => {
    const r = ins.run(n, AREAS[i % AREAS.length], `+9607${String(100000 + i * 7919).slice(0, 6)}`, crypto.randomBytes(9).toString("base64url"), null, null, now());
    db().prepare("UPDATE heroes SET chat_id = ?, linked_at = ? WHERE id = ?").run(`dev-${r.lastInsertRowid}`, now(), r.lastInsertRowid);
  });
});
tx();
console.log(`Added ${names.length} sample heroes across ${AREAS.length} locations.`);
