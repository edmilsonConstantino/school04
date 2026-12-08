// Função catch-all: todas as chamadas /api/* são servidas pelo router Node.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handle } from '../server/app';

export const config = {
  api: {
    bodyParser: true,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handle(req, res);
}
