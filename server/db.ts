// Acesso ao Postgres (Neon / Vercel Postgres) com fallback automático em memória quando a BD está indisponível.
import pg from 'pg';
import { mockExecute } from './mockDb';

const { Pool, types } = pg;

// numeric -> number (o front espera números, o pg devolve string por omissão)
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
// date -> 'YYYY-MM-DD'
types.setTypeParser(1082, (v) => v);
// timestamp -> ISO string
types.setTypeParser(1114, (v) => (v ? `${v.replace(' ', 'T')}Z` : null));
types.setTypeParser(1184, (v) => (v ? new Date(v).toISOString() : null));

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const isPlaceholderUrl =
  !connectionString ||
  /@host(?::|\/|$)/i.test(connectionString) ||
  /user:pass@host/i.test(connectionString);

let useMock = isPlaceholderUrl;

if (useMock) {
  console.warn('[db] DATABASE_URL ausente ou placeholder — a usar base de dados em memória (modo demo).');
}

const needsSsl =
  !!connectionString &&
  (/sslmode=require/.test(connectionString) ||
    /neon\.tech/.test(connectionString) ||
    process.env.PGSSL === 'true');

export const pool = useMock
  ? (null as unknown as pg.Pool)
  : new Pool({
      connectionString,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
      max: Number(process.env.PG_POOL_MAX || 3),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 2_500,
    });

if (pool) {
  pool.on('error', (err) => console.error('[db] pool error', err));
}

function isConnectivityError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = (err as { message?: string })?.message || '';
  return (
    ['EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', '57P01'].includes(code) ||
    /EAI_AGAIN|ENOTFOUND|ECONNREFUSED|timeout|Connection terminated/i.test(msg)
  );
}

export async function query<T = any>(text: string, params: any[] = []): Promise<T[]> {
  if (useMock || !pool) {
    const result = await mockExecute(text, params);
    return result.rows as T[];
  }
  try {
    const result = await pool.query(text, params);
    return result.rows as T[];
  } catch (err) {
    if (isConnectivityError(err)) {
      useMock = true;
      console.warn('[db] Postgres inacessível — a alternar para base de dados em memória (modo demo).');
      const result = await mockExecute(text, params);
      return result.rows as T[];
    }
    throw err;
  }
}

export async function one<T = any>(text: string, params: any[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  if (useMock || !pool) {
    const mockClient = {
      query: async (text: string, params: any[] = []) => mockExecute(text, params),
    } as unknown as pg.PoolClient;
    return fn(mockClient);
  }
  let client: pg.PoolClient;
  try {
    client = await pool.connect();
  } catch (err) {
    if (isConnectivityError(err)) {
      useMock = true;
      console.warn('[db] Postgres inacessível — a alternar para base de dados em memória (modo demo).');
      const mockClient = {
        query: async (text: string, params: any[] = []) => mockExecute(text, params),
      } as unknown as pg.PoolClient;
      return fn(mockClient);
    }
    throw err;
  }
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function isDbReady(): Promise<boolean> {
  if (useMock || !pool) return false;
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
