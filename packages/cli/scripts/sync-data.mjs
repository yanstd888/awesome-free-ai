import { mkdir, copyFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '../../../dist/free-ai.json');
const target = resolve(here, '../data/free-ai.json');

await mkdir(dirname(target), { recursive: true });
await copyFile(source, target);
console.log(`synced ${source} -> ${target}`);
