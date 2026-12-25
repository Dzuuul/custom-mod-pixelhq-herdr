package id.pixelhq.hp;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** HP baru nyala atau aplikasinya baru diperbarui: sambung lagi. */
public final class Boot extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction()) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) Sync.start(c);
    }
}
