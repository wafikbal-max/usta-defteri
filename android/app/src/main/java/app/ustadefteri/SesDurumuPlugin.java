package app.ustadefteri;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Giriş animasyonu korna sesini çalmadan önce sorulur.
 * Zil sessiz/titreşimdeyse ya da "Rahatsız etmeyin" açıksa sessiz = true döner; video sessiz oynar.
 */
@CapacitorPlugin(name = "SesDurumu")
public class SesDurumuPlugin extends Plugin {
    @PluginMethod
    public void sorgula(PluginCall call) {
        boolean sessiz = false;
        AudioManager ses = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (ses != null && ses.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) sessiz = true;
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && nm.getCurrentInterruptionFilter() > NotificationManager.INTERRUPTION_FILTER_ALL) sessiz = true;
        JSObject sonuc = new JSObject();
        sonuc.put("sessiz", sessiz);
        call.resolve(sonuc);
    }
}
