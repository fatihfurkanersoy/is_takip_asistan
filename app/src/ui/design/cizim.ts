// Simgeler, marka işareti ve işlemci çizimi. İlk blok onaylanan tasarımdan geldiği gibidir.
const rep = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');
/** Aynı parçayı ortadaki göbeğin çevresine `n` kez dizer: türbin kanadı, pervane, yıldız motorun silindiri. */
const around = (n: number, d: string) => rep(n, (i) => `<path transform="rotate(${(360 / n) * i} 12 12)" d="${d}"/>`);

export const PATHS = {
  down: '<path d="M12 3v17m-6-6 6 6 6-6"/>', up: '<path d="M12 21V4m-6 6 6-6 6 6"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
  steps: '<path d="M9 6h12M9 13h12M9 20h12M2 5l2 2 3-4M2 12l2 2 3-4M3 20h2"/>',
  mark: '<path d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5-7 5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  layers: '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4M8 14h2m4 0h2M8 17h2"/>',
  search: '<circle cx="10.6" cy="10.6" r="7.4"/><path d="m16 16 5 5"/>',
  plus: '<path d="M12 4v16M4 12h16"/>', x: '<path d="m6 6 12 12M6 18 18 6"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>', out: '<path d="M6 18 18 6M7 6h11v11"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>',
  check: '<path stroke-width="2.35" d="m4.5 12.4 4.7 4.7L20 6.6"/>',
  target: '<circle cx="12" cy="12" r="7.6"/><circle cx="12" cy="12" r="2.7"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>',
  spark: '<path d="M9.5 4.5C10.8 11.5 11 12 18 13.5 11.2 15 10.9 15.4 9.5 22 8 15.3 7.6 14.9 1 13.5 7.8 12 8.1 11.5 9.5 4.5Zm9-3v6m-3-3h6M19 17v4m-2-2h4"/>',
  flag: '<path d="M5 22V4c6-5 9 4 15-1v11c-6 5-9-4-15 1"/>',
  chip: '<rect x="5" y="5" width="14" height="14" rx="2.3"/><rect x="9" y="9" width="6" height="6" rx=".8"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  battery: '<rect x="2" y="6" width="17.5" height="12" rx="2.5"/><path d="M22 10v4M11.3 8.5 8.5 12h4l-2.8 3.5"/>',
  radio: '<circle cx="12" cy="11" r="1.8"/><path d="M7.8 6.7a6 6 0 0 0 0 8.6M16.2 6.7a6 6 0 0 1 0 8.6M5 4a10 10 0 0 0 0 14m14-14a10 10 0 0 1 0 14M12 13v9"/>',
  wave: '<path d="M2 12h4l3-9 5 18 3.5-12 2 3H22"/>',
  gauge: '<path d="M3.3 18a10 10 0 1 1 17.4 0H3.3Z"/><path d="m12 14 4-5m-4-3v1M6.5 9l.8.8M5 13h1m12 0h1"/><circle cx="12" cy="14" r="1"/>',
  plug: '<path d="M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0V8Zm7 10v4M3 8h18M9 12h6"/>',
  caution: '<path d="M10.3 4.2 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0ZM12 9.5v4.6m0 3.2v.1"/>',
  bell: '<path d="M4 18h16c-5-4 1-14-8-14S9 14 4 18Zm6 3h4M12 4V2"/>',
  wait: '<path d="M5 3h14M5 21h14M7 3v4c0 4 10 6 10 10v4M7 21v-4c0-4 10-6 10-10V3"/>',
  back: '<path d="m10 5-7 7 7 7M3 12h18"/>', edit: '<path d="m4 16-1 5 5-1L21 7l-4-4zm10-10 4 4"/>',
  git: '<path d="m12 21 9.5-7.1L18.7 3 16 10H8L5.3 3 2.5 13.9zM8 10l4 11 4-11"/>',
  chat: '<path d="M21 11a9 9 0 0 1-13 8l-5 2 1.1-5.4A9 9 0 1 1 21 11Z"/><path d="M8 10h8m-8 4h5"/>',

  // Tasarımda olmayan ekranlar için, aynı çizgi diliyle eklenenler.
  gear: '<circle cx="12" cy="12" r="3.1"/><path d="M19.6 14.6a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.2a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.8-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7h-.2a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1v-.2a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.2a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.4 1Z"/>',
  moon: '<path d="M20.6 14.3A8.8 8.8 0 1 1 9.7 3.4a7.1 7.1 0 0 0 10.9 10.9Z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/>',
  dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.6"/>',
  undo: '<path d="M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 12h-3"/>',
  history: '<path d="M3.5 9A9 9 0 1 1 3 12.5M3 4v5h5M12 7.5V12l3.2 2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.3 2"/>',
  cup: '<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10.5h1.4a2.6 2.6 0 0 1 0 5.2H17M8.3 3v2.6M12.7 3v2.6"/>',
  chart: '<path d="M2.5 21h19M5 21v-8h3.6v8M10.2 21V4h3.6v17M15.4 21V9.5H19V21"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2.4"/><path d="M16 8V5.4A2.4 2.4 0 0 0 13.6 3H5.4A2.4 2.4 0 0 0 3 5.4v8.2A2.4 2.4 0 0 0 5.4 16H8"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.3-3.3a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.3 3.3a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3"/>',
  pin: '<path d="M12 21s7-6.2 7-11.4a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.6" r="2.4"/>',
  box: '<path d="M3 4h18v5H3zM5 9v11h14V9M10 13h4"/>',
  repeat: '<path d="M17 2.5 20.5 6 17 9.5M3.5 11V9a3 3 0 0 1 3-3h14M7 21.5 3.5 18 7 14.5M20.5 13v2a3 3 0 0 1-3 3h-14"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16"/>',
  screen: '<rect x="2" y="4" width="20" height="13" rx="2.3"/><path d="M8 21h8m-4-4v4"/>',
  home: '<path d="m3 11 9-8 9 8M5.5 9v11h13V9M10 20v-6h4v6"/>',
  car: '<path d="M4 16v-4l2-6h12l2 6v4zM4 12h16M4 16v3m16-3v3M7.5 14h.01m9 0h.01"/>',
  book: '<path d="M12 6c-2-2-5-2-9-2v15c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2Zm0 0v15"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 10-13h-7z"/>',
  person: '<circle cx="12" cy="7.8" r="4"/><path d="M4.6 21c0-4.5 3-7.1 7.4-7.1s7.4 2.6 7.4 7.1"/>',
  people: '<circle cx="9" cy="8" r="3.7"/><path d="M2.4 20.5c0-4.1 2.6-6.5 6.6-6.5s6.6 2.4 6.6 6.5M15.6 4.6a3.7 3.7 0 0 1 0 6.8M18.2 14.6c2.2.9 3.4 3 3.4 5.9"/>',
  nobody: '<circle cx="9.6" cy="8" r="3.9"/><path d="M2.6 21c0-4.4 2.7-6.9 7-6.9s7 2.5 7 6.9M17 10.5h5"/>',
  eye: '<path d="M2 12c2.4-4.4 5.7-6.6 10-6.6s7.6 2.2 10 6.6c-2.4 4.4-5.7 6.6-10 6.6S4.4 16.4 2 12Z"/><circle cx="12" cy="12" r="2.9"/>',
  tune: '<path d="M2.5 7.5H12m5.2 0h4.3M2.5 16.5h4.3m5.2 0h9.5"/><circle cx="14.6" cy="7.5" r="2.6"/><circle cx="9.4" cy="16.5" r="2.6"/>',
  refresh: '<path d="M20.4 10.6A8.6 8.6 0 0 0 4.9 7.4L3 9.6M3.6 13.4a8.6 8.6 0 0 0 15.5 3.2l1.9-2.2M3 4.4v5.2h5.2M21 19.6v-5.2h-5.2"/>',
  span: '<path d="M2.5 12h19M6.8 7.7 2.5 12l4.3 4.3M17.2 7.7l4.3 4.3-4.3 4.3"/>',
  clip: '<path d="m20.5 11.3-8.6 8.6a5.4 5.4 0 0 1-7.6-7.6l9-9a3.6 3.6 0 0 1 5.1 5.1l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.2-8.2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.6"/><circle cx="8.6" cy="9.4" r="1.7"/><path d="m3.6 17.6 5-4.6 3.6 3.2 3.8-4.2 4.6 4.6"/>',
  zoom: '<circle cx="10.6" cy="10.6" r="7.4"/><path d="m16 16 5 5M10.6 7.6v6M7.6 10.6h6"/>',
  frame: '<path d="M3 8.5V5a2 2 0 0 1 2-2h3.5M15.5 3H19a2 2 0 0 1 2 2v3.5M21 15.5V19a2 2 0 0 1-2 2h-3.5M8.5 21H5a2 2 0 0 1-2-2v-3.5"/>',
  fold: '<path d="m6 9.5 6 6 6-6"/>', minus: '<path d="M4 12h16"/>',

  // Motorlar
  turbine: `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2.3"/>${around(8, 'M12 9.1q.6-4 6.2-4.5')}`,
  jet: '<rect x="2" y="6" width="3.5" height="14" rx="1.7"/><path d="M5.5 7h6.8c1.3 0 2.2.7 2.5 2l.9 4-.9 4c-.3 1.3-1.2 2-2.5 2H5.5M15.3 10.3l3.9.7v4l-3.9.7M19.2 11.7 22 13l-2.8 1.3M8 7l2-4h9.5M9.8 7v12"/>',
  piston: '<rect x="5" y="2.5" width="14" height="9" rx="1.8"/><path d="M5 5.5h14M5 8.3h14M10.4 11.5l-.8 4.8m4-4.8.8 4.8"/><circle cx="12" cy="18.7" r="3.2"/>',
  engine: '<path d="M6 10h2.5L11 7.5h4.5L18 11h1.5V9H22v9h-2.5v-2H18v2.5h-7.5L8 16H6ZM2.5 10v6M2.5 13H6M10 4h6.5M13.2 4v3.5"/>',
  radial: `<circle cx="12" cy="12" r="3.2"/>${around(5, 'M9.9 7.9V3.2Q9.9 2 11.1 2h1.8q1.2 0 1.2 1.2v4.7M9.9 5h4.2')}`,
  propeller: `${around(3, 'M11.6 9.7C10 7.7 9.7 4.6 10.9 1.7c2 .3 3.3 1.9 3.3 4.1 0 1.5-.6 2.9-1.7 3.9')}<circle cx="12" cy="12" r="2.3"/>`,
  turbo: '<path d="M21 3.5H10.8A8.7 8.7 0 1 0 18.9 9H21Z"/><circle cx="10.8" cy="12.2" r="3.7"/><path d="M10.8 12.2h.01" stroke-width="2.6"/>',
  injector: '<path d="M9 2.5h6v4H9zM8 6.5h8V12l-2 2.2v3h-4v-3L8 12zM16 9h3.5V6M12 20v2M8.3 19.5 7 22m8.7-2.5L17 22"/>',
  sparkplug: '<path d="M11 2h2v3h-2zM9.8 5h4.4l.8 6H9zM7.5 11h9v3.5h-9zM9 14.5v4h6v-4M9 16.5h6M12 18.5v1M15 18.5V22h-3.5"/>',
  flame: '<path d="M12.5 2c.4 4.2 5.9 6.2 5.9 12.2a6.4 6.4 0 0 1-12.8 0c0-2.7 1.3-4.5 2.8-5.7.2 1.8 1 2.9 2 3.5-.6-3.7 0-7.2 2.1-10Z"/><path d="M12 20.5c-1.7 0-2.7-1.2-2.7-2.7 0-1.7 1.3-2.5 2.7-4.1 1.4 1.6 2.7 2.4 2.7 4.1 0 1.5-1 2.7-2.7 2.7Z"/>',
  fuel: '<path d="M12 2.3c4.2 4.9 6.7 8.2 6.7 12a6.7 6.7 0 0 1-13.4 0c0-3.8 2.5-7.1 6.7-12Z"/><path d="M8.9 14.7a3.2 3.2 0 0 0 3.1 3.2"/>',
  heat: '<path d="M14.5 13.7V5a2.6 2.6 0 0 0-5.2 0v8.7a4.7 4.7 0 1 0 5.2 0Z"/><path d="M11.9 9v8.5M17.5 5H20M17.5 8.5H20M17.5 12H20"/>',
  plane: '<path d="M12 2c1.1 0 1.8 1.3 1.8 3v4.3l7.7 4.7v2.3L13.8 14v4.2l2.4 1.8v2L12 20.9 7.8 22v-2l2.4-1.8V14l-7.7 2.3V14l7.7-4.7V5c0-1.7.7-3 1.8-3Z"/>',

  // İşlemciler ve kartlar
  cores: '<rect x="4.5" y="4.5" width="15" height="15" rx="2.3"/><path d="M8.5 2v2.5M12 2v2.5M15.5 2v2.5M8.5 19.5V22M12 19.5V22M15.5 19.5V22M2 8.5h2.5M2 12h2.5M2 15.5h2.5M19.5 8.5H22M19.5 12H22M19.5 15.5H22"/><path fill="currentColor" stroke="none" d="M8 8h3.2v3.2H8zM12.8 8H16v3.2h-3.2zM8 12.8h3.2V16H8zM12.8 12.8H16V16h-3.2z"/>',
  family: '<rect x="9" y="9" width="10.5" height="10.5" rx="2"/><path d="M12.7 12.7h3.1v3.1h-3.1zM12.5 19.5V22M16 19.5V22M19.5 12.5H22M19.5 16H22M9 14.5H6.5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2V9M8 4.5V2M11.5 4.5V2M4.5 8H2M4.5 11.5H2"/>',
  mcu: '<rect x="7" y="2" width="10" height="20" rx="1.8"/><path d="M10.2 2a1.8 1.8 0 0 0 3.6 0M3 6.5h4M3 10.2h4M3 13.8h4M3 17.5h4M17 6.5h4M17 10.2h4M17 13.8h4M17 17.5h4"/>',
  fpga: '<rect x="3" y="3" width="18" height="18" rx="2.6"/><path stroke-width="2.5" d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  board: '<rect x="2.5" y="3.5" width="19" height="17" rx="2.4"/><rect x="6" y="7.5" width="6.5" height="6.5" rx="1"/><path d="M12.5 9.2H18M12.5 12.3h3v4.2H18M9.2 14v2.7"/>',
} as const;
export type IconName = keyof typeof PATHS;

export const LOGO = '<svg viewBox="0 0 40 32" aria-hidden="true"><path d="M1 24h8L20 5h-4c-2.6 0-4.8 1.2-6.2 3.6Z" fill="currentColor"/><path fill="currentColor" opacity=".62" d="M14.8 14 20 5l11 19h-6c-2.4 0-4.4-1.1-5.6-3.2Z"/><path d="m25 24 9-15h6l-7.3 12.3A5.7 5.7 0 0 1 28 24Z" fill="currentColor"/></svg>';

/** Çizimin kendi tonu yalnız parlaklığını verir, renk bulunduğu başlığın `--wash` değerinden gelir. */
function chipTone(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  const n = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 255;
  const edge = n < 0.62 ? 'light-dark(#26364d,#090f1b)' : 'light-dark(#ffffff,#f4f9ff)';
  const percent = Math.min(98, Math.round(100 * (n < 0.62 ? n / 0.62 : (1 - n) / 0.38)));
  return `color-mix(in srgb,var(--wash) ${percent}%,${edge})`;
}
/** İzometrik işlemci. `id` aynı sayfadaki renk geçişlerinin karışmasını önler. */
export function art(id: string) {
  const url = (n: string) => `url(#${id}${n})`;
  const grad = (n: string, c: string[]) =>
    `<linearGradient id="${id + n}" x2="1" y2="0.85">${c.map((v, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${v}"/>`).join('')}</linearGradient>`;
  const plane = (y: number, inner: string) => `<g transform="matrix(.92 .46 -.92 .46 164 ${y})">${inner}</g>`;
  const plate = (y: number, w: number, d: number, col: string, edge: string, side: string) =>
    `<path d="M${164 - w * 0.92} ${y}v${d}l${w * 0.92} ${w * 0.46} ${w * 0.92} ${-w * 0.46}v-${d}Z" fill="${side}" stroke="${edge}" stroke-width=".65" stroke-linejoin="round"/><path d="M164 ${y + w * 0.46}v${d}" stroke="${edge}"/>` +
    plane(y, `<rect x="${-w / 2}" y="${-w / 2}" width="${w}" height="${w}" rx="4" fill="${col}" stroke="${edge}" stroke-width="1.2"/>`);
  const wire = rep(4, (j) => `<g transform="rotate(${90 * j})">${rep(13, (i) => {
    const y = (i - 6) * 7.5, z = (i - 6) * 11.5, x = 71 + ((i * 13 + 7 * j) % 6) * 8;
    return `<path d="M42 ${y}H${x}l${Math.abs(z - y)} ${z - y}H${x + 46 + (i % 3) * 20}" stroke="${(i + j) % 4 ? '#54bfaf' : '#97f6d4'}" stroke-opacity="${0.22 + (i % 4) * 0.109}" fill="none" stroke-width="1"/><circle cx="${x + 46 + (i % 3) * 20}" cy="${z}" r="1.7" fill="#79dfc0" opacity=".76"/>`;
  })}</g>`);
  const pins = rep(14, (i) => `<g transform="translate(${(i - 6.5) * 5.95} ${(i - 6.5) * 2.975})"><path d="M118 121l-6 3v7l-6 3" fill="none" stroke="#071f20" stroke-width="5"/><path d="M118 120l-7 3.5v7l-6 3" fill="none" stroke="${url('pin')}" stroke-width="3.3" stroke-linejoin="round"/><path d="M118 119l-7 3.5" stroke="#adf7da" stroke-width="1.4"/></g>`);
  return `<svg viewBox="0 0 328 232" fill="none" aria-hidden="true">
<defs>
${grad('base', ['#142e30', '#245352', '#0a2225'])}${grad('edge', ['#4caa94', '#1c514f', '#306863'])}
${grad('pin', ['#bfffe6', '#588e84', '#b2f8de'])}${grad('top', ['#275852', '#163a38', '#102728'])}
${grad('lip', ['#347167', '#112e30', '#224a46'])}${grad('die', ['#4d9b83', '#29695d', '#193f3b'])}
<filter id="${id}glow" x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>
${plane(143, wire)}
${plate(142, 147, 6, '#0c2a2c', '#32675f', '#0b2225')}
${plate(132, 148, 4, url('base'), '#589c8a', '#123633')}
${plane(132, wire)}
${plane(132, rep(4, (i) => `<g transform="rotate(${i * 90})"><circle cx="63" cy="63" r="4" fill="#122625" stroke="#70b3a0" stroke-width="1.5"/><path d="M60 63h6M63 60v6" stroke="#498476"/></g>`))}
${plane(116, `<rect x="-56" y="-56" width="112" height="112" rx="5" fill="#60ffbe" opacity=".38" filter="${url('glow')}"/>`)}
${plate(107, 109, 5, '#194842', '#79efc6', '#31876e')}
${plate(97, 103, 16, url('top'), '#72b49f', url('lip'))}
${pins}<g transform="translate(328 0) scale(-1 1)">${pins}</g>
${plane(97, `<rect x="-48" y="-48" width="96" height="96" rx="4" stroke="#386b60" fill="none"/><circle cx="-41" cy="41" r="2.5" fill="#9ef2cd"/>
${rep(4, (i) => `<g transform="rotate(${90 * i})">${rep(9, (j) => `<path d="M${-31 + j * 7.8} 38v6" stroke="#73c8a3" opacity=".52"/><path d="M${-30 + j * 7.8} 30v4l2 2" stroke="#50bf9b" opacity=".45"/>`)}</g>`)}
<rect x="-36" y="-36" width="72" height="72" rx="5" fill="#65efae" opacity=".33" filter="${url('glow')}"/>`)}
${plate(89, 66, 5, url('die'), '#93efc3', '#265f51')}
${plane(89, `<rect x="-29" y="-29" width="58" height="58" rx="3" stroke="#9bffcd" stroke-opacity=".52"/><path d="m-23 17 12-34h8L-15 17zm13 0L2-17h8L-2 17zm13 0 12-34h8L11 17z" fill="#a1ffd7"/><path d="m-23 17 12-34h8L-15 17zm13 0L2-17h8L-2 17zm13 0 12-34h8L11 17z" fill="#7dffd0" filter="${url('glow')}"/>`)}
<g stroke="#8deac2" stroke-width=".85" opacity=".6"><path d="M26 84h10m-5-5v10m239 78h10m-5-5v10M231 32h8m-4-4v8M66 184h8m-4-4v8"/></g>
</svg>`.replace(/#[0-9a-f]{6}\b/gi, chipTone);
}
