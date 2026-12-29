# Set up your home backup

Choose one edition. They have independent storage and accounts.

## Photo inbox

1. Get a [portable package](https://github.com/itspsr/bharatbox/releases/tag/v3.0.0-beta.1) for your computer. Verify the exact filename against SHA256SUMS with sha256sum, shasum -a 256 on Mac or Get-FileHash on Windows. Unzip or copy to a private writable folder.
2. Run Start BharatBox. On Linux, launch the DEB with bharatbox or allow the downloaded AppImage to run as a program. The DEB and AppImage keep data under your home folder. Allow the local browser to open. Check free space. The QR is optional.
3. Choose QR dikhao and use Scan server QR inside the matching BharatBox app on the same private Wi-Fi. Choose one JPG, PNG, WebP or MP4 up to 1 GB. Keep the app open. Refresh the computer, open your copy and choose Sharing band karo.

Close the terminal with Ctrl+C before ejecting. Keep the entire bharatbox_data directory. The DEB uses your home directory. No automatic import into the workspace. Do not upload IDs, financial records or private images to the photo inbox. If the browser fails to open, restart in a desktop session with the default browser enabled and 8754 available. A VPN or virtual network can cause the QR to select an unreachable address.

## Full workspace

Install Git, Docker Compose v2 and Python 3. For the new polish source candidate, Linux/macOS can use `./install.sh --dry-run`, then `./install.sh` to start locally. On Windows use the local-only `install.ps1` with Docker Desktop. Choose separate existing, empty directories for a fresh Windows installation with
`./install.ps1 -DryRun -DbPath D:/bb-db -DataPath E:/bb-files` (replace the example
paths). Run again without `-DryRun` to start. The installer preserves the original
configuration on re-run and never removes data on `-Uninstall`. Real Docker Desktop
filesystem and drive behavior remains Untested. The phone pairing QR is available
in Settings after opening the server locally. Existing installations should follow [Safe updates](SAFE_UPDATES.md). For the standard manual method, in a terminal run

```sh
git clone https://github.com/itspsr/bharatbox.git
cd bharatbox
docker compose up -d --build --wait
curl -f http://localhost:8080/api/health
```

Open <http://localhost:8080> and register locally before sharing. Use [phone setup](REMOTE_ACCESS.md). Test an ordinary photo first. For sensitive personal copies use Vault only after testing recovery with a disposable file. Keep the recovery key offline. Never run a volume purge to resolve startup errors. Use docker compose logs and docker compose stop. Review [backup](BACKUP.md) before upgrading.

## Practice recovery

Before using family photos, [restore a disposable sample image](RECOVERY_DRILL.md) with the desktop Backup Drive wizard.

## Recommended setup guides

- [HTTPS](HTTPS.md) and [private family access](TAILSCALE.md)
- [Optional public share links](CLOUDFLARE_TUNNEL.md)
- [Storage layout](STORAGE_LAYOUT.md) and [power recovery](POWER_RECOVERY.md)
- [Drive health](SMART_ALERTS.md), [Restic backups](BACKUP_RESTIC.md), [safe updates](SAFE_UPDATES.md)
- [Mobile sync](MOBILE_SYNC.md) and [browser installation](PWA_INSTALL.md)

## Quick guide

**हिन्दी** — पहले ./install.sh --dry-run चलाएँ। ड्राइव का स्थान और पोर्ट जाँचें। फिर इंस्टॉल करके एक छोटी फ़ाइल खोलें।

**Hinglish** — Pehle ./install.sh --dry-run chalayein. Drive ka path aur port check karein. Install ke baad ek chhoti file kholein.
