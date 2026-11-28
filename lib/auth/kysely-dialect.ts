import "server-only";

import {
  CompiledQuery,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type DatabaseConnection,
  type Dialect,
  type Driver,
  type Kysely,
  type QueryResult,
} from "kysely";

import { sql } from "@/lib/db";

/*
 * Kysely dialect for Better Auth on top of the site's own postgres.js client
 * (lib/db), so auth queries share its pooling and per-request Workers
 * connection. Unlike kysely-postgres-js it never asks for named prepared
 * statements, which Supabase's transaction pooler (used on Vercel) rejects.
 */

type Reserved = Awaited<ReturnType<typeof sql.reserve>>;

class Connection implements DatabaseConnection {
  constructor(private readonly conn: Reserved) {}

  async executeQuery<R>(query: CompiledQuery): Promise<QueryResult<R>> {
    const result = await this.conn.unsafe(query.sql, [...query.parameters] as never[]);
    const { command, count } = result as unknown as { command: string; count: number };
    return {
      rows: Array.from(result) as R[],
      numAffectedRows: ["INSERT", "UPDATE", "DELETE", "MERGE"].includes(command) ? BigInt(count ?? 0) : undefined,
    };
  }

  // eslint-disable-next-line require-yield
  async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {
    throw new Error("Streaming isn't supported.");
  }

  release() {
    this.conn.release();
  }
}

class SiteDriver implements Driver {
  async init() {}

  async acquireConnection() {
    return new Connection(await sql.reserve());
  }

  async beginTransaction(connection: DatabaseConnection) {
    await connection.executeQuery(CompiledQuery.raw("begin"));
  }

  async commitTransaction(connection: DatabaseConnection) {
    await connection.executeQuery(CompiledQuery.raw("commit"));
  }

  async rollbackTransaction(connection: DatabaseConnection) {
    await connection.executeQuery(CompiledQuery.raw("rollback"));
  }

  async releaseConnection(connection: DatabaseConnection) {
    (connection as Connection).release();
  }

  async destroy() {}
}

export class SiteDialect implements Dialect {
  createAdapter() {
    return new PostgresAdapter();
  }
  createDriver() {
    return new SiteDriver();
  }
  createIntrospector(db: Kysely<unknown>) {
    return new PostgresIntrospector(db);
  }
  createQueryCompiler() {
    return new PostgresQueryCompiler();
  }
}
