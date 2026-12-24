import '@fontsource/saira-condensed/latin-800.css';
import '@fontsource/saira-condensed/latin-ext-800.css';
import { Link } from 'react-router-dom';
import { ILETISIM } from './iletisim';
import t from './tanitim.module.css';
import s from './gizlilik.module.css';

/**
 * Veri sorumlusunun gerçek bilgileri (adres wafextr.com gizlilik sayfasındakiyle aynı; e-posta: iletisim.ts).
 * Boş kalan alan sayfada "Doldurulacak" diye işaretli görünür; tahminle doldurmayın.
 */
export const VERI_SORUMLUSU = {
  unvan: 'Muhammed İkbal Bağış (wafmobil)',
  adres: 'Çarşı Mah. Üçkuyular Cad. No: 5 Bodrum / Muğla',
  eposta: ILETISIM.eposta,
};

const Alan = ({ deger, ad }: { deger: string; ad: string }) => (deger ? <>{deger}</> : <mark>Doldurulacak: {ad}</mark>);

/** KVKK aydınlatma metni (taslak): demo talebi formu ve ücretsiz deneme kaydı. */
export function GizlilikSayfasi() {
  return (
    <div className={t.sayfa}>
      <header className={t.ust}>
        <div className={t.kap}>
          <Link to="/" aria-label="wafmobil ana sayfa">
            <img className={t.logo} src="/tanitim/wafmobil-yatay.svg" alt="" width="156" height="44" />
          </Link>
        </div>
      </header>
      <main className={`${t.kap} ${s.metin}`}>
        <h1>Gizlilik metni</h1>
        <p>
          Bu metin, wafmobil tanıtım sayfasındaki “Demo isteyin” formuna yazdığınız bilgileri 6698 sayılı Kişisel Verilerin
          Korunması Kanunu (KVKK) kapsamında nasıl kullandığımızı anlatır. Ücretsiz deneme kaydı için aşağıdaki ayrı
          bölüme bakın. Son güncelleme: 24 Aralık 2026.
        </p>

        <h2>Veri sorumlusu</h2>
        <ul>
          <li>Unvan: <Alan deger={VERI_SORUMLUSU.unvan} ad="şirket ya da kişi unvanı" /></li>
          <li>Adres: <Alan deger={VERI_SORUMLUSU.adres} ad="açık adres" /></li>
          <li>E-posta: <Alan deger={VERI_SORUMLUSU.eposta} ad="başvuru e-postası" /></li>
        </ul>

        <h2>Hangi bilgileri alıyoruz?</h2>
        <ul>
          <li>Adınız soyadınız, dükkânınızın adı, cep telefonunuz, şehriniz ve ne iş yaptığınız.</li>
          <li>Yazarsanız çalışan sayınız ve notunuz.</li>
          <li>Onay verdiğiniz tarih ve saat.</li>
          <li>IP adresinizin geri çevrilemeyen özeti. Yalnız art arda gelen istekleri sınırlamak içindir; talebinizle eşleştirilmez.</li>
        </ul>

        <h2>Neden kullanıyoruz?</h2>
        <p>
          Sizi telefonla arayıp programı göstermek için, açık rızanızla (KVKK madde 5/1). Görüşmenin sonucunu ve kısa notumuzu da
          talebinizin yanına yazarız. Bilgilerinizi satmayız, başka bir amaçla kullanmayız.
        </p>

        <h2>Nerede tutulur, kim görür?</h2>
        <ul>
          <li>Talepler Supabase altyapısında, Avrupa Birliği’ndeki (Frankfurt) sunucularda saklanır.</li>
          <li>Yeni talep bildirimi açıksa bilgileriniz e-posta hizmeti Resend üzerinden yetkili kişiye iletilir.</li>
          <li>Bu hizmetler yurt dışında olduğu için bilgileriniz KVKK madde 9 kapsamında yurt dışına aktarılır.</li>
          <li>Talepleri yalnız wafmobil yöneticisi görür; programı kullanan dükkânlar göremez.</li>
        </ul>

        <h2>Ne kadar saklanır?</h2>
        <p>Demo talepleri 12 ay saklanır, sonra silinir. Daha önce silinmesini isteyebilirsiniz.</p>

        <h2>Ücretsiz deneme kaydı</h2>
        <ul>
          <li>Aldıklarımız: dükkânın adı, adınız soyadınız, cep telefonunuz, iliniz, e-postanız ve şifreniz (şifre geri okunamaz biçimde saklanır).</li>
          <li>Neden: dükkân hesabınızı açmak ve programı kullandırmak (KVKK madde 5/2-c). Telefon, her numaraya tek deneme vermek için de kullanılır.</li>
          <li>Ne kadar: hesabınız silinene kadar. Telefon numaranız, tek deneme kuralı için dükkân silinse de saklanır.</li>
          <li>Silinmesini isterseniz telefon numaranız dahil sileriz.</li>
          <li>Nerede: Supabase altyapısında, Avrupa Birliği’ndeki (Frankfurt) sunucularda (KVKK madde 9 kapsamında yurt dışına aktarım).</li>
          <li>IP adresinizin geri çevrilemeyen özeti yalnız art arda gelen istekleri sınırlamak için kısa süre tutulur.</li>
        </ul>

        <h2>Haklarınız</h2>
        <p>
          KVKK madde 11 uyarınca bilgilerinizin işlenip işlenmediğini öğrenebilir, düzeltilmesini ya da silinmesini isteyebilir,
          kimlere aktarıldığını sorabilir ve rızanızı istediğiniz zaman geri alabilirsiniz. Başvurunuzu yukarıdaki e-posta
          adresine yazın; en geç 30 gün içinde cevaplarız.
        </p>
        <p><Link to="/">Ana sayfaya dön</Link></p>
      </main>
    </div>
  );
}

export default GizlilikSayfasi;
