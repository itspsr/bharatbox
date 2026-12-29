package com.itspsr.bharatbox;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import java.io.*;
import java.net.*;

public class ServerTest extends Instrumentation {
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }
    private boolean dashboard() {
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress("127.0.0.1",8800),500);
            s.setSoTimeout(3000);
            s.getOutputStream().write("GET / HTTP/1.1\r\nHost: 127.0.0.1:8800\r\nConnection: close\r\n\r\n".getBytes("US-ASCII"));
            String line = new BufferedReader(new InputStreamReader(s.getInputStream())).readLine();
            return line != null && line.matches("HTTP/1[.][01] (200|30[1278]|401|403).*");
        } catch (IOException e) { return false; }
    }
    private void expect(boolean open) {
        for (int i=0; i<40; i++) {
            if (dashboard()==open) return;
            SystemClock.sleep(500);
        }
        throw new AssertionError("Unexpected dashboard state, expected open=" + open);
    }
    @Override public void onStart() {
        Context app = getTargetContext();
        Intent service = new Intent().setClassName(app, "dev.homedroid.ServerService");
        Bundle result = new Bundle();
        try {
            for (String name: new String[]{"MainActivity","AppsActivity","SettingsActivity","MainActivity"}) {
                Activity screen=startActivitySync(new Intent().setClassName(app,"dev.homedroid."+name)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                waitForIdleSync();
                if(screen==null || screen.isFinishing())throw new AssertionError(name);
            }
            expect(false);
            app.startForegroundService(service);
            expect(true);
            app.stopService(service);
            expect(false);
            result.putString("server_result","BB_SERVER_PASS");
            finish(Activity.RESULT_OK,result);
        } catch(Throwable e) {
            app.stopService(service);
            result.putString("server_result","FAIL "+e.toString());
            finish(Activity.RESULT_CANCELED,result);
        }
    }
}
