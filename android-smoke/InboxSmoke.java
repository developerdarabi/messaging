package app.najva.messenger;

import android.app.*;
import android.app.job.*;
import android.content.Context;
import android.os.Bundle;
import com.getcapacitor.*;

public class InboxSmoke extends Instrumentation {
    @Override public void onCreate(Bundle b) { start(); }
    @Override public void onStart() {
        Bundle result = new Bundle();
        Context ctx = getTargetContext();
        if (!ctx.getPackageName().equals("app.najva.messenger.smoke")) throw new AssertionError();
        try {
            NajvaInbox inbox = new NajvaInbox() {
                @Override public Context getContext() { return ctx; }
            };
            JSObject args = new JSObject();
            args.put("user","fixture");
            args.put("token","test-only");
            args.put("expiry",System.currentTimeMillis()+60000L);
            PluginCall call = new PluginCall(null,"NajvaInbox","0","start",args) {
                @Override public void resolve() {}
                @Override public void reject(String msg) { throw new AssertionError(msg); }
            };
            inbox.start(call);
            JobScheduler scheduler = ctx.getSystemService(JobScheduler.class);
            JobInfo job = scheduler.getPendingJob(NajvaInbox.JOB);
            if (job == null || !job.isPersisted() || !job.isPeriodic()) throw new AssertionError("schedule");
            scheduler.cancel(NajvaInbox.JOB);
            if (!"test-only".equals(NajvaInbox.token(NajvaInbox.prefs(ctx)))) throw new AssertionError("keystore");
            NotificationManager m = ctx.getSystemService(NotificationManager.class);
            InboxJob.notifyMessage(ctx,"other","thread","ignored");
            InboxJob.notifyMessage(ctx,"fixture","thread","one");
            InboxJob.notifyMessage(ctx,"fixture","thread","one");
            InboxJob.notifyMessage(ctx,"fixture","thread","two");
            Thread.sleep(800);
            if (m.getActiveNotifications().length != 2) throw new AssertionError("count "+m.getActiveNotifications().length);
            inbox.stop(call);
            Thread.sleep(500);
            if (m.getActiveNotifications().length != 0 || !NajvaInbox.prefs(ctx).getAll().isEmpty()) throw new AssertionError("logout");
            result.putString("result","PASS schedule, keystore, native notifications, deduplication, user isolation, logout");
            finish(Activity.RESULT_OK,result);
        } catch (Throwable err) {
            NajvaInbox.clear(ctx);
            result.putString("result", "FAIL " + err.toString());
            finish(Activity.RESULT_CANCELED,result);
        }
    }
}
