import { describe, expect, it } from 'vitest';
import { RepoError } from '../src/data/types';
import { hataMetni } from '../src/ui/feedback';

describe('hataMetni (teslim / ödeme formundaki kapalı gün sorgusu hatası)', () => {
  it('RepoError mesajı gösterilir, ham hata gösterilmez', () => {
    expect(hataMetni(new RepoError('Kasa yetkiniz yok.'))).toBe('Kasa yetkiniz yok.');
    expect(hataMetni(new Error('relation "x" does not exist'))).toBe('Bir sorun oldu, tekrar deneyin.');
  });
});
