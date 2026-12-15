// Aplicação: importa as rotas (que se registam no router) e expõe o handler.
import './routes/auth';
import './routes/people';
import './routes/catalog';
import './routes/classes';
import './routes/academic';
import './routes/calendar';
import './routes/finance';
import './routes/chat';

import { authenticate } from './auth';
import { handleRequest, ok, register } from './http';
import { isDbReady } from './db';
import type { IncomingMessage, ServerResponse } from 'node:http';

register(
  'GET',
  '/api/health',
  async ({ res }) => {
    const database = await isDbReady();
    ok(res, {
      status: 'ok',
      runtime: `node ${process.version}`,
      database: database ? 'connected' : 'unavailable',
      timestamp: new Date().toISOString(),
    });
  },
  { auth: false }
);

export function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handleRequest(req, res, { authenticate });
}

export default handle;
