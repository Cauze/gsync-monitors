import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NVIDIA_SOURCE, normalizeNvidia } from '../src/lib/normalize';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, 'public', 'data', 'monitors.json');

async function main(): Promise<void> {
  console.log(`Fetching ${NVIDIA_SOURCE}`);
  const res = await fetch(NVIDIA_SOURCE, {
    headers: {
      // Identify the build script; the CDN otherwise serves a generic response.
      'user-agent': 'gsync-monitors/1.0 (+https://github.com/Cauze/gsync-monitors)',
      accept: 'application/json',
    },
  });

  if (!res.ok) throw new Error(`NVIDIA responded ${res.status} ${res.statusText}`);

  const json: unknown = await res.json();
  const dataset = normalizeNvidia(json);

  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, `${JSON.stringify(dataset)}\n`, 'utf8');

  const bytes = Buffer.byteLength(JSON.stringify(dataset));
  console.log(`Wrote ${dataset.monitors.length} monitors (${(bytes / 1024).toFixed(0)} KB) to ${outFile}`);
}

main().catch((error: unknown) => {
  console.error('[fetch-data] failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
