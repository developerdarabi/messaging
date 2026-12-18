package app.najva.messenger;

import android.app.job.*;
import android.content.*;
import android.security.keystore.*;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name="NajvaInbox")
public class NajvaInbox extends Plugin {
    static final String STORE = "najva_inbox";
    static final int JOB = 4072;
    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }
    static synchronized SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(STORE)) return (SecretKey) store.getKey(STORE, null);
        KeyGenerator g = KeyGenerator.getInstance("AES","AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(STORE, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }
    static String token(SharedPreferences p) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128,Base64.decode(p.getString("iv",""),0)));
        return new String(c.doFinal(Base64.decode(p.getString("token",""),0)), java.nio.charset.StandardCharsets.UTF_8);
    }
    static synchronized void clear(Context ctx) {
        ctx.getSystemService(JobScheduler.class).cancel(JOB);
        prefs(ctx).edit().clear().apply();
        ctx.getSystemService(android.app.NotificationManager.class).cancelAll();
    }
    @PluginMethod public void start(PluginCall call) {
        Context ctx = getContext();
        try {
            synchronized (NajvaInbox.class) {
                SharedPreferences p = prefs(ctx);
                String user = call.getString("user");
                if (!user.equals(p.getString("user",""))) clear(ctx);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE,key());
                byte[] encrypted = c.doFinal(call.getString("token").getBytes(java.nio.charset.StandardCharsets.UTF_8));
                p.edit().putString("token",Base64.encodeToString(encrypted,2)).putString("iv",Base64.encodeToString(c.getIV(),2))
                    .putString("user",user).putLong("expiry",call.getLong("expiry"))
                    .putLong("since",p.getLong("since",System.currentTimeMillis())).apply();
                JobScheduler scheduler = ctx.getSystemService(JobScheduler.class);
                if (scheduler.getPendingJob(JOB) == null && scheduler.schedule(new JobInfo.Builder(JOB,
                    new ComponentName(ctx, InboxJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPeriodic(15 * 60_000L).setPersisted(true).build()) != JobScheduler.RESULT_SUCCESS)
                    throw new IllegalStateException();
            }
            call.resolve();
        } catch (Exception e) { clear(ctx); call.reject("Cannot schedule inbox"); }
    }
    @PluginMethod public void stop(PluginCall call) { clear(getContext()); call.resolve(); }
    @PluginMethod public void show(PluginCall call) {
        InboxJob.notifyMessage(getContext(),call.getString("user"),call.getString("conversation"),call.getString("id"));
        call.resolve();
    }
    @PluginMethod public void take(PluginCall call) {
        Intent intent = getActivity().getIntent();
        JSObject result = new JSObject();
        if (intent.hasExtra("thread") && prefs(getContext()).getString("user","").equals(intent.getStringExtra("owner"))) {
            result.put("conversation",intent.getStringExtra("thread"));
            intent.removeExtra("thread");
        }
        call.resolve(result);
    }
}
