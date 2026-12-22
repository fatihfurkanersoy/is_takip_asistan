// Yapay zekâ sunucusunun adresi: bu bilgisayar (Ollama, LM Studio), yerel ağ ya da şirketin sunucusu.

const webUrl = (text: string) => {
  const u = URL.parse(text);
  return u && ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u : null;
};

/**
 * Yapıştırılan adresten denenecek kökler, en olasısı önce. Kullanıcının “/v1” gibi ayrıntıları bilmesi gerekmez.
 * Hepsi aynı sunucudadır. Adres anlaşılmazsa boş döner.
 */
export function aiRoots(text: string): string[] {
  const typed = text.trim(), bare = !/^[a-z][a-z\d+.-]*:\/\//i.test(typed);
  const u = typed ? webUrl(bare ? `${isLocalAddress(`http://${typed}`) ? 'http' : 'https'}://${typed}` : typed) : null;
  if (!u) return [];
  const parts = u.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models|embeddings|responses)$/, '').split('/').filter(Boolean);
  const roots: string[] = [];
  for (let n = parts.length; n >= 0; n--) {
    const root = [u.origin, ...parts.slice(0, n)].join('/'), last = parts[n - 1];
    roots.push(root, ...(last === 'v1' ? [] : [`${root}/v1`]), ...(last === 'v1' || last === 'api' ? [] : [`${root}/api`]));
  }
  return [...new Set(roots)];
}

/** Bu bilgisayar ya da yerel ağ. Şifresiz adres yalnız burada olağandır. */
export function isLocalAddress(text: string): boolean {
  const host = webUrl(text.trim())?.hostname.toLowerCase();
  if (!host) return false;
  if (host.startsWith('[')) return host === '[::1]' || /^\[(f[cd]|fe[89ab])/.test(host);
  if (/^\d+(\.\d+){3}$/.test(host)) {
    const [a, b] = host.split('.').map(Number) as [number, number];
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  }
  return host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || !host.includes('.');
}

/** Kayıtların gittiği yer: “Bu bilgisayarda” ya da sunucunun adı. */
export function aiPlace(url: string): string {
  const host = webUrl(url)?.hostname ?? '';
  return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i.test(host) ? 'Bu bilgisayarda' : host;
}
