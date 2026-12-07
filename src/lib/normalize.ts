import type { Dataset, Monitor } from '../types';

export const NVIDIA_SOURCE =
  'https://www.nvidia.com/content/dam/en-zz/Solutions/geforce/geforce-gsync-product-page/g-sync-monitors-specs-latest.json';

/** NVIDIA stores some strings as plain values and others as { en: "..." } objects. */
function en(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && 'en' in value) {
    const v = (value as { en?: unknown }).en;
    return typeof v === 'string' ? v : '';
  }
  return '';
}

const PANEL_MAP: Array<[RegExp, string]> = [
  [/oled/i, 'OLED'],
  [/mini\s*led/i, 'Mini LED'],
  [/ips/i, 'IPS'],
  [/\bva\b|mva/i, 'VA'],
  [/tn/i, 'TN'],
];

function panelGroup(panel: string): string {
  for (const [re, group] of PANEL_MAP) {
    if (re.test(panel)) return group;
  }
  return 'Other';
}

const RES_MAP: Record<string, string> = {
  '1280x720': '720p',
  '1920x1080': '1080p',
  '2560x1080': '1080p ultrawide',
  '2560x1440': '1440p',
  '3440x1440': '1440p ultrawide',
  '3840x1600': '1600p ultrawide',
  '3840x2160': '4K UHD',
  '5120x1440': '1440p super-ultrawide',
  '5120x2160': '5K2K',
  '5120x2880': '5K',
  '6144x3456': '6K',
  '7680x4320': '8K',
};

function resolutionInfo(raw: string): { width: number; height: number; category: string } {
  const m = String(raw).match(/(\d{3,5})\s*[xX×]\s*(\d{3,5})/);
  let width = m ? parseInt(m[1], 10) : 0;
  const height = m ? parseInt(m[2], 10) : 0;

  // A couple of typos in NVIDIA's data.
  if (width === 32560) width = 2560;
  if (width === 5140) width = 5120;

  const key = `${width}x${height}`;
  const category = RES_MAP[key] ?? (width ? `${width}×${height}` : 'Other');
  return { width, height, category };
}

function sizeNumbers(size: string): number[] {
  const matches = size.match(/\d+(?:\.\d+)?/g);
  if (!matches) return [0];
  const unique = [...new Set(matches.map(Number))].sort((a, b) => a - b);
  return unique.length ? unique : [0];
}

function vrrInfo(range: string): { min: number; max: number } {
  const m = range.match(/(\d+)\s*-\s*(\d+)/);
  if (m) return { min: Number(m[1]), max: Number(m[2]) };
  const single = range.match(/(\d+)/);
  const n = single ? Number(single[1]) : 0;
  return { min: n, max: n };
}

function shortInput(input: string): string {
  return input
    .replace(/^Display Port$/, 'DP')
    .replace(/^DP1\.4$/, 'DP 1.4')
    .replace(/^DP2\.1$/, 'DP 2.1');
}

function shortDriver(driver: string): string {
  return driver
    .replace(/ or newer$/, '+')
    .replace(/^TV Firmware Update$/, 'TV firmware')
    .replace(/^HDMI VRR Driver$/, 'HDMI VRR');
}

interface RawMonitor {
  type?: unknown;
  manufacturer?: unknown;
  model?: unknown;
  hdr?: unknown;
  size?: unknown;
  'lcd type'?: unknown;
  resolution?: unknown;
  'variable refresh rate range'?: unknown;
  'variable overdrive'?: unknown;
  'variable refresh input'?: unknown;
  'driver needed'?: unknown;
}

/**
 * Turns NVIDIA's raw list payload into the compact shape the UI consumes.
 * Throws when the payload does not look like the monitor list, so callers can
 * fall back to the committed snapshot instead of rendering an empty table.
 */
export function normalizeNvidia(raw: unknown): Dataset {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { data?: unknown }).data)) {
    throw new Error('Unexpected NVIDIA payload: missing data array');
  }

  const rows = (raw as { data: RawMonitor[] }).data;
  const monitors: Monitor[] = [];

  for (const row of rows) {
    const panel = en(row['lcd type']);
    const size = en(row.size).trim();
    const resolution = en(row.resolution);
    const res = resolutionInfo(resolution);
    const vrr = en(row['variable refresh rate range']);
    const vrrRange = vrrInfo(vrr);
    const input = shortInput(en(row['variable refresh input']));
    const driver = shortDriver(en(row['driver needed']));

    monitors.push({
      type: en(row.type) || 'G-SYNC',
      manufacturer: en(row.manufacturer),
      model: en(row.model),
      hdr: en(row.hdr) === 'Yes',
      size,
      sizes: sizeNumbers(size),
      panel,
      panelGroup: panelGroup(panel),
      resolution,
      width: res.width,
      height: res.height,
      resCategory: res.category,
      vrr,
      vrrMin: vrrRange.min,
      vrrMax: vrrRange.max,
      overdrive: en(row['variable overdrive']) === 'Yes',
      input: input || '—',
      driver: driver || '—',
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    source: NVIDIA_SOURCE,
    monitors,
  };
}
