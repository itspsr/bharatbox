package com.itspsr.bharatbox

import android.content.Context
import android.content.Intent
import android.app.Service
import android.app.Notification
import android.app.NotificationManager
import android.app.NotificationChannel
import android.app.PendingIntent
import android.os.Handler
import android.os.Looper
import android.os.IBinder
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodChannel
import java.net.Inet4Address

class PocketDevice(private val ctx: Context, messenger: BinaryMessenger) {
    init {
        MethodChannel(messenger, "bharatbox/pocket").setMethodCallHandler { call, result ->
            try {
                when (call.method) {
                    "background" -> {
                        val intent = Intent(ctx, PocketService::class.java)
                        if (call.arguments == true) {
                            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(intent)
                            else ctx.startService(intent)
                        } else ctx.stopService(intent)
                        result.success(true)
                    }
                    "volumes" -> {
                        val drives = listOf(java.io.File(ctx.applicationInfo.dataDir, "app_flutter")) +
                            ctx.getExternalFilesDirs(null).filterNotNull().filter {
                                android.os.Environment.isExternalStorageRemovable(it) &&
                                android.os.Environment.getExternalStorageState(it) == android.os.Environment.MEDIA_MOUNTED && it.canWrite()
                            }
                        result.success(drives.mapIndexed { i, dir ->
                            val label = if (i == 0) "Phone" else "SD / USB " + dir.absolutePath.substringBefore("/Android/").substringAfterLast('/')
                            mapOf("name" to label, "path" to dir.absolutePath, "free" to dir.usableSpace, "total" to dir.totalSpace)
                        })
                    }
                    "wifi" -> result.success(address())
                    "ready" -> {
                        val power = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
                        val battery = ctx.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
                        val percent = battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
                        val hot = Build.VERSION.SDK_INT >= 29 &&
                            power.currentThermalStatus >= PowerManager.THERMAL_STATUS_SEVERE
                        result.success(!hot && percent >= 15 && ctx.filesDir.usableSpace >= 64L*1024*1024)
                    }
                    else -> result.notImplemented()
                }
            } catch (_: Exception) { result.error("device","Device status unavailable",null) }
        }
    }

    private fun address(): String? {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = cm.activeNetwork ?: return null
        val caps = cm.getNetworkCapabilities(network) ?: return null
        if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return null
        return cm.getLinkProperties(network)?.linkAddresses?.map { it.address }
            ?.firstOrNull { it is Inet4Address && it.isSiteLocalAddress }?.hostAddress
    }
}

class PocketService : Service() {
    private val timer = Handler(Looper.getMainLooper())
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = "pocket-transfer"
        val builder = if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(channel,"Pocket transfers",NotificationManager.IMPORTANCE_LOW))
            Notification.Builder(this,channel)
        } else Notification.Builder(this)
        val open = Intent(this,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val pending = PendingIntent.getActivity(this,714,open,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        startForeground(714,builder.setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Pocket Server 2.0")
            .setContentText("Receiving over Wi-Fi · Tap to return and stop")
            .setContentIntent(pending).setOngoing(true).build())
        timer.removeCallbacksAndMessages(null)
        timer.postDelayed({ stopSelf(startId) }, 30L*60*1000)
        return START_NOT_STICKY
    }
    override fun onTimeout(startId: Int, fgsType: Int) { stopSelf(startId) }
    override fun onTaskRemoved(rootIntent: Intent?) { stopSelf() }
    override fun onDestroy() {
        timer.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
