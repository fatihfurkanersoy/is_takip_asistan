import fs from 'node:fs';
import path from 'node:path';
import { folder } from './env.ts';

const FILE = path.join(folder, 'sistem', 'hata.log');

/** Yerel hata günlüğü. Hiçbir yere gönderilmez. */
export function log(where: string, error: unknown) {
  const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
  console.error(where, detail);
  try {
    if (fs.existsSync(FILE) && fs.statSync(FILE).size > 500_000) fs.rmSync(FILE);
    fs.appendFileSync(FILE, `${new Date().toISOString()} ${where}\n${detail}\n\n`);
  } catch {
    // Günlük yazılamıyorsa uygulama yine de çalışır.
  }
}
