import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { D1DatabaseStore } from '../../src/repositories/d1Store';

type SqlParam = string | number | bigint | Uint8Array | null;

function sanitizeBindValue(v: unknown): SqlParam {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'bigint') return v;
  if (v instanceof Uint8Array) return v;
  return String(v);
}

class SqlitePreparedStatement implements D1PreparedStatement {
  private readonly boundValues: SqlParam[];

  constructor(
    private readonly sqlite: DatabaseSync,
    private readonly query: string,
    boundValues: SqlParam[] = []
  ) {
    this.boundValues = boundValues;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new SqlitePreparedStatement(
      this.sqlite,
      this.query,
      values.map((v) => sanitizeBindValue(v))
    );
  }

  private execAll(): Array<Record<string, unknown>> {
    const stmt = this.sqlite.prepare(this.query);
    return stmt.all(...this.boundValues) as Array<Record<string, unknown>>;
  }

  private execRun(): { changes: number; lastInsertRowid: number } {
    const stmt = this.sqlite.prepare(this.query);
    const res = stmt.run(...this.boundValues);
    return {
      changes: Number(res.changes ?? 0),
      lastInsertRowid: Number(res.lastInsertRowid ?? 0),
    };
  }

  private buildMeta(changes = 0, lastRowId = 0): D1Meta & Record<string, unknown> {
    return {
      duration: 0,
      size_after: 0,
      rows_read: 0,
      rows_written: changes,
      last_row_id: lastRowId,
      changed_db: changes > 0,
      changes,
    };
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const rows = this.execAll();
    if (rows.length === 0) return null;
    const row = rows[0];
    if (colName !== undefined) {
      return ((row as Record<string, unknown>)[colName] ?? null) as T | null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const results = this.execAll() as T[];
    return {
      results,
      success: true,
      meta: this.buildMeta(0, 0),
    };
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const trimmed = this.query.trim().toUpperCase();
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH') || trimmed.startsWith('PRAGMA')) {
      const results = this.execAll() as T[];
      return {
        results,
        success: true,
        meta: this.buildMeta(0, 0),
      };
    }
    const { changes, lastInsertRowid } = this.execRun();
    return {
      results: [] as T[],
      success: true,
      meta: this.buildMeta(changes, lastInsertRowid),
    };
  }

  async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[] | [string[], ...T[]]> {
    const rows = this.execAll();
    if (rows.length === 0) return [];
    const cols = Object.keys(rows[0]);
    const values = rows.map((r) => cols.map((c) => r[c])) as T[];
    if (options?.columnNames) {
      return [cols, ...values];
    }
    return values;
  }

  executeSync(): D1Result<Record<string, unknown>> {
    const trimmed = this.query.trim().toUpperCase();
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH') || trimmed.startsWith('PRAGMA')) {
      const results = this.execAll();
      return {
        results,
        success: true,
        meta: this.buildMeta(0, 0),
      };
    }
    const { changes, lastInsertRowid } = this.execRun();
    return {
      results: [],
      success: true,
      meta: this.buildMeta(changes, lastInsertRowid),
    };
  }
}

export class SqliteD1Database implements D1Database {
  constructor(public readonly sqlite: DatabaseSync) {}

  prepare(query: string): D1PreparedStatement {
    return new SqlitePreparedStatement(this.sqlite, query);
  }

  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    this.sqlite.exec('BEGIN IMMEDIATE');
    try {
      const results: D1Result<T>[] = [];
      for (const s of statements) {
        const execStmt = s as SqlitePreparedStatement;
        results.push(execStmt.executeSync() as unknown as D1Result<T>);
      }
      this.sqlite.exec('COMMIT');
      return results;
    } catch (err) {
      try {
        this.sqlite.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  async exec(query: string): Promise<D1ExecResult> {
    this.sqlite.exec(query);
    return { count: 1, duration: 0 };
  }

  withSession(_constraintOrBookmark?: string): D1DatabaseSession {
    throw new Error('withSession not implemented in test D1 harness');
  }

  async dump(): Promise<ArrayBuffer> {
    throw new Error('dump not implemented in test D1 harness');
  }
}

export function createTestD1Store(): {
  sqlite: DatabaseSync;
  d1: SqliteD1Database;
  store: D1DatabaseStore;
} {
  const sqlite = new DatabaseSync(':memory:');
  const migrationSql = fs.readFileSync(path.resolve(process.cwd(), 'migrations/0001_initial.sql'), 'utf8');
  sqlite.exec(migrationSql);
  const d1 = new SqliteD1Database(sqlite);
  const store = new D1DatabaseStore(d1);
  return { sqlite, d1, store };
}
