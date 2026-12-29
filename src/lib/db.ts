import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import mysql from "mysql2/promise";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const mysqlDatabase = process.env.MYSQL_DATABASE?.trim() ?? "";
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbMysql?: mysql.Pool;
  dbLocal?: Promise<PGlite>;
  mixolidiaMysqlReady?: Promise<void>;
};

export function usingMysql(): boolean {
  return databaseUrl === "" && mysqlDatabase !== "";
}

function mysqlPool(): mysql.Pool {
  cache.dbMysql ??= mysql.createPool({
    host: process.env.MYSQL_HOST?.trim() || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT?.trim() || "3306"),
    user: process.env.MYSQL_USER?.trim() || "",
    password: process.env.MYSQL_PASSWORD ?? "",
    database: mysqlDatabase,
    connectionLimit: 5,
  });
  return cache.dbMysql;
}

function toMysql(text: string, params: unknown[]): { sql: string; params: unknown[] } {
  const ordered: unknown[] = [];
  const sql = text.replace(/\$(\d+)/g, (_match, index: string) => {
    ordered.push(params[Number(index) - 1]);
    return "?";
  });
  return { sql, params: ordered };
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  if (mysqlDatabase !== "") {
    const converted = toMysql(text, params);
    const [rows] = await mysqlPool().query(converted.sql, converted.params);
    return (Array.isArray(rows) ? rows : []) as T[];
  }
  const building =
    process.env.npm_lifecycle_event === "build" ||
    process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  const rows = (await (await cache.dbLocal).query<T>(text, params)).rows;
  return rows;
}

const seedState = globalThis as unknown as { mixolidiaSeed?: Promise<void> };

export async function ready(): Promise<void> {
  if (usingMysql()) {
    cache.mixolidiaMysqlReady ??= migrateMysql();
    await cache.mixolidiaMysqlReady;
  } else {
    await sql("select 1");
  }
  seedState.mixolidiaSeed ??= import("./seed").then(async (mod) => {
    await mod.seedCatalog();
    await mod.seedIfEmpty();
    await mod.linkWorksToCatalog();
    await mod.seedSetlistIfEmpty();
    await mod.seedSetlistTracksIfEmpty();
    await mod.seedKaraokeLyrics();
  });
  await seedState.mixolidiaSeed;
}

async function migrateMysql(): Promise<void> {
  const pool = mysqlPool();
  await pool.query(
    "create table if not exists schema_migrations (name varchar(190) primary key, applied_at datetime not null default current_timestamp)",
  );
  const [doneRows] = await pool.query("select name from schema_migrations");
  const done = new Set((doneRows as { name: string }[]).map((row) => row.name));
  const files = (await readdir("migrations").catch(() => []))
    .filter((file) => file.endsWith("_mysql.sql"))
    .sort();
  for (const file of files.filter((name) => !done.has(name))) {
    const migration = await readFile(`migrations/${file}`, "utf8");
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      for (const statement of migration.split(/;\s*(?:\n|$)/).map((part) => part.trim()).filter(Boolean)) {
        await connection.query(statement);
      }
      await connection.query("insert into schema_migrations (name) values (?)", [file]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const files = (await readdir("migrations").catch(() => []))
      .filter((f) => f.endsWith(".sql") && !f.endsWith("_mysql.sql"))
      .sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
