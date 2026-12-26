// GitLab sürelerinin örnek haftasını kurup günlüğün, uyarı panelinin, zilin ve silme penceresinin görüntüsünü çıkarır: node test/e2e/bak-sure.ts [en boy tema]
import { ac, cagir, dugme, type Uygulama } from './yardim.ts';
import { baglan, cek, git, gunluk, kutu, okundu, ornekHafta, panel, satir, sunucu, uyarilar } from './sure-yardim.ts';
const [en = '1240', boy = '856', tema = 'light', yazi = '100'] = process.argv.slice(2), ek = `${tema}-${en}`;
sunucu();
const u: Uygulama = await ac({ ornek: false, saat: '2026-12-26T13:42:05', en: +en, boy: +boy }), { p } = u;
try {
  await cagir(p, 'settings', { theme: tema, textSize: Number(yazi) });
  await ornekHafta(p);
  await baglan(p);
  await gunluk(p);
  await kutu(p, 'Paket kaybı testinin tekrarı').click();
  await p.locator('.asker').waitFor();
  await cek(p, `sure-3-${ek}`);
  await dugme(p, 'Yalnızca işareti kaldır').click();
  await okundu(p);
  await cek(p, `sure-1-${ek}`);
  await uyarilar(p);
  await cek(p, `sure-2-${ek}`);
  await panel(p).getByRole('button', { name: 'Kapat' }).click();
  await satir(p, 'Sürücü kartı ilk çalıştırma').click({ button: 'right' });
  await cek(p, `sure-4-${ek}`);
  await p.getByRole('menuitem', { name: 'Sil…' }).click();
  await p.locator('.asker').waitFor();
  await cek(p, `sure-5-${ek}`);
  await dugme(p, 'Gizle').click();
  await dugme(p, /^Bildirimler/).click();
  await cek(p, `sure-6-${ek}`);
  console.log(u.hatalar);
} finally {
  await u.kapat();
  await git.kapat();
}
