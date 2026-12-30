package com.itspsr.bharatbox;

import java.util.HashSet;
import java.util.Set;

/** Host-side synthetic scan/queue policy test; does not exercise Android WorkManager or I/O. */
public final class BackupPolicyTest {
    private static void expect(boolean value, String reason) {
        if (!value) throw new AssertionError(reason);
    }

    public static void main(String[] args) {
        BackupPolicy defaults = new BackupPolicy(true, true, 4);
        expect(defaults.wifiOnly && defaults.chargingOnly, "default constraints");
        expect(defaults.throttleDelay(4 * 1048576, 200) == 800, "speed limit");
        expect(defaults.throttleDelay(4 * 1048576, 1000) == 0, "no extra delay for slow network");
        BackupPolicy mobile = new BackupPolicy(false, false, 0);
        expect(!mobile.wifiOnly && !mobile.chargingOnly, "allow mobile data explicitly");
        expect(mobile.throttleDelay(8 * 1048576, 0) == 0, "unlimited explicit");
        try {
            new BackupPolicy(true, true, 65);
            throw new AssertionError("invalid limit accepted");
        } catch (IllegalArgumentException expected) { /* expected */ }

        Set<String> original = BackupPolicy.folders("camera", null);
        expect(original.size() == 1 && original.contains("camera"), "legacy job survives");
        Set<String> more = BackupPolicy.folders("screenshots", original);
        expect(more.size() == 2 && original.size() == 1, "independent persisted grants");
        expect(BackupPolicy.folders("camera", more).equals(more), "duplicate tree");
        expect(BackupPolicy.folders(null, null).isEmpty(), "stopped job");
        expect(BackupPolicy.canAppend("watch","local","a","local","a"), "active watch");
        expect(!BackupPolicy.canAppend("import","local","a","local","a"), "one-shot import");
        expect(!BackupPolicy.canAppend("watch","local","a","local","b"), "another session");
        expect(!BackupPolicy.canAppend("watch","local","a","other","a"), "another server");
        expect(!BackupPolicy.canAppend("watch","local","","local",""), "missing session");

        expect(!BackupPolicy.trustFailure(new javax.net.ssl.SSLException("connection reset")),
            "transient TLS interruption retains queue");
        expect(BackupPolicy.trustFailure(new javax.net.ssl.SSLPeerUnverifiedException("pin")),
            "unverified peer is not a network retry");
        javax.net.ssl.SSLHandshakeException invalid = new javax.net.ssl.SSLHandshakeException("handshake");
        invalid.initCause(new java.security.cert.CertificateException("untrusted"));
        expect(BackupPolicy.trustFailure(invalid), "wrapped certificate failure");

        long now = 100_000L;
        Set<String> successful = new HashSet<>();
        // First pass submits 1,200 media records across three folders.
        for (int i = 0; i < 1200; i++) {
            String document = "tree/folder-" + i % 3 + "/file" + i;
            String name = i % 4 == 0 ? "sample.MP4" : "sample.jpg";
            expect(BackupPolicy.eligible(name, i + 1, now - 6000, now), "eligible media " + i);
            expect(successful.add(BackupPolicy.stamp(document, i + 1, now - 6000)), "distinct file stamp");
        }
        // A repeat scan finds all prior stamps, while a modified file is eligible again.
        for (int i = 0; i < 1200; i++) {
            expect(successful.contains(BackupPolicy.stamp("tree/folder-" + i % 3 + "/file" + i,
                    i + 1, now - 6000)), "incremental stamp " + i);
        }
        expect(!successful.contains(BackupPolicy.stamp("tree/folder-0/file0", 1, now - 5000)), "changed timestamp");
        expect(!BackupPolicy.eligible(".hidden.jpg", 50, 0, now), "hidden");
        expect(!BackupPolicy.eligible("notes.txt", 50, 0, now), "not media");
        expect(!BackupPolicy.eligible("camera.jpg", 50, now - 10, now), "recording not yet settled");
        expect(!BackupPolicy.eligible("empty.jpg", 0, 0, now), "unknown or empty size");
        expect(BackupPolicy.eligible("large.mp4", 4_000_000_000L, 0, now), "64-bit video size");
        expect(!BackupPolicy.pendingPrefix("old").equals(BackupPolicy.pendingPrefix("new")), "generation-scoped partial IDs");
        System.out.println("PASS: policy constraints, eligibility and incremental stamps for 1,200 synthetic media records");
    }
}
