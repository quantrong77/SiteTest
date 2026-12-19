'use strict';
// CSDL Postgres trong bộ nhớ (PGlite) để chạy thử migration Supabase của repo — không cần Docker / Supabase CLI.
// Giả lập phần nền Supabase mà migration dùng: vai trò authenticated / anon, auth.users, auth.uid(), storage.buckets / objects.
// Người dùng đăng nhập: asUser(db, id) đặt claim sub rồi chuyển sang vai trò authenticated (RLS áp như trên Supabase).
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const MIGRATIONS = path.join(__dirname, '..', 'supabase', 'migrations');

const SUPABASE_STUB = `
create role authenticated nologin;
create role anon nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (
  id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'::jsonb,
  raw_app_meta_data jsonb not null default '{}'::jsonb, last_sign_in_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id),
  name text, owner uuid, metadata jsonb, created_at timestamptz default now());
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema storage to authenticated;
`;

function migrationFiles() {
  return fs.readdirSync(MIGRATIONS).filter(f => /\.sql$/.test(f)).sort();
}

// opts.until: dừng trước file này (vd thử dữ liệu trùng có sẵn rồi mới chạy migration chống trùng)
async function createDb(opts = {}) {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const f of migrationFiles()) {
    if (opts.until && f >= opts.until) break;
    try { await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8')); }
    catch (e) { throw new Error(`${f}: ${e.message}`); }
  }
  await db.exec('grant usage on schema public to authenticated; grant select, insert, update, delete on all tables in schema public to authenticated;');
  return db;
}
async function runMigration(db, file) {
  await db.exec(fs.readFileSync(path.join(MIGRATIONS, file), 'utf8'));
  await db.exec('grant select, insert, update, delete on all tables in schema public to authenticated;');
}

// Tạo người dùng (trigger tạo app_users) rồi gán vai trò app: admin | editor | viewer | none
async function addUser(db, id, role) {
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${role}@example.test`]);
  await db.query('update public.app_users set role = $2 where user_id = $1', [id, role]);
  return id;
}
async function asUser(db, id, fn) {
  await db.exec(`set request.jwt.claim.sub = '${id}'; set role authenticated;`);
  try { return await fn(); } finally { await db.exec('reset role; reset request.jwt.claim.sub;'); }
}

module.exports = { createDb, runMigration, addUser, asUser, migrationFiles };
