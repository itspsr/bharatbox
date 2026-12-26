package com.itspsr.bharatbox;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Pure backup rules used by the Android worker; testable without Android or accounts. */
public final class BackupPolicy {
    private static final Set<String> MEDIA = new HashSet<>(Arrays.asList(
        "jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "mp4", "webm", "mov", "m4v", "3gp"));
    public final boolean wifiOnly;
    public final boolean chargingOnly;
    private final int bandwidthMiB;

    public BackupPolicy(boolean wifiOnly, boolean chargingOnly, int bandwidthMiB) {
        if (bandwidthMiB < 0 || bandwidthMiB > 64) {
            throw new IllegalArgumentException("Invalid bandwidth");
        }
        this.wifiOnly = wifiOnly;
        this.chargingOnly = chargingOnly;
        this.bandwidthMiB = bandwidthMiB;
    }

    public String description() {
        return (wifiOnly ? "unmetered Wi-Fi" : "Wi-Fi or mobile data") +
            (chargingOnly ? ", charging" : ", battery not low");
    }

    public static boolean eligible(String name, long size, long modified, long now) {
        if (size <= 0 || name.startsWith(".") || modified > now - 5000) return false;
        int dot = name.lastIndexOf('.');
        return dot >= 0 && MEDIA.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT));
    }

    // Preserve the original on-disk stamp format so existing jobs are incremental.
    public static String stamp(String documentId, long size, long modified) {
        return documentId + "|" + size + "|" + modified;
    }

    public static String pendingPrefix(String generation) {
        return "pending:" + generation + ":";
    }

    public long throttleDelay(int size, long elapsedMillis) {
        if (bandwidthMiB == 0) return 0;
        return Math.max(0, size * 1000L / (bandwidthMiB * 1048576L) - elapsedMillis);
    }
}
