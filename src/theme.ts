/**
 * Tema tercihi (otomatik / açık / koyu). Tarayıcıda saklanır; bu bir
 * cihaz tercihi olduğu için veritabanına değil localStorage'a yazıyoruz.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';
const KEY = 'usta-defteri-theme';

export function getTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(choice: ThemeChoice = getTheme()) {
  const root = document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
}

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* gizli sekmede localStorage olmayabilir; tema yine de uygulanır */
  }
  applyTheme(choice);
}
