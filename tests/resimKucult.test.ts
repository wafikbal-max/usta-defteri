import { describe, expect, it } from 'vitest';
import { hedefBoyut } from '../src/lib/resimKucult';

describe('hedefBoyut', () => {
  it('yatay fotoğrafı uzun kenarı 1600 olacak şekilde küçültür', () => {
    expect(hedefBoyut(4000, 3000)).toEqual({ genislik: 1600, yukseklik: 1200 });
  });
  it('dikey fotoğrafı küçültür', () => {
    expect(hedefBoyut(3000, 4000)).toEqual({ genislik: 1200, yukseklik: 1600 });
  });
  it('küçük fotoğrafı büyütmez', () => {
    expect(hedefBoyut(800, 600)).toEqual({ genislik: 800, yukseklik: 600 });
  });
  it('tam sayıya yuvarlar, en az 1 piksel bırakır', () => {
    expect(hedefBoyut(1601, 1)).toEqual({ genislik: 1600, yukseklik: 1 });
  });
});
