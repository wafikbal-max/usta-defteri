/** Yeni kayıt kimliği. UUID kullanıyoruz: Supabase'de de uuid kolonuna oturur. */
export function newId(): string {
  return crypto.randomUUID();
}

export function nowISO(): string {
  return new Date().toISOString();
}
