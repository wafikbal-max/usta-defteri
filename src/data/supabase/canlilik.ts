/** Canlılık (Realtime + emniyet tazelemesi) portu. Gerçek uygulama sonraki görevde (Task 7) yazılır. */
export interface Canlilik {
  /** Veri başka yerden değişince `degisti` çağrılır. Dönen fonksiyon dinlemeyi bitirir. */
  baslat(degisti: () => void): () => void;
}
