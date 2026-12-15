package com.itspsr.bharatbox

import android.content.Context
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
