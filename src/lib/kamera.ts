export class KameraHatasi extends Error {
  constructor(readonly neden: 'izin' | 'yok') {
    super(neden);
  }
}

/**
 * `akisAlindi`: izin verilip akış gelir gelmez çağrılır (oynatma başlamadan). Bileşen akışı hemen tutar;
 * bu arada ekran kapanırsa oynatmayı beklemeden durdurabilir.
 */
export async function kameraBaslat(video: HTMLVideoElement, akisAlindi?: (akis: MediaStream) => void): Promise<MediaStream> {
  let akis: MediaStream | null = null;
  try {
    akis = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false,
    });
    akisAlindi?.(akis);
    video.playsInline = true;
    video.muted = true;
    video.srcObject = akis;
    await video.play();
    return akis;
  } catch (hata) {
    kameraDurdur(akis);
    const izin = hata instanceof Error && ['NotAllowedError', 'SecurityError'].includes(hata.name);
    throw new KameraHatasi(izin ? 'izin' : 'yok');
  }
}

export function kameraDurdur(akis: MediaStream | null): void {
  akis?.getTracks().forEach(iz => iz.stop());
}

export async function kareYakala(video: HTMLVideoElement): Promise<Blob> {
  const tuval = document.createElement('canvas');
  tuval.width = video.videoWidth;
  tuval.height = video.videoHeight;
  const cizim = tuval.getContext('2d');
  if (!cizim || !tuval.width || !tuval.height) throw new KameraHatasi('yok');
  cizim.drawImage(video, 0, 0);
  return new Promise((tamam, hata) => tuval.toBlob(
    veri => veri ? tamam(veri) : hata(new KameraHatasi('yok')), 'image/jpeg', 0.9,
  ));
}
