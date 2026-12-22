# Kodla çalışmak

[Proje](../Docs/README.md) · [Kararlar](../Docs/Kararlar.md) · [Teknoloji kaydı](../Docs/Teknoloji.md)

Node.js 24 ya da yenisi gerekir, 26.15 ile denendi. Komutlar bu klasörde çalışır. İlk seferde `npm install` internet ister, uygulamanın kendisi istemez.

| Komut | İş |
|---|---|
| `npm start` | Derler ve açar. Kayıtlar `%APPDATA%\Asistan-gelistirme` içindedir, kurulu sürümün kayıtlarına dokunmaz. |
| `npm run ornek` | Örnek verilerle açar |
| `npm run dev` | Arayüz değişince anında yeniler, ana süreç değişince yeniden başlatır |
| `npm test` | Kurallar, veritabanı, GitLab ve yapay zekâ istemcileri (saniyeler sürer) |
| `npm run check` | Tür ve erişilebilirlik denetimi |
| `npm run test:e2e` | Gerçek pencerede kabul senaryoları, ekrana hiçbir şey açılmaz |
| `npm run test:paket` | Aynı senaryolar paketlenmiş programda |
| `npm run paket` | Kurulum dosyası ve taşınabilir sürüm, `dist/` içine |
| `npm run tasarim` | Stili ve bağımsız taslağı [onaylanan kaynaktan](../Docs/Tasarim/Kaynak/asistan.html) yeniden üretir |
| `npm run simge` | Program ve tepsi simgelerini, tasarım klasöründeki çizimleri yeniden üretir |

`npm run paket` “Can’t open output file” diye durursa virüs tarayıcı yeni yazılan dosyayı o an tutuyordur. Komutu yeniden çalıştır.

## Nerede ne var?

| Klasör | Sorumluluk |
|---|---|
| `src/core` | Ürünün kuralları. Ekran, dosya ve ağ bilmez. Bütün değişiklikler `commands.ts` üzerinden geçer. |
| `src/main` | Dosya, tepsi, hatırlatma ve ağ. Kayıtları yalnız `store.ts` yazar. |
| `src/preload` | Arayüzle ana süreç arasındaki tek kapı |
| `src/ui` | Svelte ekranları. `design/tasarim.css` üretilir, elle düzenlenmez. Uygulamaya özgü ekler `app.css` içindedir. |
| `test` | `core` ve `main` doğrudan, `e2e` gerçek pencerede. `sahte-gitlab.ts` ve `sahte-model.ts` sunucuların yerini tutar. |

## Bir değişiklik nasıl ilerler?

1. Arayüz bir komut gönderir: `{ type: 'task.plan', id, day }`.
2. `execute` komutu satır değişikliklerine çevirir ya da `Refusal` ile kullanıcıya açıklar.
3. `Store` değişikliği ve geçmiş satırını aynı işlemde diske yazar. Geri alma ve geçmişe dönme bu satırları kullanır.
4. Yeni hâl bütün pencerelere aynı anda gider.

GitLab ve yapay zekâdan gelen bilgi `Store.external` ile yazılır ve geçmişe girmez. Bu yol görev eklemez, görev bitirmez. İkisi de her zaman kullanıcının komutudur.

## Değiştirirken

- Yeni bir alan `model.ts` içindeki `TABLES` tablosuna, veritabanı adımı `database.ts` içindeki `MIGRATIONS` listesinin sonuna eklenir. Yayımlanan adım değiştirilmez.
- `src/main/gitlab.ts` yalnız GET bilir. Yazan bir istek eklenmez ([K08](../Docs/Kararlar.md)).
- Deneme bayrakları: `--ornek` örnek veri, `--tepsi` pencere açmadan başlangıç, `--hizli` yalnız hızlı ekleme.
- Elle bakmak için: `node test/e2e/bak.ts takvim 1024 784 "tık:Takvim"`. Görüntü `test/e2e/cikti/` içine düşer.
- Taslakla karşılaştırmak için: `node scripts/derle.ts && node test/e2e/karsilastir.ts`. Sonuna `--yaz` eklenirse belgelerdeki görseller de yenilenir.
- Renkler: genel vurgu `--steel`, projeninki `--pc`, odaktaki `--focus`. Yeni bir ekran sabit renk yazmaz, bunları kullanır ([K07](../Docs/Kararlar.md)).
