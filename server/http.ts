// Router HTTP mínimo (sem Express), compatível com Node local e com o
// runtime Node da Vercel (@vercel/node fornece req/res do Node).
import type { IncomingMessage, ServerResponse } from 'node:http';

export class HttpError extends Error {
  status: number;
  field?: string;

  constructor(status: number, message: string, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

export interface AuthUser {
  id: number;
  role: 'admin' | 'academic_admin' | 'teacher' | 'student';
  nome: string;
  username: string;
}

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  method: string;
  body: any;
  params: Record<string, string>;
  user: AuthUser | null;
}

export type Handler = (ctx: Ctx) => Promise<void> | void;

interface Route {
  method: string;
  path: string;
  handler: Handler;
  auth: boolean;
  roles?: string[];
}

const routes: Route[] = [];

export function register(
  method: string,
  paths: string | string[],
  handler: Handler,
  options: { auth?: boolean; roles?: string[] } = {}
) {
  for (const path of Array.isArray(paths) ? paths : [paths]) {
    routes.push({
      method: method.toUpperCase(),
      path: normalizePath(path),
      handler,
      auth: options.auth !== false,
      roles: options.roles,
    });
  }
}

/** Regista a mesma rota em `/auth/...` (dev) e `/api/auth/...` (Vercel). */
export function withApiAuthAlias(path: string): string[] {
  return [path, `/api${path}`];
}

function normalizePath(path: string): string {
  const clean = path.split('?')[0].replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return null;

  const params: Record<string, string> = {};
  for (let i = 0; i < patternParts.length; i++) {
    const p = patternParts[i];
    const value = pathParts[i];
    if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(value);
    else if (p !== value) return null;
  }
  return params;
}

export function send(res: ServerResponse, status: number, body: unknown) {
  if (res.writableEnded) return;
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(payload);
}

export function ok(res: ServerResponse, body: Record<string, unknown> = {}) {
  send(res, 200, { success: true, ...body });
}

export function fail(res: ServerResponse, status: number, message: string, field?: string) {
  send(res, status, { success: false, message, ...(field ? { field } : {}) });
}

export function num(value: unknown, fallback: number | null = null): number | null {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function intParam(value: unknown, fallback: number | null = null): number | null {
  const n = num(value, fallback);
  return n === null ? null : Math.trunc(n);
}

export function str(value: unknown, fallback = ''): string {
  return value === null || value === undefined ? fallback : String(value);
}

export function bool(value: unknown, fallback = false): boolean {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const s = String(value).toLowerCase();
  if (['true', '1', 'yes', 'sim'].includes(s)) return true;
  if (['false', '0', 'no', 'nao', 'não'].includes(s)) return false;
  return fallback;
}

export function requireText(value: unknown, field: string): string {
  const s = str(value).trim();
  if (!s) throw new HttpError(422, `${field} é obrigatório`, field);
  return s;
}

export function monthRef(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function readJsonBody(req: IncomingMessage): Promise<any> {
  // Na Vercel o body já vem parseado.
  const preParsed = (req as any).body;
  if (preParsed !== undefined && preParsed !== null) {
    if (typeof preParsed === 'string') {
      try {
        return preParsed ? JSON.parse(preParsed) : {};
      } catch {
        return {};
      }
    }
    return preParsed;
  }

  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new HttpError(413, 'Corpo do pedido demasiado grande'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, 'JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

export interface HandleOptions {
  authenticate: (req: IncomingMessage) => AuthUser | null;
  onUnauthorized?: (res: ServerResponse) => void;
}

export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: HandleOptions
): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const rawUrl = req.url || '/';
  const url = new URL(rawUrl, 'http://localhost');
  const pathname = normalizePath(url.pathname);
  const method = (req.method || 'GET').toUpperCase();

  let matched: Route | undefined;
  let params: Record<string, string> = {};

  for (const route of routes) {
    if (route.method !== method) continue;
    const m = matchPath(route.path, pathname);
    if (m) {
      matched = route;
      params = m;
      break;
    }
  }

  if (!matched) {
    // Diagnóstico simples para evitar 404 silencioso
    return fail(res, 404, `Rota não encontrada: ${method} ${pathname}`);
  }

  try {
    const user = matched.auth ? options.authenticate(req) : null;
    if (matched.auth && !user) {
      return fail(res, 401, 'Não autenticado');
    }
    if (matched.auth && matched.roles && user && !matched.roles.includes(user.role)) {
      return fail(res, 403, 'Sem permissão para esta operação');
    }

    const body =
      method === 'GET' || method === 'HEAD' ? {} : await readJsonBody(req);

    await matched.handler({
      req,
      res,
      url,
      method,
      body: body || {},
      params,
      user: user ?? null,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(res, error.status, error.message, error.field);
    }
    console.error('[api] erro não tratado', error);
    const message =
      process.env.NODE_ENV === 'production'
        ? 'Erro interno do servidor'
        : (error as Error)?.message || 'Erro interno do servidor';
    return fail(res, 500, message);
  }
}

export function listRoutes() {
  return routes.map((r) => `${r.method} ${r.path}`);
}
