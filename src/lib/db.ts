import "server-only";

// One tiny query helper over two drivers:
//  - DATABASE_URL set  -> real Postgres (Supabase / Neon / anything) via `pg`
//  - not set           -> embedded Postgres (PGlite) in ./.data, zero setup for local dev
// Both speak the same SQL and $1-style parameters.

type Driver = { query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };

const SCHEMA = `
create table if not exists employees (
  id serial primary key,
  name text not null,
  phone text,
  salary double precision not null default 0,
  shift_start text not null default '10:00',
  shift_end text not null default '19:00',
  paid_leaves double precision not null default 0,
  weekly_off text not null default '0',
  joined_on text,
  punch_token text not null unique,
  device_id text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists punches (
  id serial primary key,
  employee_id integer not null references employees(id) on delete cascade,
  kind text not null check (kind in ('in','out')),
  at timestamptz not null default now(),
  lat double precision,
  lng double precision,
  accuracy double precision,
  distance_m double precision,
  device_id text,
  photo text,
  flags text,
  via text
);
create index if not exists punches_emp_at on punches(employee_id, at);
create index if not exists punches_at on punches(at);

create table if not exists punch_links (
  token text primary key,
  employee_id integer not null references employees(id) on delete cascade,
  wa_msg_id text unique,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table if not exists overrides (
  employee_id integer not null references employees(id) on delete cascade,
  day text not null,
  status text not null,
  note text,
  primary key (employee_id, day)
);

create table if not exists holidays (
  day text primary key,
  name text
);

create table if not exists settings (
  key text primary key,
  value text not null
);

create table if not exists sessions (
  id_hash text primary key,
  expires_at timestamptz not null
);
`;

const g = globalThis as unknown as { __attendanceDb?: Promise<Driver> };

/** Vercel's Neon integration sets DATABASE_URL; Supabase/Vercel Postgres set POSTGRES_URL. */
export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

/** Running on Vercel with no database connected: nothing can be saved, so we show setup steps instead. */
export const databaseMissing = () => !databaseUrl() && !!process.env.VERCEL;

export class DatabaseMissingError extends Error {
  constructor() {
    super("No database connected. Connect one in Vercel → Storage, then redeploy.");
  }
}

async function connect(): Promise<Driver> {
  const url = databaseUrl();
  if (!url && process.env.VERCEL) throw new DatabaseMissingError();
  if (url) {
    const { Pool } = await import("pg");
    const local = /localhost|127\.0\.0\.1/.test(url);
    const pool = new Pool({
      connectionString: url,
      ssl: local ? false : { rejectUnauthorized: false },
      max: 3,
    });
    await pool.query(SCHEMA);
    return pool as unknown as Driver;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("fs");
  const { dirname } = await import("path");
  const dir = process.env.PGLITE_DIR || "./.data/pglite";
  mkdirSync(dirname(dir), { recursive: true });
  const pg = new PGlite(dir);
  await pg.exec(SCHEMA);
  return pg as unknown as Driver;
}

function driver(): Promise<Driver> {
  if (!g.__attendanceDb) {
    g.__attendanceDb = connect().catch((e) => {
      g.__attendanceDb = undefined;
      throw e;
    });
  }
  return g.__attendanceDb;
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const d = await driver();
  const r = await d.query(text, params);
  return r.rows as T[];
}

export async function one<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await sql<T>(text, params);
  return rows[0] ?? null;
}
