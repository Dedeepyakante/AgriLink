import { env } from 'cloudflare:workers';
export function database(){if(!env.DB)throw Error('Database is unavailable');return env.DB}
export function bucket(){if(!env.BUCKET)throw Error('File storage is unavailable');return env.BUCKET}
