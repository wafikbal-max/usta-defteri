package app.ustadefteri;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.Context;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

/**
 * Varsayılan bildirim kanalı: "tit tit" çift korna sesi (res/raw/wafmobil_tit_tit.wav).
 *
 * Yerel ve push (FCM) bildirimleri bu kanal kimliğiyle gönderilir: {@link #KANAL_ID}.
 * Sesi Android çalar; sessiz mod, "Rahatsız etmeyin" ve kullanıcının kanal ayarları kendiliğinden geçerlidir.
 * Uygulama kodu ayrıca ses çalmaz, böylece aynı bildirim iki kez ses çıkarmaz.
 *
 * Dikkat: Android kanal sesini kanal ilk oluşturulduktan sonra değiştirmez.
 * Ses dosyası değişirse yeni bir KANAL_ID kullanılmalı (ör. "wafmobil_bildirim_2").
 */
public final class BildirimKanali {
    public static final String KANAL_ID = "wafmobil_bildirim";

    private BildirimKanali() {}

    public static void olustur(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return; // Android 8 öncesi kanal yok
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(KANAL_ID) != null) return;

        Uri ses = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + context.getPackageName() + "/" + R.raw.wafmobil_tit_tit);
        AudioAttributes nitelik = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        NotificationChannel kanal = new NotificationChannel(
            KANAL_ID,
            context.getString(R.string.bildirim_kanali_adi),
            NotificationManager.IMPORTANCE_DEFAULT
        );
        kanal.setDescription(context.getString(R.string.bildirim_kanali_aciklama));
        kanal.setSound(ses, nitelik);
        nm.createNotificationChannel(kanal);
    }
}
