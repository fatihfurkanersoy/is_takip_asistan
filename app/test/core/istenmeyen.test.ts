import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUnwanted } from '../../src/core/unwanted.ts';

const dene = (beklenen: boolean, satirlar: readonly (readonly [metin: string, is: string])[]) => { for (const [metin, is] of satirlar) assert.equal(isUnwanted(is, metin), beklenen, `${metin} → ${is}`); };

test('metinde istenmeyen iş, eylemin çekimi ve yazılışı ne olursa olsun tanınır', () => {
  dene(true, [
    ['Raporu göndermeyin', 'Raporu gönder'], ['RAPORU GÖNDERMEYİN', 'Raporu gönder'], ['raporu gondermeyin', 'Raporu gönder'], ['Raporu gönderme.', 'Raporu gönder'], ['Raporu göndermeyelim', 'Raporun gönderilmesi'],
    ['Kart değiştirilmesin', 'Kartı değiştir'], ['Kart değişmeyecek', 'Kartı değiştir'], ['Besleme kapanmasın', 'Beslemeyi kapat'], ['Görüşme kaydedilmesin', 'Görüşmeyi kaydet'], ['Sahaya gidilmeyecek', 'Sahaya git'],
    ['Ölçümün tekrarlanmasına gerek kalmadı', 'Ölçümü tekrarla'], ['Toplantıya katılmanıza gerek yok', 'Toplantıya katıl'], ['Raporu göndermekten vazgeçtik', 'Raporu gönder'], ['Testi ertelemek istemiyoruz', 'Testi ertele'],
    ['Siparişi iptal etmeyin, miktarı artırın', 'Siparişi iptal et'], ['Rapor hazır ama göndermeyin', 'Raporu gönder'], ['Raporu göndermeyin, numuneyi gönderin', 'Raporu gönder'], ['Ölçüm yapmayın, testi yapın', 'Ölçümü yap'], ['Test etmeden yüklemeyin', 'Yazılımı yükle'],
  ]);
});

test('yapılmamış, unutulmaması istenen, koşula bağlanan ya da başka bir yargıda istenen iş önerilebilir', () => {
  dene(false, [
    ['Rapor gönderilmedi', 'Raporu gönder'], ['Motor çalışmıyor', 'Motoru çalıştır'], ['Kapıyı kilitlemeyi unutmayın', 'Kapıyı kilitle'], ['Sorunu çözmemiz gerek', 'Sorunu çöz'], ['Raporu gönderme işi bende', 'Raporu gönder'],
    ['Raporu göndermeden önce Ayşe’ye sor', 'Ayşe’ye sor'], ['Kontrol etmeden göndermeyin', 'Raporu kontrol et ve gönder'], ['Çizim onaylanmadan üretime geçmeyin', 'Çizimi onaylat'],
    ['Raporu bugün göndermeyin, yarın gönderin', 'Raporu gönder'], ['Raporu Ali göndermesin, Ayşe göndersin', 'Raporu gönder'], ['Raporu göndermeyin, numuneyi gönderin', 'Numuneyi gönder'], ['Siparişi iptal etmeyin, miktarı artırın', 'Miktarı artır'],
    ['Ölçüm yapmayın', 'Ölçüm cihazını al'], ['Kablo dışarıda kalmasın', 'Kabloyu kaldır'], ['Veri silinmeyecek şekilde yedek alın', 'Yedek al'], ['Raporu göndermeyin', 'Raporu gönderme'],
  ]);
});
