// Acesso ao Postgres (Neon / Vercel Postgres).
// Usa a connection string pooler em DATABASE_URL ou POSTGRES_URL.
import pg from 'pg';

const { Pool, types } = pg;

// numeric -> number (o front espera números, o pg devolve string por omissão)
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
// date -> 'YYYY-MM-DD'
types.setTypeParser(1082, (v) => v);
// timestamp -> ISO string
types.setTypeParser(1114, (v) => (v ? `${v.replace(' ', 'T')}Z` : null));
types.setTypeParser(1184, (v) => (v ? new Date(v).toISOString() : null));

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!connectionString) {
  console.warn('[db] DATABASE_URL/POSTGRES_URL ausente — as rotas de dados vão falhar.');
}

const needsSsl =
  !!connectionString &&
  (/sslmode=require/.test(connectionString) ||
    /neon\.tech/.test(connectionString) ||
    process.env.PGSSL === 'true');

export const pool = new Pool({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  max: Number(process.env.PG_POOL_MAX || 3),
  idleTimeoutMillis: 10_000,
});

pool.on('error', (err) => console.error('[db] pool error', err));

export async function query<T = any>(text: string, params: any[] = []): Promise<T[]> {
  if (!connectionString) {
    throw new Error(
      'Base de dados não configurada: defina DATABASE_URL (Neon/Vercel Postgres) e reinicie o servidor.'
    );
  }
  const result = await pool.query(text, params);
  return result.rows as T[];
}

export async function one<T = any>(text: string, params: any[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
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
  try {
    await query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
