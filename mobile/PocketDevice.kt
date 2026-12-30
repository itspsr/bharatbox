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
                        if (call.arguments == true || call.arguments == "extended") {
                            intent.putExtra("extended", call.arguments == "extended")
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
                    "keepScreenOn" -> {
                        val activity = ctx as? android.app.Activity
                        if (call.arguments == true) activity?.window?.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                        else activity?.window?.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                        result.success(activity != null)
                    }
                    "shareText" -> {
                        val send = Intent(Intent.ACTION_SEND).setType("text/plain")
                            .putExtra(Intent.EXTRA_TEXT, call.arguments as? String ?: "")
                        ctx.startActivity(Intent.createChooser(send, "Share BharatBox").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        result.success(true)
                    }
                    "batterySettings" -> {
                        val intent = Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                        ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        result.success(true)
                    }
                    "appSettings" -> {
                        val intent = Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            android.net.Uri.parse("package:" + ctx.packageName))
                        ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        result.success(true)
                    }
                    "accentColor" -> {
                        val color = if (Build.VERSION.SDK_INT >= 31) {
                            runCatching { ctx.getColor(android.R.color.system_accent1_500) }.getOrNull()
                        } else null
                        result.success(color)
                    }
                    "startOnBoot" -> {
                        val prefs = ctx.getSharedPreferences("bharatbox", Context.MODE_PRIVATE)
                        if (call.arguments is Boolean) {
                            prefs.edit().putBoolean("startOnBoot", call.arguments as Boolean).apply()
                        }
                        result.success(prefs.getBoolean("startOnBoot", false))
                    }
                    "wifi" -> result.success(address())
                    "ready" -> result.success(health()["ready"])
                    "health" -> result.success(health())
                    else -> result.notImplemented()
                }
            } catch (_: Exception) { result.error("device","Device status unavailable",null) }
        }
    }

    private fun health(): Map<String, Any?> {
        val power = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
        val battery = ctx.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val snapshot = ctx.registerReceiver(null, android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val percent = battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY).takeIf { it in 0..100 }
        val raw = snapshot?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)
        val temperature = raw?.takeIf { it in -100..1000 }?.let { it / 10.0 }
        val state = snapshot?.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN)
        val charging = state == BatteryManager.BATTERY_STATUS_CHARGING || state == BatteryManager.BATTERY_STATUS_FULL
        val hot = (Build.VERSION.SDK_INT >= 29 &&
            power.currentThermalStatus >= PowerManager.THERMAL_STATUS_SEVERE) ||
            (temperature != null && temperature >= 45.0)
        val memory = runCatching {
            val info = android.app.ActivityManager.MemoryInfo()
            (ctx.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).getMemoryInfo(info)
            info.availMem
        }.getOrNull()
        return mapOf(
            "availableRam" to memory,
            "elapsed" to android.os.SystemClock.elapsedRealtime(),
            "cpu" to android.os.Process.getElapsedCpuTime(),
            "rx" to runCatching { android.net.TrafficStats.getUidRxBytes(android.os.Process.myUid()) }.getOrNull(),
            "tx" to runCatching { android.net.TrafficStats.getUidTxBytes(android.os.Process.myUid()) }.getOrNull(),
            "percent" to percent, "temperature" to temperature, "charging" to charging,
            "model" to (Build.MANUFACTURER + " " + Build.MODEL).trim(),
            "cores" to Runtime.getRuntime().availableProcessors(),
            "totalRam" to runCatching {
                val info = android.app.ActivityManager.MemoryInfo()
                (ctx.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).getMemoryInfo(info)
                info.totalMem
            }.getOrNull(),
            "overheating" to hot, "serviceRunning" to PocketService.running,
            "ready" to (!hot && percent != null && percent >= 15))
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
    companion object {
        @Volatile var running = false
            private set
    }
    private var wake: PowerManager.WakeLock? = null
    private fun releaseWake() {
        wake?.let { if (it.isHeld) it.release() }
        wake = null
    }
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
            .setContentTitle("BharatBox · Pocket Server")
            .setContentText("Receiving over Wi-Fi · Tap to return and stop")
            .setContentIntent(pending).setOngoing(true).build())
        running = true
        timer.removeCallbacksAndMessages(null)
        val duration = (if (intent?.getBooleanExtra("extended", false) == true) 120L else 30L) * 60000L
        releaseWake()
        try {
            val power = getSystemService(Context.POWER_SERVICE) as PowerManager
            wake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BharatBox:Pocket").apply {
                setReferenceCounted(false)
                acquire(duration)
            }
        } catch (_: SecurityException) {
            stopSelf(startId)
            return START_NOT_STICKY
        }
        timer.postDelayed({ stopSelf(startId) }, duration)
        return START_NOT_STICKY
    }
    override fun onTimeout(startId: Int, fgsType: Int) { stopSelf(startId) }
    override fun onTaskRemoved(rootIntent: Intent?) { stopSelf() }
    override fun onDestroy() {
        running = false
        releaseWake()
        timer.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}


class BootReceiver : android.content.BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        val prefs = context.getSharedPreferences("bharatbox", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("startOnBoot", false)) return
        val launch = Intent(context, Class.forName("com.itspsr.bharatbox.MainActivity"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(launch) }
    }
}
