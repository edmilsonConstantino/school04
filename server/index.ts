// Servidor local (equivalente ao runtime Node da Vercel).
import './env';
import http from 'node:http';
import { handle } from './app';

const configuredPort = Number(process.env.PORT);
// PORT=0 (comum em shells/preview) não serve aqui: usa a porta fixa de desenvolvimento.
const port = Number.isFinite(configuredPort) && configuredPort > 0 ? configuredPort : 3001;
const host = process.env.HOST || '127.0.0.1';

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error('[server] erro fatal', error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    if (!res.writableEnded) {
      res.end(JSON.stringify({ success: false, message: 'Erro interno do servidor' }));
    }
  });
});

server.listen(port, host, () => {
  console.log(`[server] ISAC API em http://${host}:${port}`);
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
    console.warn('[server] Defina DATABASE_URL (Postgres) para usar os dados.');
  }
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
