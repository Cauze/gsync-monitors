import './styles.css';
import { mountApp } from './app';
import { loadDataset } from './lib/data';

const loading = document.getElementById('loading')!;
const status = document.getElementById('dataStatus')!;

function formatWhen(iso: string, live: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'unknown';
  if (live) {
    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function setStatus(iso: string, live: boolean): void {
  const when = formatWhen(iso, live);
  status.innerHTML = live
    ? `<span class="dot"></span>Live from NVIDIA · ${when}`
    : `<span class="dot snapshot"></span>Snapshot · ${when}` +
      ' <button id="retryData" type="button">retry live</button>';

  const retry = document.getElementById('retryData');
  retry?.addEventListener('click', () => location.reload());
}

function showError(error: unknown): void {
  console.error('[gsync] failed to load data', error);
  loading.innerHTML =
    '<b>Could not load the monitor list</b>' +
    '<span>NVIDIA may be unreachable and the bundled snapshot failed to load.</span>' +
    '<button type="button" id="retryLoad">Try again</button>';
  document.getElementById('retryLoad')?.addEventListener('click', () => location.reload());
  status.textContent = 'No data';
}

async function boot(): Promise<void> {
  try {
    const { dataset, live } = await loadDataset();
    loading.remove();
    mountApp(dataset.monitors);
    setStatus(dataset.generatedAt, live);
    console.info(`[gsync] ${dataset.monitors.length} monitors · ${live ? 'live' : 'snapshot'}`);
  } catch (error) {
    showError(error);
  }
}

void boot();
