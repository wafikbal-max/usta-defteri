import { describe, expect, it, vi } from 'vitest';
import { supabaseCanlilik, tazelemeAraligi, type Zamanlayici } from '../src/data/supabase/canlilik';

function sahteZaman() {
  let gorunur = true;
  const dinleyen = new Set<() => void>();
  const zaman: Zamanlayici = {
    setTimeout: ((f: () => void, ms?: number) => setTimeout(f, ms)) as typeof setTimeout,
    clearTimeout: ((id: ReturnType<typeof setTimeout>) => clearTimeout(id)) as typeof clearTimeout,
    gorunurMu: () => gorunur,
    gorunurlukDegisince: (f) => {
      dinleyen.add(f);
      return () => dinleyen.delete(f);
    },
  };
  return {
    zaman,
    gorunurYap(v: boolean) {
      gorunur = v;
      dinleyen.forEach((f) => f());
    },
    dinleyenSayisi: () => dinleyen.size,
  };
}

function sahteIstemci() {
  const abonelikler: { filtre: { event: string; schema: string; table: string; filter: string }; cb: () => void }[] = [];
  let durumCb: (s: string) => void = () => {};
  const kanal = {
    on(_tip: string, filtre: never, cb: () => void) {
      abonelikler.push({ filtre, cb });
      return kanal;
    },
    subscribe(cb: (s: string) => void) {
      durumCb = cb;
      return kanal;
    },
  };
  const istemci = {
    channel: vi.fn((_ad: string) => kanal),
    removeChannel: vi.fn(async () => 'ok'),
  };
  return {
    istemci: istemci as never,
    ham: istemci,
    abonelikler,
    durum: (s: string) => durumCb(s),
    olay: () => abonelikler.forEach((a) => a.cb()),
  };
}

describe('tazelemeAraligi', () => {
  it('bağlı + görünür: 5 dk; kopuk + görünür: 30 sn; görünmez: null', () => {
    expect(tazelemeAraligi({ bagli: true, gorunur: true })).toBe(300000);
    expect(tazelemeAraligi({ bagli: false, gorunur: true })).toBe(30000);
    expect(tazelemeAraligi({ bagli: true, gorunur: false })).toBeNull();
    expect(tazelemeAraligi({ bagli: false, gorunur: false })).toBeNull();
  });
});

describe('supabaseCanlilik', () => {
  it('tek kanal açar ve her abonelik dukkan_id süzgeci taşır', () => {
    const f = sahteIstemci();
    const z = sahteZaman();
    const durdur = supabaseCanlilik(f.istemci, 'd1', z.zaman).baslat(() => {});
    expect(f.ham.channel).toHaveBeenCalledTimes(1);
    expect(f.ham.channel).toHaveBeenCalledWith('dukkan-d1');
    expect(f.abonelikler.map((a) => a.filtre.table).sort()).toEqual(
      ['acil_cagrilar', 'is_emri_durum_gecmisi', 'is_emirleri', 'randevular', 'talep_cevaplari', 'talep_mesajlari', 'talepler', 'teklifler'].sort(),
    );
    for (const a of f.abonelikler) expect(a.filtre.filter).toBe('dukkan_id=eq.d1');
    durdur();
  });

  it('kopuktan yeniden bağlanınca bir kez tazeler; ilk bağlanışta tazelemez', () => {
    vi.useFakeTimers();
    try {
      const f = sahteIstemci();
      const z = sahteZaman();
      const degisti = vi.fn();
      const durdur = supabaseCanlilik(f.istemci, 'd1', z.zaman).baslat(degisti);
      f.durum('SUBSCRIBED');
      expect(degisti).not.toHaveBeenCalled();
      f.durum('CHANNEL_ERROR');
      f.durum('SUBSCRIBED');
      expect(degisti).toHaveBeenCalledTimes(1);
      f.durum('SUBSCRIBED');
      expect(degisti).toHaveBeenCalledTimes(1);
      durdur();
    } finally {
      vi.useRealTimers();
    }
  });

  it('removeChannel reddedilirse yakalanır (işlenmemiş hata yok)', () => {
    const f = sahteIstemci();
    const z = sahteZaman();
    f.ham.removeChannel.mockImplementation(() => Promise.reject(new Error('x')));
    const durdur = supabaseCanlilik(f.istemci, 'd1', z.zaman).baslat(() => {});
    expect(() => durdur()).not.toThrow();
  });

  it('300 ms içindeki 5 olay tek degisti çağrısı olur', () => {
    vi.useFakeTimers();
    try {
      const f = sahteIstemci();
      const z = sahteZaman();
      const degisti = vi.fn();
      supabaseCanlilik(f.istemci, 'd1', z.zaman).baslat(degisti);
      f.durum('SUBSCRIBED');
      for (let i = 0; i < 5; i++) f.olay();
      vi.advanceTimersByTime(299);
      expect(degisti).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2);
      expect(degisti).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('durdurunca kanal kapanır ve bekleyen olay çağrılmaz', () => {
    vi.useFakeTimers();
    try {
      const f = sahteIstemci();
      const z = sahteZaman();
      const degisti = vi.fn();
      const durdur = supabaseCanlilik(f.istemci, 'd1', z.zaman).baslat(degisti);
      f.olay();
      durdur();
      expect(f.ham.removeChannel).toHaveBeenCalledTimes(1);
      expect(z.dinleyenSayisi()).toBe(0);
      vi.advanceTimersByTime(600000);
      expect(degisti).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('emniyet tazelemesi: bağlıyken 5 dk, kopukken 30 sn', () => {
    vi.useFakeTimers();
    try {
      const f = sahteIstemci();
      const z = sahteZaman();
      const degisti = vi.fn();
      supabaseCanlilik(f.istemci, 'd1', z.zaman).baslat(degisti);
      vi.advanceTimersByTime(30000);
      expect(degisti).toHaveBeenCalledTimes(1); // başlangıçta kopuk
      f.durum('SUBSCRIBED');
      vi.advanceTimersByTime(299999);
      expect(degisti).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1);
      expect(degisti).toHaveBeenCalledTimes(2);
      f.durum('CLOSED');
      vi.advanceTimersByTime(30000);
      expect(degisti).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('görünmezken bekler, görünür olunca hemen bir kez tazeler', () => {
    vi.useFakeTimers();
    try {
      const f = sahteIstemci();
      const z = sahteZaman();
      const degisti = vi.fn();
      supabaseCanlilik(f.istemci, 'd1', z.zaman).baslat(degisti);
      z.gorunurYap(false);
      vi.advanceTimersByTime(600000);
      expect(degisti).not.toHaveBeenCalled();
      z.gorunurYap(true);
      expect(degisti).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gizli sekmede realtime olayı ve yeniden bağlanma tazelemez; görünür olunca yalnız bir kez', () => {
    vi.useFakeTimers();
    try {
      const f = sahteIstemci();
      const z = sahteZaman();
      const degisti = vi.fn();
      supabaseCanlilik(f.istemci, 'd1', z.zaman).baslat(degisti);
      f.durum('SUBSCRIBED');
      // Görünürken gelen olay toplanırken sekme gizlenirse çağrı yapılmaz
      f.olay();
      z.gorunurYap(false);
      vi.advanceTimersByTime(1000);
      for (let i = 0; i < 3; i++) f.olay();
      f.durum('CLOSED');
      f.durum('SUBSCRIBED');
      vi.advanceTimersByTime(1000);
      expect(degisti).not.toHaveBeenCalled();
      z.gorunurYap(true);
      expect(degisti).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1000);
      expect(degisti).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('createSupabaseRepo canlılık bağlantısı', () => {
  it('ilk abonelikte başlar, son dinleyici gidince durur; olay dinleyicilere ulaşır', async () => {
    const { createSupabaseRepo } = await import('../src/data/supabase/supabaseRepo');
    const durdur = vi.fn();
    let bildir: () => void = () => {};
    const baslat = vi.fn((f: () => void) => {
      bildir = f;
      return durdur;
    });
    const repo = createSupabaseRepo({} as never, 'd1', { baslat });
    expect(baslat).not.toHaveBeenCalled();
    const a = vi.fn();
    const b = vi.fn();
    const ia = repo.subscribe(a);
    const ib = repo.subscribe(b);
    expect(baslat).toHaveBeenCalledTimes(1);
    bildir();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    ia();
    expect(durdur).not.toHaveBeenCalled();
    ib();
    expect(durdur).toHaveBeenCalledTimes(1);
  });
});
