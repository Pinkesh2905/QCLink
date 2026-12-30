import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

export async function resolve(specifier, context, next) {
  if (specifier === 'next/server') return next('next/server.js', context);

  let base;
  if (specifier.startsWith('@/')) {
    base = path.join(src, specifier.slice(2));
  } else if (specifier.startsWith('.') && context.parentURL?.startsWith(pathToFileURL(src).href) && !path.extname(specifier)) {
    base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
  }
  const file = base && [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find(existsSync);
  return file ? next(pathToFileURL(file).href, context) : next(specifier, context);
}
