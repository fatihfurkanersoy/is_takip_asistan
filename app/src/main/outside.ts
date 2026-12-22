// GitLab ve yapay zekâ istemcilerinin ortak parçaları: ağ kapısı, erişim anahtarı ve ağ hatasının nedeni.

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Anahtarın şifreli saklandığı yer. Kayıtlara ve yedeklere girmez. */
export interface Vault { save(secret: string): Promise<boolean>; load(): Promise<string | null>; clear(): Promise<void> }

/** Bir sunucunun erişim anahtarı. Yalnız verildiği sunucu için kullanılır. */
export class ServerKey {
  #vault: Vault;
  #held: { url: string; token: string } | null = null;

  constructor(vault: Vault) {
    this.#vault = vault;
  }
  async for(url: string): Promise<string | null> {
    if (this.#held?.url === url) return this.#held.token;
    // Bozulmuş ya da başka bilgisayardan taşınmış dosya anahtar sayılmaz.
    const saved = await this.#vault.load().then((x) => x && (JSON.parse(x) as { url: string; token: string })).catch(() => null);
    if (!saved || saved.url !== url) return null;
    this.#held = saved;
    return saved.token;
  }
  /** Saklanamazsa false döner, anahtar o zaman yalnız bu açılışta kullanılır. */
  keep(url: string, token: string): Promise<boolean> {
    this.#held = { url, token };
    return this.#vault.save(JSON.stringify(this.#held));
  }
  async clear() {
    this.#held = null;
    await this.#vault.clear();
  }
}
export const NOT_KEPT = 'Anahtar bu bilgisayarda saklanamadı, Asistan kapanınca yeniden istenir.';
/** HTTP başlığına konamayan metin anahtar olamaz. */
export const isToken = (text: string) => /^[\x21-\x7e]+$/.test(text);

/** Yanıt gelmediyse neden? Electron, izlenmeyen yönlendirmeyi de yanıt olarak değil hata olarak bildirir. */
export function failure(error: unknown): 'redirect' | 'certificate' | 'timeout' | 'network' {
  if (!(error instanceof Error)) return 'network';
  const cause = error.cause as { message?: string; code?: string } | undefined, text = `${error.message} ${cause?.message ?? ''} ${cause?.code ?? ''}`;
  return /redirect/i.test(text) ? 'redirect' : /CERT/i.test(text) ? 'certificate' : error.name === 'TimeoutError' ? 'timeout' : 'network';
}
export const BAD_CERTIFICATE = 'Sunucunun güvenlik sertifikası doğrulanamadı.';
