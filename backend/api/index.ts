import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleApiRequest } from '../lib/router.js';
import { getStore } from '../lib/store-factory.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await handleApiRequest(req, res, getStore());
}
