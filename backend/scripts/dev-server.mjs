import 'dotenv/config';
import http from 'node:http';
import { handleApiRequest } from '../lib/router.ts';
import { getStore } from '../lib/store-factory.ts';

const port = Number(process.env.PORT || 3001);
const store = getStore();

const server = http.createServer((req, res) => {
  void handleApiRequest(req, res, store);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[Olho O Poe Aee! API] rodando em http://127.0.0.1:${port} (storage: ${store.kind})`);
  if (store.kind === 'local') {
    console.log('[Olho O Poe Aee! API] DATABASE_URL não definida -> usando .local-db.json para testes locais.');
  }
});
