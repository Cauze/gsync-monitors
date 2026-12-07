import type { Monitor } from './types';

/* ------------------------------------------------------------------ */
/* constants                                                           */
/* ------------------------------------------------------------------ */

const TYPE_ORDER = ['G-SYNC', 'G-SYNC Compatible', 'G-SYNC ULTIMATE', 'G-SYNC Compatible TV'];
const TYPE_CLASS: Record<string, string> = {
  'G-SYNC': 'native',
  'G-SYNC Compatible': 'compat',
  'G-SYNC ULTIMATE': 'ult',
  'G-SYNC Compatible TV': 'tv',
};
const PANEL_ORDER = ['IPS', 'VA', 'TN', 'OLED', 'Mini LED', 'Other'];
const FACET_SET: Record<string, 'types' | 'hdr' | 'panels' | 'res' | 'mfrs'> = {
  type: 'types',
  hdr: 'hdr',
  panel: 'panels',
  res: 'res',
  mfr: 'mfrs',
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function uniq(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

function esc(value: string): string {
  return String(value).replace(/[&<>"']/g, (char) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!;
  });
}

function fmt(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function byResolution(a: string, b: string): number {
  const pa = a.match(/\d+/g) ?? [];
  const pb = b.match(/\d+/g) ?? [];
  return (Number(pa[0] ?? 0) * Number(pa[1] ?? 0)) - (Number(pb[0] ?? 0) * Number(pb[1] ?? 0));
}

function $(id: string): HTMLElement {
  return document.getElementById(id)!;
}

/* ------------------------------------------------------------------ */
/* app                                                                 */
/* ------------------------------------------------------------------ */

interface State {
  q: string;
  types: Set<string>;
  hdr: Set<string>;
  panels: Set<string>;
  res: Set<string>;
  mfrs: Set<string>;
  smin: number | null;
  smax: number | null;
  /** Label of the preset that set the size range, if any. */
  sizeLabel: string | null;
  sort: string;
  dir: number;
}

export function mountApp(monitors: Monitor[]): void {
  const TYPES = TYPE_ORDER.filter((type) => monitors.some((m) => m.type === type));
  const PANELS = PANEL_ORDER.filter((panel) => monitors.some((m) => m.panelGroup === panel));
  const RES = uniq(monitors.map((m) => m.resCategory)).sort(byResolution);
  const MFRS = uniq(monitors.map((m) => m.manufacturer)).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  );

  const state: State = {
    q: '',
    types: new Set(),
    hdr: new Set(),
    panels: new Set(),
    res: new Set(),
    mfrs: new Set(),
    smin: null,
    smax: null,
    sizeLabel: null,
    sort: 'mfr',
    dir: 1,
  };

  let openKind: string | null = null;

  /* ---------------- filtering ---------------- */

  function sizeOk(m: Monitor): boolean {
    if (state.smin == null && state.smax == null) return true;
    return m.sizes.some((size) => {
      return (state.smin == null || size >= state.smin) && (state.smax == null || size <= state.smax);
    });
  }

  function matches(m: Monitor, ignore: string | null): boolean {
    if (state.q) {
      const q = state.q;
      if (!m.model.toLowerCase().includes(q) && !m.manufacturer.toLowerCase().includes(q)) return false;
    }
    if (ignore !== 'type' && state.types.size && !state.types.has(m.type)) return false;
    if (ignore !== 'hdr' && state.hdr.size && !state.hdr.has(m.hdr ? 'Yes' : 'No')) return false;
    if (ignore !== 'panel' && state.panels.size && !state.panels.has(m.panelGroup)) return false;
    if (ignore !== 'res' && state.res.size && !state.res.has(m.resCategory)) return false;
    if (ignore !== 'mfr' && state.mfrs.size && !state.mfrs.has(m.manufacturer)) return false;
    if (ignore !== 'size' && !sizeOk(m)) return false;
    return true;
  }

  const KEY: Record<string, (m: Monitor) => string | number> = {
    type: (m) => TYPE_ORDER.indexOf(m.type),
    mfr: (m) => m.manufacturer.toLowerCase(),
    model: (m) => m.model.toLowerCase(),
    size: (m) => m.sizes[0],
    panel: (m) => PANEL_ORDER.indexOf(m.panelGroup),
    res: (m) => m.width * m.height,
    vmax: (m) => m.vrrMax,
    hdr: (m) => (m.hdr ? 1 : 0),
    od: (m) => (m.overdrive ? 1 : 0),
    inp: (m) => m.input,
    drv: (m) => m.driver,
  };

  function sorted(list: Monitor[]): Monitor[] {
    const get = KEY[state.sort] ?? KEY.mfr;
    const dir = state.dir;
    return list.slice().sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (typeof va === 'string' && typeof vb === 'string') {
        return va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' }) * dir;
      }
      return ((va as number) - (vb as number)) * dir;
    });
  }

  function counts(ignore: string | null, key: (m: Monitor) => string): Record<string, number> {
    const map: Record<string, number> = {};
    for (const m of monitors) {
      if (!matches(m, ignore)) continue;
      const value = key(m);
      map[value] = (map[value] ?? 0) + 1;
    }
    return map;
  }

  /* ---------------- panels ---------------- */

  function optionHTML(facet: string, value: string, label: string, count: number, checked: boolean): string {
    return (
      `<label class="opt${count === 0 && !checked ? ' is-zero' : ''}">` +
      `<input type="checkbox" data-facet="${facet}" data-value="${esc(value)}"${checked ? ' checked' : ''}>` +
      `<span class="tg"></span><span class="nm">${esc(label)}</span><span class="ct">${count}</span></label>`
    );
  }

  function panelTitle(kind: string): string {
    const titles: Record<string, string> = {
      type: 'Type',
      mfr: 'Manufacturer',
      panel: 'Panel type',
      res: 'Resolution',
      size: 'Size',
      hdr: 'HDR',
    };
    return titles[kind] ?? kind;
  }

  function panelBody(kind: string): string {
    if (kind === 'size') {
      const presets: Array<[string, number | null, number | null]> = [
        ['≤ 24″', null, 24.98],
        ['24–25″', 24, 25.99],
        ['26–27″', 26, 27.99],
        ['28–32″', 28, 32.99],
        ['34–39″', 34, 39.99],
        ['40″+', 40, null],
      ];
      return (
        '<div class="sizepanel">' +
        '<div class="sizerow">' +
        `<input id="pSmin" type="number" inputmode="decimal" min="0" step="0.1" placeholder="Min" value="${state.smin == null ? '' : fmt(state.smin)}" aria-label="Minimum size">` +
        '<span class="dash">–</span>' +
        `<input id="pSmax" type="number" inputmode="decimal" min="0" step="0.1" placeholder="Max" value="${state.smax == null ? '' : fmt(state.smax)}" aria-label="Maximum size">` +
        '</div>' +
        '<div class="presets">' +
        presets
          .map((p) => `<button type="button" data-lo="${p[1] ?? ''}" data-hi="${p[2] ?? ''}">${p[0]}</button>`)
          .join('') +
        '</div>' +
        '<div style="font-size:11.5px;color:var(--dim)">Sizes are in inches; multi-size entries match if any size is in range.</div>' +
        '</div>'
      );
    }

    if (kind === 'mfr') {
      const map = counts('mfr', (m) => m.manufacturer);
      return (
        '<div class="pfilter"><input id="pMfrSearch" type="text" placeholder="Filter manufacturers" autocomplete="off"></div>' +
        '<div class="pbody" id="pMfrList">' +
        MFRS.map((m) => optionHTML('mfr', m, m, map[m] ?? 0, state.mfrs.has(m))).join('') +
        '</div>'
      );
    }

    if (kind === 'hdr') {
      const map = counts('hdr', (m) => (m.hdr ? 'Yes' : 'No'));
      return (
        '<div class="pbody">' +
        optionHTML('hdr', 'Yes', 'HDR supported', map['Yes'] ?? 0, state.hdr.has('Yes')) +
        optionHTML('hdr', 'No', 'SDR only', map['No'] ?? 0, state.hdr.has('No')) +
        '</div>'
      );
    }

    if (kind === 'type') {
      const map = counts('type', (m) => m.type);
      return (
        '<div class="pbody">' +
        TYPES.map((t) => optionHTML('type', t, t, map[t] ?? 0, state.types.has(t))).join('') +
        '</div>'
      );
    }

    if (kind === 'panel') {
      const map = counts('panel', (m) => m.panelGroup);
      return (
        '<div class="pbody">' +
        PANELS.map((p) => optionHTML('panel', p, p, map[p] ?? 0, state.panels.has(p))).join('') +
        '</div>'
      );
    }

    if (kind === 'res') {
      const map = counts('res', (m) => m.resCategory);
      return (
        '<div class="pbody">' +
        RES.map((r) => optionHTML('res', r, r, map[r] ?? 0, state.res.has(r))).join('') +
        '</div>'
      );
    }

    return '';
  }

  function renderPanel(): void {
    document.querySelectorAll('.panel').forEach((panel) => panel.remove());
    if (!openKind) return;

    const host = document.querySelector(`.fbtn[data-kind="${openKind}"]`)!.parentNode as HTMLElement;
    const panel = document.createElement('div');
    panel.className = 'panel' + (openKind === 'mfr' || openKind === 'size' ? ' wide' : '');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', `${panelTitle(openKind)} filter`);
    panel.innerHTML =
      `<div class="phead"><span>${panelTitle(openKind)}</span>` +
      `<button type="button" data-pclear="${openKind}">Clear</button></div>` +
      panelBody(openKind);
    host.appendChild(panel);

    const search = panel.querySelector('#pMfrSearch') as HTMLInputElement | null;
    if (search) {
      search.addEventListener('input', () => {
        const q = search.value.toLowerCase();
        panel.querySelectorAll<HTMLElement>('#pMfrList .opt').forEach((opt) => {
          opt.style.display = opt.textContent!.toLowerCase().includes(q) ? '' : 'none';
        });
      });
      search.focus();
    }

    const smin = panel.querySelector('#pSmin') as HTMLInputElement | null;
    const smax = panel.querySelector('#pSmax') as HTMLInputElement | null;
    if (smin && smax) {
      smin.addEventListener('input', () => {
        state.smin = smin.value === '' || Number.isNaN(parseFloat(smin.value)) ? null : parseFloat(smin.value);
        state.sizeLabel = null;
        render();
      });
      smax.addEventListener('input', () => {
        state.smax = smax.value === '' || Number.isNaN(parseFloat(smax.value)) ? null : parseFloat(smax.value);
        state.sizeLabel = null;
        render();
      });
    }
  }

  function refreshOpenPanel(): void {
    const panel = document.querySelector('.panel');
    if (!panel) return;

    const keys: Record<string, (m: Monitor) => string> = {
      type: (m) => m.type,
      mfr: (m) => m.manufacturer,
      panel: (m) => m.panelGroup,
      res: (m) => m.resCategory,
      hdr: (m) => (m.hdr ? 'Yes' : 'No'),
    };
    const maps: Record<string, Record<string, number>> = {};

    panel.querySelectorAll<HTMLInputElement>('input[data-facet]').forEach((input) => {
      const facet = input.dataset.facet!;
      if (!maps[facet]) maps[facet] = counts(facet, keys[facet]);
      const count = maps[facet][input.dataset.value!] ?? 0;
      const option = input.closest('.opt') as HTMLElement;
      option.querySelector('.ct')!.textContent = String(count);
      input.checked = state[FACET_SET[facet]].has(input.dataset.value!);
      option.classList.toggle('is-zero', count === 0 && !input.checked);
    });

    const smin = panel.querySelector('#pSmin') as HTMLInputElement | null;
    const smax = panel.querySelector('#pSmax') as HTMLInputElement | null;
    if (smin && document.activeElement !== smin) smin.value = state.smin == null ? '' : fmt(state.smin);
    if (smax && document.activeElement !== smax) smax.value = state.smax == null ? '' : fmt(state.smax);
  }

  function closePanel(): void {
    openKind = null;
    renderPanel();
    updateFilters();
  }

  /* ---------------- filter buttons ---------------- */

  function filterMeta(): Record<string, number> {
    return {
      type: state.types.size,
      mfr: state.mfrs.size,
      panel: state.panels.size,
      res: state.res.size,
      size: state.smin != null || state.smax != null ? 1 : 0,
      hdr: state.hdr.size,
    };
  }

  function updateFilters(): void {
    const meta = filterMeta();
    document.querySelectorAll<HTMLElement>('.fbtn').forEach((button) => {
      const count = meta[button.dataset.kind!] ?? 0;
      button.classList.toggle('on', count > 0);
      const badge = button.querySelector('.n')!;
      badge.textContent = String(count);
      badge.classList.toggle('zero', count === 0);
      button.setAttribute('aria-expanded', String(openKind === button.dataset.kind));
    });

    const active = Object.values(meta).reduce((sum, n) => sum + n, 0) + (state.q ? 1 : 0);
    $('filterSummary').textContent = active ? `${active} filter${active > 1 ? 's' : ''} active` : '';
  }

  /* ---------------- chips ---------------- */

  function chipsHTML(): string {
    const out: string[] = [];

    function add(facet: string, value: string, label: string): void {
      out.push(
        `<span class="chip"><em>${label}</em> ${esc(value)}` +
          `<button type="button" data-remove="${facet}" data-value="${esc(value)}" aria-label="Remove filter">×</button></span>`,
      );
    }

    state.types.forEach((value) => add('type', value, 'Type'));
    state.mfrs.forEach((value) => add('mfr', value, 'Mfr'));
    state.panels.forEach((value) => add('panel', value, 'Panel'));
    state.res.forEach((value) => add('res', value, 'Res'));
    state.hdr.forEach((value) => add('hdr', value, 'HDR'));

    if (state.smin != null || state.smax != null) {
      const range = state.sizeLabel
        ? state.sizeLabel
        : state.smin == null
          ? `≤ ${fmt(state.smax!)}`
          : state.smax == null
            ? `≥ ${fmt(state.smin)}`
            : `${fmt(state.smin)}–${fmt(state.smax)}`;
      out.push(
        `<span class="chip"><em>Size</em> ${range}` +
          '<button type="button" data-remove="size" data-value="" aria-label="Remove size filter">×</button></span>',
      );
    }

    if (state.q) {
      out.push(
        `<span class="chip"><em>Search</em> “${esc(state.q)}”` +
          '<button type="button" data-remove="q" data-value="" aria-label="Remove search">×</button></span>',
      );
    }

    if (!out.length) return '';
    out.push('<button type="button" class="clear" id="clearAll">Clear all</button>');
    return out.join('');
  }

  function updateChips(): void {
    const el = $('chips');
    const html = chipsHTML();
    el.innerHTML = html;
    el.classList.toggle('has', Boolean(html));
  }

  /* ---------------- table ---------------- */

  function vrrBar(m: Monitor): string {
    const scale = 600;
    const lo = (Math.min(scale, Math.max(0, m.vrrMin)) / scale) * 100;
    const hi = (Math.min(scale, Math.max(0, m.vrrMax)) / scale) * 100;
    const width = Math.max(2, hi - lo);
    return (
      `<div class="vrrbar"><i class="${m.vrrMax > 400 ? 'hi' : ''}" ` +
      `style="left:${lo.toFixed(2)}%;width:${width.toFixed(2)}%"></i></div>`
    );
  }

  function render(): void {
    const list = sorted(monitors.filter((m) => matches(m, null)));

    $('shown').textContent = list.length.toLocaleString();
    $('total').textContent = monitors.length.toLocaleString();

    $('rows').innerHTML = list
      .map((m) => {
        const size = m.sizes.map(fmt).join(' / ');
        return (
          '<tr>' +
          `<td><span class="type ${TYPE_CLASS[m.type] ?? 'native'}"><i></i>${esc(m.type)}</span></td>` +
          `<td class="mfr" title="${esc(m.manufacturer)}">${esc(m.manufacturer)}</td>` +
          `<td class="model" title="${esc(m.model)}">${esc(m.model)}</td>` +
          `<td class="r">${size}″</td>` +
          `<td>${esc(m.panelGroup)}</td>` +
          `<td title="${esc(m.resolution)}">${m.width}×${m.height}</td>` +
          `<td><span class="vrr">${esc(m.vrr)}</span>${vrrBar(m)}</td>` +
          `<td>${m.hdr ? '<span class="hdr-tag">HDR</span>' : '<span class="dash">—</span>'}</td>` +
          `<td>${m.overdrive ? 'Yes' : '<span class="dash">—</span>'}</td>` +
          `<td>${esc(m.input)}</td>` +
          `<td>${m.driver === '—' || m.driver === 'N/A' ? '<span class="dash">—</span>' : esc(m.driver)}</td>` +
          '</tr>'
        );
      })
      .join('');

    $('empty').hidden = list.length > 0;

    document.querySelectorAll<HTMLElement>('thead th').forEach((th) => {
      const active = th.dataset.key === state.sort;
      th.setAttribute('aria-sort', active ? (state.dir === 1 ? 'ascending' : 'descending') : 'none');
      th.querySelector('.ar')!.textContent = active ? (state.dir === 1 ? '▲' : '▼') : '▲';
    });

    updateFilters();
    updateChips();
    if (openKind) refreshOpenPanel();
    saveHash();
  }

  /* ---------------- hash ---------------- */

  let hashTimer: number | undefined;

  function saveHash(): void {
    window.clearTimeout(hashTimer);
    hashTimer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (state.q) params.set('q', state.q);
      if (state.types.size) params.set('type', Array.from(state.types).join('|'));
      if (state.mfrs.size) params.set('mfr', Array.from(state.mfrs).join('|'));
      if (state.panels.size) params.set('panel', Array.from(state.panels).join('|'));
      if (state.res.size) params.set('res', Array.from(state.res).join('|'));
      if (state.hdr.size) params.set('hdr', Array.from(state.hdr).join('|'));
      if (state.smin != null) params.set('smin', String(state.smin));
      if (state.smax != null) params.set('smax', String(state.smax));
      if (state.sizeLabel) params.set('sl', state.sizeLabel);
      if (state.sort !== 'mfr' || state.dir !== 1) {
        params.set('sort', state.sort);
        params.set('dir', String(state.dir));
      }
      const hash = params.toString();
      try {
        history.replaceState(null, '', location.pathname + location.search + (hash ? `#${hash}` : ''));
      } catch {
        /* file:// or restricted environments */
      }
    }, 120);
  }

  function loadHash(): void {
    const hash = location.hash.replace(/^#/, '');
    if (!hash) return;
    const params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q')!;

    const facetParams: Array<[string, keyof State]> = [
      ['type', 'types'],
      ['mfr', 'mfrs'],
      ['panel', 'panels'],
      ['res', 'res'],
      ['hdr', 'hdr'],
    ];
    for (const [param, key] of facetParams) {
      const value = params.get(param);
      if (!value) continue;
      const set = state[key] as Set<string>;
      value.split('|').forEach((entry) => set.add(entry));
    }

    if (params.get('smin')) state.smin = parseFloat(params.get('smin')!);
    if (params.get('smax')) state.smax = parseFloat(params.get('smax')!);
    if (params.get('sl')) state.sizeLabel = params.get('sl');
    if (params.get('sort')) state.sort = params.get('sort')!;
    if (params.get('dir')) state.dir = params.get('dir') === '-1' ? -1 : 1;
  }

  /* ---------------- csv ---------------- */

  function exportCsv(): void {
    const list = sorted(monitors.filter((m) => matches(m, null)));
    const head = [
      'Type',
      'Manufacturer',
      'Model',
      'Size (in)',
      'Panel',
      'Resolution',
      'VRR Range',
      'HDR',
      'Overdrive',
      'VRR Input',
      'Driver',
    ];
    const cell = (value: string): string =>
      /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

    const lines = [head.join(',')];
    for (const m of list) {
      lines.push(
        [
          m.type,
          m.manufacturer,
          m.model,
          m.sizes.map(fmt).join(' / '),
          m.panelGroup,
          `${m.width}x${m.height}`,
          m.vrr,
          m.hdr ? 'Yes' : 'No',
          m.overdrive ? 'Yes' : 'No',
          m.input,
          m.driver,
        ]
          .map((value) => cell(String(value)))
          .join(','),
      );
    }

    const blob = new Blob([`\ufeff${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = `nvidia-gsync-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(anchor.href);
      anchor.remove();
    }, 0);
  }

  /* ---------------- events ---------------- */

  function reset(): void {
    state.q = '';
    state.types.clear();
    state.mfrs.clear();
    state.panels.clear();
    state.res.clear();
    state.hdr.clear();
    state.smin = null;
    state.smax = null;
    state.sizeLabel = null;
    state.sort = 'mfr';
    state.dir = 1;
    ($('q') as HTMLInputElement).value = '';
    openKind = null;
    renderPanel();
    render();
  }

  $('filters').addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('.fbtn');
    if (!button) return;
    const kind = button.dataset.kind!;
    openKind = openKind === kind ? null : kind;
    renderPanel();
    updateFilters();
  });

  document.addEventListener('click', (event) => {
    if (!openKind) return;
    if ((event.target as HTMLElement).closest('.filter')) return;
    closePanel();
  });

  document.addEventListener('click', (event) => {
    const preset = (event.target as HTMLElement).closest<HTMLElement>('.presets button');
    if (!preset) return;
    state.smin = preset.dataset.lo === '' ? null : parseFloat(preset.dataset.lo!);
    state.smax = preset.dataset.hi === '' ? null : parseFloat(preset.dataset.hi!);
    state.sizeLabel = preset.textContent?.trim() ?? null;
    render();
  });

  document.addEventListener('change', (event) => {
    const input = (event.target as HTMLElement).closest<HTMLInputElement>('input[data-facet]');
    if (!input) return;
    const set = state[FACET_SET[input.dataset.facet!]];
    if (input.checked) set.add(input.dataset.value!);
    else set.delete(input.dataset.value!);
    render();
  });

  document.addEventListener('click', (event) => {
    const clear = (event.target as HTMLElement).closest<HTMLElement>('[data-pclear]');
    if (!clear) return;
    const kind = clear.dataset.pclear!;
    if (kind === 'size') {
      state.smin = null;
      state.smax = null;
      state.sizeLabel = null;
    } else {
      state[FACET_SET[kind]].clear();
    }
    render();
  });

  $('chips').addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target.id === 'clearAll') {
      reset();
      return;
    }
    const button = target.closest<HTMLElement>('button[data-remove]');
    if (!button) return;
    const facet = button.dataset.remove!;
    if (facet === 'size') {
      state.smin = null;
      state.smax = null;
      state.sizeLabel = null;
    } else if (facet === 'q') {
      state.q = '';
      ($('q') as HTMLInputElement).value = '';
    } else {
      state[FACET_SET[facet]].delete(button.dataset.value!);
    }
    render();
  });

  $('q').addEventListener('input', (event) => {
    state.q = (event.target as HTMLInputElement).value.trim().toLowerCase();
    render();
  });

  document.querySelector('thead')!.addEventListener('click', (event) => {
    const th = (event.target as HTMLElement).closest<HTMLElement>('th[data-key]');
    if (!th) return;
    const key = th.dataset.key!;
    if (state.sort === key) state.dir = -state.dir;
    else {
      state.sort = key;
      state.dir = key === 'size' || key === 'vmax' || key === 'res' ? -1 : 1;
    }
    render();
  });

  $('resetBtn').addEventListener('click', reset);
  $('emptyReset').addEventListener('click', reset);
  $('csvBtn').addEventListener('click', exportCsv);

  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && document.activeElement?.tagName !== 'INPUT') {
      event.preventDefault();
      $('q').focus();
    }
    if (event.key === 'Escape' && openKind) closePanel();
  });

  loadHash();
  ($('q') as HTMLInputElement).value = state.q;
  render();
}
