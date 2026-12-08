import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { AuthUser } from './http';
import { query } from './db';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-isac-secret-change-me';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || `${JWT_SECRET}-refresh`;
const ACCESS_TTL_SECONDS = Number(process.env.ACCESS_TOKEN_TTL || 60 * 60);
const REFRESH_TTL_SECONDS = Number(process.env.REFRESH_TOKEN_TTL || 60 * 60 * 24 * 30);

// ─── Password hashing (scrypt, sem dependências) ────────────────────────────

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key)));
  });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key)));
  });
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

export function randomPassword(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from({ length }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

// ─── JWT HS256 (sem dependências) ───────────────────────────────────────────

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function sign(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

interface TokenPayload {
  sub: number;
  role: string;
  nome: string;
  username: string;
  typ: 'access' | 'refresh';
  iat: number;
  exp: number;
}

function createToken(user: any, type: 'access' | 'refresh'): string {
  const ttl = type === 'access' ? ACCESS_TTL_SECONDS : REFRESH_TTL_SECONDS;
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    sub: Number(user.id),
    role: user.role,
    nome: user.nome,
    username: user.username,
    typ: type,
    iat: now,
    exp: now + ttl,
  };
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64url(JSON.stringify(payload));
  const secret = type === 'access' ? JWT_SECRET : JWT_REFRESH_SECRET;
  return `${header}.${body}.${sign(`${header}.${body}`, secret)}`;
}

export function issueTokens(user: any) {
  return {
    access_token: createToken(user, 'access'),
    refresh_token: createToken(user, 'refresh'),
    token_type: 'Bearer',
    expires_in: ACCESS_TTL_SECONDS,
  };
}

export function verifyToken(token: string, type: 'access' | 'refresh'): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const secret = type === 'access' ? JWT_SECRET : JWT_REFRESH_SECRET;
  const expected = sign(`${header}.${body}`, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (payload.typ !== type) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function authenticate(req: IncomingMessage): AuthUser | null {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const payload = verifyToken(match[1], 'access');
  if (!payload) return null;

  return {
    id: Number(payload.sub),
    role: payload.role as AuthUser['role'],
    nome: payload.nome,
    username: payload.username,
  };
}

// ─── Access log ─────────────────────────────────────────────────────────────

export async function logAccess(input: {
  userId?: number | null;
  action: 'login' | 'logout' | 'login_failed';
  status: 'success' | 'failed';
  req: IncomingMessage;
  userType?: string;
  details?: string;
}) {
  try {
    const ua = String(input.req.headers['user-agent'] || '');
    const ip =
      String(input.req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      (input.req.socket as any)?.remoteAddress ||
      '';
    const device = /mobile|android|iphone/i.test(ua) ? 'Mobile' : 'Desktop';
    const browser = /edg\//i.test(ua)
      ? 'Edge'
      : /chrome\//i.test(ua)
        ? 'Chrome'
        : /firefox\//i.test(ua)
          ? 'Firefox'
          : /safari\//i.test(ua)
            ? 'Safari'
            : 'Outro';

    await query(
      `INSERT INTO access_logs
        (user_id, user_type, user_table, action, ip_address, user_agent, device, browser, status, details)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        input.userId ?? null,
        input.userType ?? 'user',
        'users',
        input.action,
        ip,
        ua,
        device,
        browser,
        input.status,
        input.details ?? null,
      ]
    );
  } catch (error) {
    // Log não deve partir a autenticação
    console.error('[access_logs] falha ao registar', error);
  }
}
