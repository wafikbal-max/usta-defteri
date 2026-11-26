// supabase/test içindeki bütün *.test.mjs dosyalarını sırayla çalıştırır. Biri başarısızsa çıkış kodu 1.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const klasor = fileURLToPath(new URL('.', import.meta.url));
const dosyalar = readdirSync(klasor).filter((f) => f.endsWith('.test.mjs')).sort();
let basarisiz = 0;
for (const f of dosyalar) {
  console.log(`\n=== ${f}`);
  const r = spawnSync(process.execPath, [f], { cwd: klasor, stdio: 'inherit' });
  if (r.status !== 0) basarisiz++;
}
console.log(`\n${dosyalar.length} dosya, ${basarisiz} başarısız`);
process.exit(basarisiz ? 1 : 0);
