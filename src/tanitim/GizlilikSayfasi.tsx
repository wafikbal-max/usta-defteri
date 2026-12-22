import '@fontsource/saira-condensed/latin-800.css';
import '@fontsource/saira-condensed/latin-ext-800.css';
import { Link } from 'react-router-dom';
import { ILETISIM } from './iletisim';
import t from './tanitim.module.css';
import s from './gizlilik.module.css';

/**
 * Veri sorumlusunun gerçek bilgileri. YAYINDAN ÖNCE DOLDURULACAK (e-posta: iletisim.ts).
 * Boş kalan alan sayfada "Doldurulacak" diye işaretli görünür; tahminle doldurmayın.
 */
export const VERI_SORUMLUSU = { unvan: '', adres: '', eposta: ILETISIM.eposta };

const Alan = ({ deger, ad }: { deger: string; ad: string }) => (deger ? <>{deger}</> : <mark>Doldurulacak: {ad}</mark>);

/** Demo talebi formunun KVKK aydınlatma metni (taslak; yalnız tanıtım sayfasındaki formu kapsar). */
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
        <h1>Demo talebi gizlilik metni</h1>
        <p>
          Bu metin, wafmobil tanıtım sayfasındaki “Demo isteyin” formuna yazdığınız bilgileri 6698 sayılı Kişisel Verilerin
          Korunması Kanunu (KVKK) kapsamında nasıl kullandığımızı anlatır. Son güncelleme: 22 Aralık 2026.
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
