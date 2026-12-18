package app.najva.messenger;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.net.Uri;
import java.io.*;
import java.net.URL;
import java.time.Instant;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

public class InboxJob extends JobService {
    private static final String CHANNEL = "messages";
    private static final String API = "https://rayano.vercel.app/api/messenger/conversations";
    private volatile Thread task;

    static void notifyMessage(Context ctx, String user, String conversation, String id) {
        synchronized (NajvaInbox.class) {
            SharedPreferences p = NajvaInbox.prefs(ctx);
            if (!p.getString("user","").equals(user) || p.getLong("expiry",0) <= System.currentTimeMillis()) return;
            NotificationManager m = ctx.getSystemService(NotificationManager.class);
            if (!m.areNotificationsEnabled()) return;
            String key = "seen." + id;
            if (p.contains(key)) return;
            m.createNotificationChannel(new NotificationChannel(CHANNEL,"پیام‌های نجوا",NotificationManager.IMPORTANCE_HIGH));
            Intent intent = new Intent(ctx, MainActivity.class).putExtra("thread", conversation).putExtra("owner",user)
                .setAction("app.najva.OPEN." + id).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent tap = PendingIntent.getActivity(ctx,0,intent,PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification n = new Notification.Builder(ctx,CHANNEL).setSmallIcon(R.drawable.ic_stat_najva)
                .setColor(0xff24534b).setContentTitle("نجوا").setContentText("پیام جدید دارید.")
                .setCategory(Notification.CATEGORY_MESSAGE).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true).setContentIntent(tap).build();
            m.notify(id,1,n);
            p.edit().putLong(key,System.currentTimeMillis()).apply();
        }
    }

    private JSONObject read(String path,String token) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection)new URL(API + path).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(12000);
        c.setInstanceFollowRedirects(false);
        c.setUseCaches(false);
        c.setRequestProperty("Authorization","Bearer " + token);
        c.setRequestProperty("Accept","application/json");
        try {
            if (c.getResponseCode() == 401) throw new SecurityException();
            if (c.getResponseCode() != 200) throw new IOException();
            try (BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))) {
                StringBuilder data = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) data.append(line);
                JSONObject response = new JSONObject(data.toString());
                if (!response.getBoolean("success")) throw new IOException();
                return response.getJSONObject("data");
            }
        } finally { c.disconnect(); }
    }

    private void scan(String path,String user,String token,long since) throws Exception {
        Set<String> visited = new HashSet<>();
        String cursor = "";
        while (visited.add(cursor)) {
            if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
            JSONObject page = read(path + (cursor.isEmpty() ? "" : "?before=" + Uri.encode(cursor)),token);
            JSONArray items = page.getJSONArray("items");
            for (int i=0;i<items.length();i++) {
                JSONObject row = items.getJSONObject(i);
                if (path.isEmpty()) {
                    JSONObject last = row.optJSONObject("lastMessage");
                    if (last == null || Instant.parse(last.getString("createdAt")).toEpochMilli() < since) continue;
                    scan("/" + Uri.encode(row.getString("id")) + "/messages",user,token,since);
                } else {
                    if (Instant.parse(row.getString("createdAt")).toEpochMilli() < since) return;
                    if (!user.equals(row.getString("senderId")))
                        notifyMessage(this,user,row.getString("conversationId"),row.getString("_id"));
                }
            }
            if (page.isNull("nextBefore")) return;
            cursor = page.getString("nextBefore");
        }
    }

    @Override public boolean onStartJob(JobParameters params) {
        SharedPreferences p = NajvaInbox.prefs(this);
        long now = System.currentTimeMillis();
        if (p.getLong("expiry",0) <= now) { NajvaInbox.clear(this); return false; }
        String user = p.getString("user","");
        String generation = p.getString("iv","");
        task = new Thread(() -> {
            boolean retry = false;
            try {
                scan("",user,NajvaInbox.token(p),p.getLong("since",now));
                synchronized (NajvaInbox.class) {
                    if (generation.equals(p.getString("iv",""))) {
                        SharedPreferences.Editor edit = p.edit().putLong("since",now - 30000);
                        for (String k : p.getAll().keySet())
                            if (k.startsWith("seen.") && p.getLong(k,0) < now - 86400000L) edit.remove(k);
                        edit.apply();
                    }
                }
            } catch (SecurityException expired) {
                synchronized (NajvaInbox.class) {
                    if (generation.equals(p.getString("iv",""))) NajvaInbox.clear(this);
                }
            } catch (Exception unavailable) { retry = true; }
            if (Thread.currentThread() == task) jobFinished(params,retry);
        });
        task.start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) {
        Thread current = task;
        task = null;
        if (current != null) current.interrupt();
        return true;
    }
}
