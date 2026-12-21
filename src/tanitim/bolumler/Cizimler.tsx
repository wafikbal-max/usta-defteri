/** Tanıtımın araç çizimleri: sanayinin beyaz sedanı. Hepsi süs; ekran okuyucudan gizli. */
import s from './cizimler.module.css';

/** Yandan görünüş; 420×140'lık alan, tekerlek tabanı y=140. SVG içinde <g> olarak kullanılır. */
export function ArabaYan() {
  return (
    <g className={s.araba}>
      <path className={s.govde} d="M14 100 L12 76 Q13 64 26 61 L72 55 Q102 26 152 20 Q206 14 246 24 Q274 32 306 57 L364 65 Q399 71 405 90 L408 104 Q408 114 397 114 L356 114 A34 34 0 0 0 288 114 L126 114 A34 34 0 0 0 58 114 L26 114 Q15 112 14 100 Z" />
      <path className={s.golge} d="M13 92 L405 92 L408 104 Q408 114 397 114 L356 114 A34 34 0 0 0 288 114 L126 114 A34 34 0 0 0 58 114 L26 114 Q15 112 14 100 Z" />
      <path className={s.cam} d="M90 56 Q116 33 152 29 L186 27 L186 57 Z" />
      <path className={s.cam} d="M196 27 Q224 25 242 32 Q262 40 284 59 L196 57 Z" />
      <path className={s.cizgi} d="M191 26 L191 92 Q191 106 184 112 M286 60 Q292 78 284 90 M92 58 Q86 74 96 84" />
      <path className={s.kol} d="M150 70 h20 M246 70 h20" />
      <path className={s.stop} d="M12 72 Q14 64 26 62 L40 60 L36 74 L12 78 Z" />
      <path className={s.far} d="M364 67 Q392 71 402 84 L372 82 Q364 76 364 67 Z" />
      <path className={s.ayna} d="M272 52 q14 -4 16 6 l-14 3 Z" />
      {[92, 322].map((x) => (
        <g key={x}>
          <circle className={s.lastik} cx={x} cy="113" r="27" />
          <circle className={s.jant} cx={x} cy="113" r="16" />
          <path className={s.jantKolu} d={`M${x} 98 v30 M${x - 14} 106 l28 14 M${x - 14} 120 l28 -14`} />
        </g>
      ))}
    </g>
  );
}

/** Tepeden görünüş, burnu aşağıda (yolda ilerleyen araç) */
export function ArabaUst({ className }: { className?: string }) {
  return (
    <svg className={`${s.araba} ${className ?? ''}`} viewBox="0 0 80 164" aria-hidden="true" focusable="false">
      <path className={s.ayna} d="M4 98 h72 v8 h-72 Z" />
      <path className={s.govde} d="M12 22 Q12 4 40 4 Q68 4 68 22 L70 132 Q68 160 40 160 Q12 160 10 132 Z" />
      <path className={s.cam} d="M18 36 Q40 28 62 36 L58 50 L22 50 Z" />
      <path className={s.cam} d="M16 112 Q40 124 64 112 L59 92 L21 92 Z" />
      <path className={s.cam} d="M14 46 L19 54 L19 88 L14 104 Z M66 46 L61 54 L61 88 L66 104 Z" />
      <path className={s.stop} d="M14 14 q4 -7 12 -8 l0 5 Z M66 14 q-4 -7 -12 -8 l0 5 Z" />
      <path className={s.far} d="M14 144 q4 10 13 13 l0 -8 Z M66 144 q-4 10 -13 13 l0 -8 Z" />
    </svg>
  );
}
