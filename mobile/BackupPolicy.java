package com.itspsr.bharatbox;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.LinkedHashSet;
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

    /** Migrate old single-tree settings without changing the worker generation or its receipts. */
    public static Set<String> folders(String original, Set<String> additional) {
        Set<String> result = new LinkedHashSet<>();
        if (original != null) result.add(original);
        if (additional != null) result.addAll(additional);
        return result;
    }

    public static boolean canAppend(String mode, String origin, String cookie,
                                    String currentOrigin, String currentCookie) {
        return "watch".equals(mode) && origin != null && !origin.isEmpty() &&
            cookie != null && !cookie.isEmpty() && origin.equals(currentOrigin) &&
            cookie.equals(currentCookie);
    }

    /** A network handoff can tear down an authenticated TLS stream without a trust failure. */
    public static boolean trustFailure(javax.net.ssl.SSLException error) {
        Throwable cause = error;
        for (int depth = 0; cause != null && depth < 12; depth++, cause = cause.getCause()) {
            if (cause instanceof javax.net.ssl.SSLPeerUnverifiedException ||
                cause instanceof java.security.cert.CertificateException) return true;
        }
        return false;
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
