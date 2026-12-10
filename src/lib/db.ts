import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

import { MALE } from "./areas";
import { AREA_DATA, type AreaOption } from "./areas-data";

/** Every selectable location: Malé City areas, all inhabited islands, all registered resorts (see areas-data.ts). */
export const AREAS = AREA_DATA.map((a) => a.name);

export type RequestRow = {
  id: number;
  code: string;
  text: string;
  category: string;
  category_by: "ai" | "keywords" | "person";
  area: string;
  phone: string;
  status: "open" | "accepted" | "done" | "cancelled";
  hero_id: number | null;
  created_at: number;
  accepted_at: number | null;
  done_at: number | null;
  chat_token: string | null;
  admin_chat_at: number | null;
  chat_sms_at: number | null;
  relay_started_at: number | null;
  relay_next_at: number | null;
  removed_at: number | null;
  outcome: string | null;
  outcome_note: string | null;
  /** "now" | "hours" | "today", or null when the person didn't say */
  urgency: string | null;
  /** who is with them, comma-separated (children,elderly,disabled,unwell); Telegram only */
  needs: string;
  /** house or landmark; sent only to the Hero who accepts */
  place: string;
  /** escalation steps already done (see lib/escalation.ts) */
  reminded_at: number | null;
  nudged_at: number | null;
  escalated_at: number | null;
  /** 0 normal · 1 posted during a red alert, in-person Heroes not alerted yet · 2 released after the storm eased */
  storm: number;
  /** set when a council marked this as a duplicate of another request (code) */
  merged_into: string | null;
};

export type HeroRow = {
  id: number;
  nickname: string;
  area: string;
  phone: string;
  start_token: string;
  chat_id: string | null;
  linked_at: number | null;
  created_at: number;
  paused_at: number | null;
  removed_at: number | null;
  /** set when the Hero took themselves out with /stop (removed_at is set too); they may join again */
  left_at: number | null;
  /** 1 = will go out and help on their island */
  in_person: number;
  /** 1 = helps by phone, from anywhere (still alerted during a red alert) */
  by_phone: number;
  /** self-declared: counsellor | doctor | nurse | psychologist | "" */
  role: string;
  /** languages they can help in by phone, comma-separated: dv,en */
  langs: string;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS areas (
  name TEXT PRIMARY KEY,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS heroes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT NOT NULL,
  area TEXT NOT NULL REFERENCES areas(name),
  phone TEXT NOT NULL,
  start_token TEXT NOT NULL UNIQUE,
  chat_id TEXT UNIQUE,
  linked_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  category_by TEXT NOT NULL DEFAULT 'keywords',
  area TEXT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  hero_id INTEGER REFERENCES heroes(id),
  created_at INTEGER NOT NULL,
  accepted_at INTEGER,
  done_at INTEGER
);
CREATE INDEX IF NOT EXISTS requests_status ON requests(status, created_at);
CREATE TABLE IF NOT EXISTS otps (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  purpose TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS otps_phone ON otps(phone, created_at);
CREATE INDEX IF NOT EXISTS otps_created ON otps(created_at);
-- wrong codes, per client address, to stop code guessing across many codes
CREATE TABLE IF NOT EXISTS otp_fails (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS otp_fails_ip ON otp_fails(ip, at);
-- one row per Telegram alert we sent, so we can edit it later (taken / done)
CREATE TABLE IF NOT EXISTS notifications (
  request_id INTEGER NOT NULL REFERENCES requests(id),
  hero_id INTEGER NOT NULL REFERENCES heroes(id),
  chat_id TEXT NOT NULL,
  message_id INTEGER NOT NULL,
  PRIMARY KEY (request_id, hero_id)
);
CREATE TABLE IF NOT EXISTS declines (
  request_id INTEGER NOT NULL,
  hero_id INTEGER NOT NULL,
  PRIMARY KEY (request_id, hero_id)
);
-- the Telegram simulator's chat log (used only when TELEGRAM_BOT_TOKEN is empty)
CREATE TABLE IF NOT EXISTS dev_messages (
  message_id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL,
  text TEXT NOT NULL,
  buttons TEXT,
  created_at INTEGER NOT NULL,
  edited_at INTEGER
);
-- signed-in devices: one row per browser that verified a phone with an OTP (only a hash of the cookie is stored)
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_phone ON sessions(phone);
CREATE INDEX IF NOT EXISTS requests_phone ON requests(phone, created_at);
-- live chat between a requester (web) and the Hero helping them (Telegram)
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES requests(id),
  sender TEXT NOT NULL,          -- requester | hero | admin | system
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_request ON messages(request_id, id);
-- the team's chat with a Hero: admins on the website, the Hero in Telegram
CREATE TABLE IF NOT EXISTS hero_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hero_id INTEGER NOT NULL REFERENCES heroes(id),
  sender TEXT NOT NULL,          -- admin | hero
  body TEXT NOT NULL,
  tg_message_id INTEGER,         -- what the team sent, so we know when the Hero replies to it
  admin_phone TEXT,              -- which admin wrote it
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hero_messages_hero ON hero_messages(hero_id, id);
-- admins' Telegram accounts: sign-in without SMS, and alerts (see admin-telegram.ts)
CREATE TABLE IF NOT EXISTS admin_telegram (
  admin_id TEXT PRIMARY KEY,     -- their phone, or "tg:…" for those abroad
  chat_id TEXT NOT NULL UNIQUE,
  tg_name TEXT NOT NULL DEFAULT '',
  alerts INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_tokens (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,            -- connect | login
  admin_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX IF NOT EXISTS admin_tokens_admin ON admin_tokens(admin_id, kind);
-- group chat with Heroes (see groups.ts). audience: '' = everyone, otherwise an island
CREATE TABLE IF NOT EXISTS group_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  audience TEXT NOT NULL,
  sender TEXT NOT NULL,          -- admin | hero
  hero_id INTEGER REFERENCES heroes(id),
  admin_phone TEXT,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS group_posts_audience ON group_posts(audience, id);
CREATE TABLE IF NOT EXISTS group_sends (
  post_id INTEGER NOT NULL REFERENCES group_posts(id),
  hero_id INTEGER NOT NULL REFERENCES heroes(id),
  status TEXT NOT NULL,          -- wait | sent | failed
  tg_message_id INTEGER,
  PRIMARY KEY (post_id, hero_id)
);
CREATE INDEX IF NOT EXISTS group_sends_status ON group_sends(status);
CREATE INDEX IF NOT EXISTS group_sends_reply ON group_sends(hero_id, tg_message_id);
CREATE TABLE IF NOT EXISTS group_settings (
  audience TEXT PRIMARY KEY,
  share INTEGER NOT NULL DEFAULT 1,   -- do Heroes get each other's replies?
  read_id INTEGER NOT NULL DEFAULT 0  -- last post an admin has read
);
-- one SMS to everyone seeking help (see sms-all.ts)
CREATE TABLE IF NOT EXISTS sms_blasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  audience TEXT NOT NULL,        -- now | ever
  area TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  owner_phone TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sms_blast_sends (
  blast_id INTEGER NOT NULL REFERENCES sms_blasts(id),
  phone TEXT NOT NULL,
  status TEXT NOT NULL,          -- wait | sending | sent | failed | unsure
  PRIMARY KEY (blast_id, phone)
);
CREATE INDEX IF NOT EXISTS sms_blast_sends_status ON sms_blast_sends(status);
-- weather alert shown across the site (set in the admin area, or with npm run alert); only the newest uncleared row is shown
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  level TEXT NOT NULL,
  message TEXT NOT NULL,
  shelters TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  cleared_at INTEGER
);
-- island councils: sign up on /council, approved by a super admin
CREATE TABLE IF NOT EXISTS councils (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
-- the places a council covers (one council can cover several)
CREATE TABLE IF NOT EXISTS council_areas (
  council_id INTEGER NOT NULL REFERENCES councils(id),
  area TEXT NOT NULL,
  PRIMARY KEY (council_id, area)
);
-- coordinators: sign in with their phone; Telegram linked with /start council_<token> for escalations
CREATE TABLE IF NOT EXISTS council_members (
  council_id INTEGER NOT NULL REFERENCES councils(id),
  phone TEXT NOT NULL,
  name TEXT NOT NULL,
  start_token TEXT NOT NULL UNIQUE,
  chat_id TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (council_id, phone)
);
-- public contact numbers: focal points and taskforce, shown to people asking for help on the council's places
CREATE TABLE IF NOT EXISTS council_contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  council_id INTEGER NOT NULL REFERENCES councils(id),
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  phone TEXT NOT NULL
);
-- admins added from the admin area; the super admins in ADMIN_PHONES are not stored here
CREATE TABLE IF NOT EXISTS admins (
  phone TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sms_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`;

const g = globalThis as unknown as { __eheeDb?: Database.Database };

/** Bring databases made by earlier versions up to date (safe to run more than once). */
function migrate(conn: Database.Database) {
  conn.exec(SCHEMA); // every statement is IF NOT EXISTS, so this adds new tables and indexes only
  const otpCols = (conn.prepare("PRAGMA table_info(otps)").all() as { name: string }[]).map((c) => c.name);
  if (!otpCols.includes("provider")) conn.exec("ALTER TABLE otps ADD COLUMN provider TEXT NOT NULL DEFAULT 'local'");
  if (!otpCols.includes("provider_ref")) conn.exec("ALTER TABLE otps ADD COLUMN provider_ref TEXT");
  if (!otpCols.includes("ip")) conn.exec("ALTER TABLE otps ADD COLUMN ip TEXT NOT NULL DEFAULT ''");
  if (!otpCols.includes("net")) conn.exec("ALTER TABLE otps ADD COLUMN net TEXT NOT NULL DEFAULT ''");
  conn.exec("CREATE INDEX IF NOT EXISTS otps_ip ON otps(ip, created_at); CREATE INDEX IF NOT EXISTS otps_net ON otps(net, created_at);");
  const reqCols = (conn.prepare("PRAGMA table_info(requests)").all() as { name: string }[]).map((c) => c.name);
  if (!reqCols.includes("chat_token")) conn.exec("ALTER TABLE requests ADD COLUMN chat_token TEXT");
  if (!reqCols.includes("archived_at")) conn.exec("ALTER TABLE requests ADD COLUMN archived_at INTEGER"); // hidden from the admin board
  if (!reqCols.includes("admin_chat_at")) conn.exec("ALTER TABLE requests ADD COLUMN admin_chat_at INTEGER"); // an admin started a chat
  if (!reqCols.includes("chat_sms_at")) conn.exec("ALTER TABLE requests ADD COLUMN chat_sms_at INTEGER"); // when an admin last texted the chat link
  const adminCols = (conn.prepare("PRAGMA table_info(admins)").all() as { name: string }[]).map((c) => c.name);
  if (!adminCols.includes("role")) conn.exec("ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'admin'"); // admin | super
  const heroCols = (conn.prepare("PRAGMA table_info(heroes)").all() as { name: string }[]).map((c) => c.name);
  if (!heroCols.includes("team_read_id")) conn.exec("ALTER TABLE heroes ADD COLUMN team_read_id INTEGER NOT NULL DEFAULT 0"); // last message an admin has read
  if (!heroCols.includes("paused_at")) conn.exec("ALTER TABLE heroes ADD COLUMN paused_at INTEGER"); // gets no alerts for now
  if (!heroCols.includes("removed_at")) conn.exec("ALTER TABLE heroes ADD COLUMN removed_at INTEGER"); // taken out by an admin, can't rejoin
  if (!heroCols.includes("left_at")) conn.exec("ALTER TABLE heroes ADD COLUMN left_at INTEGER"); // took themselves out with /stop, may rejoin
  if (!heroCols.includes("removed_chat_id")) conn.exec("ALTER TABLE heroes ADD COLUMN removed_chat_id TEXT"); // their Telegram, to put them back
  // the Terms of Use version a Hero agreed to when joining, and when (see lib/terms.ts)
  if (!heroCols.includes("terms_version")) conn.exec("ALTER TABLE heroes ADD COLUMN terms_version TEXT");
  if (!heroCols.includes("terms_accepted_at")) conn.exec("ALTER TABLE heroes ADD COLUMN terms_accepted_at INTEGER");
  if (!heroCols.includes("group_muted")) conn.exec("ALTER TABLE heroes ADD COLUMN group_muted INTEGER NOT NULL DEFAULT 0");
  if (!reqCols.includes("urgency")) conn.exec("ALTER TABLE requests ADD COLUMN urgency TEXT");
  if (!reqCols.includes("needs")) conn.exec("ALTER TABLE requests ADD COLUMN needs TEXT NOT NULL DEFAULT ''");
  if (!reqCols.includes("place")) conn.exec("ALTER TABLE requests ADD COLUMN place TEXT NOT NULL DEFAULT ''");
  if (!reqCols.includes("escalated_at")) {
    for (const col of ["reminded_at", "nudged_at", "escalated_at"]) if (!reqCols.includes(col)) conn.exec(`ALTER TABLE requests ADD COLUMN ${col} INTEGER`);
    // requests from before escalation existed count as done, so turning it on doesn't text everyone at once
    conn.exec("UPDATE requests SET reminded_at = created_at, nudged_at = created_at, escalated_at = created_at");
  }
  if (!reqCols.includes("storm")) conn.exec("ALTER TABLE requests ADD COLUMN storm INTEGER NOT NULL DEFAULT 0");
  // a duplicate merged by a council points at the request it was merged into (its status becomes cancelled)
  if (!reqCols.includes("merged_into")) conn.exec("ALTER TABLE requests ADD COLUMN merged_into TEXT");
  if (!heroCols.includes("in_person")) conn.exec("ALTER TABLE heroes ADD COLUMN in_person INTEGER NOT NULL DEFAULT 1");
  if (!heroCols.includes("by_phone")) conn.exec("ALTER TABLE heroes ADD COLUMN by_phone INTEGER NOT NULL DEFAULT 0");
  if (!heroCols.includes("role")) conn.exec("ALTER TABLE heroes ADD COLUMN role TEXT NOT NULL DEFAULT ''");
  if (!heroCols.includes("langs")) conn.exec("ALTER TABLE heroes ADD COLUMN langs TEXT NOT NULL DEFAULT ''");
  // how it was resolved, for the public (see outcomes.ts)
  if (!reqCols.includes("outcome")) conn.exec("ALTER TABLE requests ADD COLUMN outcome TEXT");
  if (!reqCols.includes("outcome_note")) conn.exec("ALTER TABLE requests ADD COLUMN outcome_note TEXT");
  if (!reqCols.includes("removed_at")) conn.exec("ALTER TABLE requests ADD COLUMN removed_at INTEGER"); // taken off the public site by an admin
  // asking Heroes one by one (see dispatch.ts)
  if (!reqCols.includes("relay_started_at")) conn.exec("ALTER TABLE requests ADD COLUMN relay_started_at INTEGER");
  if (!reqCols.includes("relay_next_at")) conn.exec("ALTER TABLE requests ADD COLUMN relay_next_at INTEGER");
  const noteCols = (conn.prepare("PRAGMA table_info(notifications)").all() as { name: string }[]).map((c) => c.name);
  if (!noteCols.includes("token")) conn.exec("ALTER TABLE notifications ADD COLUMN token TEXT"); // the Hero's "See details" link
  if (!noteCols.includes("seen_at")) conn.exec("ALTER TABLE notifications ADD COLUMN seen_at INTEGER"); // first opened it
  if (!noteCols.includes("active_at")) conn.exec("ALTER TABLE notifications ADD COLUMN active_at INTEGER"); // last had it open
  if (!noteCols.includes("sent_at"))
    conn.exec("ALTER TABLE notifications ADD COLUMN sent_at INTEGER; UPDATE notifications SET sent_at = (SELECT created_at FROM requests WHERE id = request_id);");
  conn.exec("CREATE UNIQUE INDEX IF NOT EXISTS notifications_token ON notifications(token)");
  conn.exec("CREATE UNIQUE INDEX IF NOT EXISTS requests_chat_token ON requests(chat_token)");
  const areaCols = (conn.prepare("PRAGMA table_info(areas)").all() as { name: string }[]).map((c) => c.name);
  if (!areaCols.includes("kind")) conn.exec("ALTER TABLE areas ADD COLUMN kind TEXT NOT NULL DEFAULT 'island'");
  if (!areaCols.includes("atoll")) conn.exec("ALTER TABLE areas ADD COLUMN atoll TEXT NOT NULL DEFAULT ''");
  if (!areaCols.includes("keywords")) conn.exec("ALTER TABLE areas ADD COLUMN keywords TEXT NOT NULL DEFAULT ''");
  syncAreas(conn);
}

/** Names used by the first version, mapped to the official list. */
const RENAMED: Record<string, string> = {
  Villimalé: "Vilimalé",
  Vaikaradhoo: "HDh. Vaikaradhoo",
  Kulhudhuffushi: "HDh. Kulhudhuffushi",
  "Addu City": "S. Hithadhoo",
};

/** Make the areas table match areas-data.ts: add/refresh every entry, move old names over, drop unused leftovers. */
function syncAreas(conn: Database.Database) {
  const upsert = conn.prepare(
    `INSERT INTO areas (name, sort, kind, atoll, keywords) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET sort = excluded.sort, kind = excluded.kind, atoll = excluded.atoll, keywords = excluded.keywords`,
  );
  conn.transaction(() => {
    AREA_DATA.forEach((a, i) => upsert.run(a.name, i, a.kind, a.atoll, a.keywords));
    for (const [from, to] of Object.entries(RENAMED)) {
      conn.prepare("UPDATE heroes SET area = ? WHERE area = ?").run(to, from);
      conn.prepare("UPDATE requests SET area = ? WHERE area = ?").run(to, from);
    }
    const keep = new Set(AREA_DATA.map((a) => a.name));
    const used = conn.prepare("SELECT 1 FROM heroes WHERE area = ? UNION SELECT 1 FROM requests WHERE area = ?");
    for (const { name } of conn.prepare("SELECT name FROM areas").all() as { name: string }[]) {
      if (!keep.has(name) && !used.get(name, name)) conn.prepare("DELETE FROM areas WHERE name = ?").run(name);
    }
  })();
}
let migrated = false;

export function db(): Database.Database {
  if (g.__eheeDb) {
    // a dev-server reload keeps the old connection: make sure it has the latest columns
    if (!migrated) { migrate(g.__eheeDb); migrated = true; }
    return g.__eheeDb;
  }
  const file = path.resolve(process.env.DATABASE_PATH || "./data/ehee.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const conn = new Database(file);
  conn.pragma("journal_mode = WAL");
  conn.pragma("foreign_keys = ON");
  conn.pragma("busy_timeout = 5000");
  conn.exec(SCHEMA);
  migrate(conn);
  migrated = true;
  g.__eheeDb = conn;
  return conn;
}

/**
 * Locations with their kind, atoll and search words, for the island picker. Plain "Malé" stays in the table for
 * those who joined before its wards were split, but can't be chosen.
 */
export function listAreaOptions(): AreaOption[] {
  return db().prepare("SELECT name, kind, atoll, keywords FROM areas WHERE name != ? ORDER BY sort, name").all(MALE) as AreaOption[];
}

export function listAreas(): string[] {
  return (db().prepare("SELECT name FROM areas WHERE name != ? ORDER BY sort, name").all(MALE) as { name: string }[]).map((r) => r.name);
}

export function getRequest(id: number): RequestRow | undefined {
  return db().prepare("SELECT * FROM requests WHERE id = ?").get(id) as RequestRow | undefined;
}

export function getHero(id: number): HeroRow | undefined {
  return db().prepare("SELECT * FROM heroes WHERE id = ?").get(id) as HeroRow | undefined;
}

export const now = () => Date.now();
