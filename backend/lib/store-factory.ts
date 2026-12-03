import 'dotenv/config';
import { LocalSocialStore } from './local-store.js';
import { NeonSocialStore } from './neon-store.js';
import type { SocialStore } from './types.js';

let singleton: SocialStore | null = null;

export function getStore(): SocialStore {
  if (singleton) return singleton;
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  if (dbUrl) {
    singleton = new NeonSocialStore(dbUrl);
  } else {
    singleton = new LocalSocialStore();
  }
  return singleton;
}
