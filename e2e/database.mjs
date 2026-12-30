// Builds a throwaway database from supabase/migrations. Used by the end-to-end
// tests and by scripts/generate-db-types.mjs. Never points at a real project.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const root = path.join(import.meta.dirname, "..");
export const DB_NAME = "studyquest_e2e";

const serverUrl = () =>
  new URL(process.env.E2E_POSTGRES_URL ?? "postgres://postgres:postgres@127.0.0.1:5432/postgres");

export function databaseUrl() {
  const url = serverUrl();
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`E2E_POSTGRES_URL must be a local server, not ${url.hostname}`);
  }
  url.pathname = `/${DB_NAME}`;
  return url.toString();
}

/** The parts of a Supabase project that the migrations expect to exist. */
const SUPABASE_BASE = `
  do $$ declare r text; begin
    foreach r in array array['anon','authenticated','service_role'] loop
      if not exists (select 1 from pg_roles where rolname = r) then
        execute format('create role %I', r);
      end if;
    end loop;
  end $$;
  alter role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean default false);
  create table storage.objects (id uuid, name text, bucket_id text);
  alter table storage.objects enable row level security;
`;

export async function query(text, values) {
  const client = new pg.Client(databaseUrl());
  await client.connect();
  try {
    return (await client.query(text, values)).rows;
  } finally {
    await client.end();
  }
}

export async function resetDatabase() {
  const target = databaseUrl(); // also checks that the server is local
  const admin = new pg.Client(serverUrl().toString());
  await admin.connect();
  await admin.query(`drop database if exists ${DB_NAME} with (force)`);
  await admin.query(`create database ${DB_NAME}`);
  await admin.end();

  const client = new pg.Client(target);
  await client.connect();
  try {
    await client.query(SUPABASE_BASE);
    const dir = path.join(root, "supabase/migrations");
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      try {
        await client.query(readFileSync(path.join(dir, file), "utf8"));
      } catch (error) {
        throw new Error(`${file}: ${error.message}`);
      }
    }
  } finally {
    await client.end();
  }
}
