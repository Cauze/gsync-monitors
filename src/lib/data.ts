import type { Dataset } from '../types';
import { NVIDIA_SOURCE, normalizeNvidia } from './normalize';

const SNAPSHOT_URL = `${import.meta.env.BASE_URL}data/monitors.json`;
const LIVE_TIMEOUT_MS = 12_000;

export interface LoadedDataset {
  dataset: Dataset;
  live: boolean;
}

async function fetchLive(): Promise<Dataset> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIVE_TIMEOUT_MS);

  try {
    const res = await fetch(NVIDIA_SOURCE, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`NVIDIA responded ${res.status}`);
    return normalizeNvidia(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSnapshot(): Promise<Dataset> {
  const res = await fetch(SNAPSHOT_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Snapshot responded ${res.status}`);
  const data = (await res.json()) as Dataset;
  if (!Array.isArray(data?.monitors) || data.monitors.length === 0) {
    throw new Error('Snapshot is empty or malformed');
  }
  return data;
}

/**
 * Live data first (NVIDIA serves the list with `Access-Control-Allow-Origin: *`),
 * then the build-time snapshot committed to the repo as a fallback.
 * `?snapshot` forces the fallback, which is handy for testing.
 */
export async function loadDataset(): Promise<LoadedDataset> {
  const forceSnapshot = new URLSearchParams(location.search).has('snapshot');

  if (!forceSnapshot) {
    try {
      return { dataset: await fetchLive(), live: true };
    } catch (error) {
      console.warn('[gsync] live fetch failed, falling back to snapshot', error);
    }
  }

  return { dataset: await fetchSnapshot(), live: false };
}
