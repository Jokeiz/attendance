// Fills a local database with fake staff and punches so you can click around.
//   npm run demo          (uses ./.data/demo, never touches your real data)
// Then: PGLITE_DIR=./.data/demo npm run dev

import { PGlite } from "@electric-sql/pglite";
import { randomBytes } from "crypto";
import { existsSync, mkdirSync, rmSync } from "fs";
import { dirname } from "path";

const DIR = process.env.PGLITE_DIR || "./.data/demo";
if (existsSync(DIR)) rmSync(DIR, { recursive: true, force: true });
mkdirSync(dirname(DIR), { recursive: true });
const db = new PGlite(DIR);

// Same schema as src/lib/db.ts
await db.exec(`
create table if not exists employees (id serial primary key, name text not null, phone text, salary double precision not null default 0,
  shift_start text not null default '10:00', shift_end text not null default '19:00', paid_leaves double precision not null default 0,
  weekly_off text not null default '0', joined_on text, punch_token text not null unique, device_id text, active boolean not null default true,
  created_at timestamptz not null default now());
create table if not exists punches (id serial primary key, employee_id integer not null references employees(id) on delete cascade,
  kind text not null check (kind in ('in','out')), at timestamptz not null default now(), lat double precision, lng double precision,
  accuracy double precision, distance_m double precision, device_id text, photo text, flags text, via text);
create table if not exists punch_links (token text primary key, employee_id integer not null references employees(id) on delete cascade,
  wa_msg_id text unique, expires_at timestamptz not null, used_at timestamptz);
create table if not exists overrides (employee_id integer not null references employees(id) on delete cascade, day text not null,
  status text not null, note text, primary key (employee_id, day));
create table if not exists holidays (day text primary key, name text);
create table if not exists settings (key text primary key, value text not null);
`);

const LAT = 28.6139, LNG = 77.209;
const set = (k, v) => db.query("insert into settings(key,value) values ($1,$2)", [k, JSON.stringify(v)]);
await set("businessName", "Demo Store");
await set("locationName", "Demo Store");
await set("lat", LAT);
await set("lng", LNG);

const staff = [
  ["Ravi Kumar", "9810000001", 15000, "10:00", "19:00", 2, "0"],
  ["Pooja Sharma", "9810000002", 12000, "10:00", "19:00", 2, "0"],
  ["Aman Verma", "9810000003", 18000, "09:30", "18:30", 2, "0"],
  ["Sunita Devi", "9810000004", 9000, "10:00", "18:00", 1, "0"],
  ["Mohit Singh", "9810000005", 14000, "11:00", "20:00", 2, "2"],
  ["Imran Khan", "9810000006", 13000, "10:00", "19:00", 1, "0"],
  ["Neha Gupta", "9810000007", 16000, "10:00", "19:00", 2, "0"],
  ["Deepak Yadav", "9810000008", 11000, "18:00", "02:00", 2, "1"],
];

// tiny deterministic RNG so the demo looks the same every time
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const IST = 330 * 60000;
const at = (date, hhmm, plusMin = 0) => {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - IST + plusMin * 60000);
};
const pad = (n) => String(n).padStart(2, "0");

const now = new Date();
const todayIst = new Date(now.getTime() + IST).toISOString().slice(0, 10);
const start = new Date(Date.UTC(2026, 10, 1)); // 1 Nov 2026

for (const [name, phone, salary, s, e, leaves, off] of staff) {
  const r = await db.query(
    `insert into employees(name, phone, salary, shift_start, shift_end, paid_leaves, weekly_off, punch_token, joined_on)
     values ($1,$2,$3,$4,$5,$6,$7,$8,'2026-10-01') returning id`,
    [name, "91" + phone, salary, s, e, leaves, off, randomBytes(18).toString("base64url")],
  );
  const id = r.rows[0].id;
  const offs = off.split(",").map(Number);
  const reliability = rnd(); // some people are just later than others

  for (let t = start.getTime(); ; t += 86400000) {
    const d = new Date(t);
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    if (date > todayIst) break;
    if (offs.includes(d.getUTCDay())) continue;
    const x = rnd();
    if (x < 0.05 + reliability * 0.04) continue; // absent
    const late = x > 0.93 - reliability * 0.06 ? 15 + Math.floor(rnd() * 50) : Math.floor(rnd() * 14) - 8;
    const inAt = at(date, s, late);
    if (inAt > now) continue;
    const dist = Math.round(10 + rnd() * 80);
    await db.query(
      "insert into punches(employee_id, kind, at, lat, lng, accuracy, distance_m, via) values ($1,'in',$2,$3,$4,$5,$6,'link')",
      [id, inAt, LAT, LNG, 8 + rnd() * 30, dist],
    );
    // end of shift
    const [eh] = e.split(":").map(Number);
    const crosses = eh < Number(s.split(":")[0]);
    const outDate = crosses ? new Date(t + 86400000) : d;
    const outDateStr = `${outDate.getUTCFullYear()}-${pad(outDate.getUTCMonth() + 1)}-${pad(outDate.getUTCDate())}`;
    const y = rnd();
    if (y < 0.03) continue; // forgot to punch out
    const outAt = at(outDateStr, e, y < 0.09 ? -(20 + Math.floor(rnd() * 60)) : Math.floor(rnd() * 25));
    if (outAt > now) continue;
    await db.query(
      "insert into punches(employee_id, kind, at, lat, lng, accuracy, distance_m, via) values ($1,'out',$2,$3,$4,$5,$6,'link')",
      [id, outAt, LAT, LNG, 8 + rnd() * 30, dist],
    );
  }
}

await db.query("insert into holidays(day, name) values ('2026-11-08', 'Diwali')");
const n = await db.query("select count(*)::int as n from punches");
console.log(`Demo data ready in ${DIR}: ${staff.length} staff, ${n.rows[0].n} punches.`);
await db.close();
