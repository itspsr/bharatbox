# BharatBox Server Edition

This experimental Android build puts the Flutter cloud and the native Homedroid 2.1.1 console in **one APK**. The package ID is `com.itspsr.bharatbox.server`. Install alongside BharatBox using sample data. It does not import your normal app's credentials, backups or server settings.

## First run

1. Use a spare ARM64 phone with a healthy battery on trusted Wi-Fi. Keep a backup elsewhere. Use a ventilated spot. Avoid a damaged or swollen battery.
2. Open **Home Server → Overview** from the BharatBox launch screen. **Pocket Server → Home server modules** opens the same console. Read the storage and permission warning, then tap **Open server**.
3. In **Settings**, check dashboard access and keep services you do not use off. SSH, web hosting and start on boot default off in this edition. Do not expose the dashboard to the internet.
4. Tap **Start server**. Use the dashboard address shown on your phone. Check service logs and vitals. Use the generated password privately. For SSH and SFTP, register a public key. Never enter a private key into the dashboard.
5. Use **Apps** to install one module at a time. The catalog has 27 entries. Media and home automation stacks can require substantial downloads, RAM and free disk space. Some services need accounts and additional sign-in. Use module backup before changing versions.
6. Stop the server from **Overview**. Returning to Flutter does not stop it. Stop the separate Pocket receiver in its own screen.

## Scope and limits

| Area | Included in the source build | What needs validation |
| --- | --- | --- |
| Overview | Device and service status, dashboard actions, gauges, logs and file controls | Sensor availability, thermal limits and sustained transfers |
| Apps | Jellyfin, Immich, Home Assistant, Syncthing, qBittorrent and other catalog entries | Installation and first login for each service, device codecs and external storage |
| Settings | Theme, language, standby, burn-in protection, PIN, biometrics, viewer controls, SSH keys, service ports and module schedules | Android and vendor restrictions, screen lock and background survival |
| Network | SSH/SFTP, Caddy, Tailscale, Cloudflare, DNS, proxy repeater and port forwarding | Private test network, external accounts and Wi-Fi Direct support |
| Tools | Routines, model management, deployments, clusters, camera and mic controls, Dock, MacroPads and MCP | Real camera, second phone, PC, model files and paired clients |

Module processes share the preview app's user ID. This includes access to its cloud files and permissions. Do not use production secrets or private photos. Only install trusted modules. The console PIN does not lock Flutter. Remote access, recording and write permissions should remain disabled until explicitly configured. Hardware readings can be unavailable. Continuous operation is not guaranteed. Root functions require an already rooted device. This preview excludes automatic APK installation. Module schedules are separate. Reinstalling an APK with a different debug signer can require removing the old preview and deleting its data.

## Reproduce and inspect

Use the **Android Server Edition** workflow on this PR. It pins the upstream source and verifies release archives before extracting only the native executables. For a manual build use a disposable checkout, Flutter 3.50.3, JDK 17, Android SDK and the pinned upstream commit. Run the commands in the workflow in order. The integration step requires a fresh generated runner. Do not commit generated source or APKs.

The server APK is built with `--dart-define=BB_SERVER=true`. The regular Flutter job still tests the companion edition. Source archives and license notices accompany the server build. Review [NOTICE.md](NOTICE.md) and upstream module terms before redistribution.

The CI instrumentation opens native Overview, Apps and Settings, checks port 8800 is initially closed, starts the service, waits for an HTTP response and checks shutdown. This is a smoke test. It does not operate a camera, access external accounts or install every catalog entry.
