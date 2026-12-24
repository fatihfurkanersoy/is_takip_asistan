// GitLab’ın yeni iş formu. Asistan formu göndermez, iş açmaz; kullanıcı tarayıcıda bakıp kendisi gönderir.
import { clean } from './text.ts';

/** GitLab’ın başlık sınırı. */
export const TITLE_MAX = 255;

/**
 * Bağlı projenin yeni iş formu. Sunucunun taban yolu ve projenin alt grupları korunur.
 * Adrese yalnız kullanıcının gördüğü başlık girer: anahtar, günlük metni ve etiket girmez.
 * GitLab’ın belgelerinde etiketi önceden seçen bir adres yoktur, `issue[description]` de projenin şablonunun yerine geçer.
 */
export function issueFormUrl({ url, project }: { url: string; project: string }, title = ''): string {
  const path = project.split('/').map(encodeURIComponent).join('/'), name = clean(title, TITLE_MAX);
  return `${url}/${path}/-/issues/new${name && `?${encodeURIComponent('issue[title]')}=${encodeURIComponent(name)}`}`;
}
/** Panoya giden etiketler, GitLab’daki adlarıyla. */
export const labelText = (labels: (string | null)[]) => [...new Set(labels.filter(Boolean))].join(', ');
