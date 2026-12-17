package app.ustadefteri;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Giriş animasyonu sesi için cihazın sessiz/rahatsız etmeyin durumunu soran yerel eklenti
        registerPlugin(SesDurumuPlugin.class);
        super.onCreate(savedInstanceState);
        BildirimKanali.olustur(this);
    }
}
