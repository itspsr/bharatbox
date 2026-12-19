# Ghar ka backup

Choose one edition. They have independent storage and accounts.

## Photo inbox

1. Get a [portable package](https://github.com/itspsr/bharatbox/releases) for your computer. Verify the exact filename against SHA256SUMS with sha256sum, shasum -a 256 on Mac or Get-FileHash on Windows. Unzip or copy to a private writable folder.
2. Run Start BharatBox. On Linux installed from DEB run bharatbox. Allow the local browser to open. Check free space. The QR is optional.
3. Choose QR dikhao, scan with the phone camera on trusted Wi-Fi, select JPG, PNG, WebP or MP4 up to 1 GB each and tap Backup shuru karo. Keep this tab open. Retry uses the current tab and live session only. Refresh the desktop to check files and choose Sharing band karo.

Close the terminal with Ctrl+C before ejecting. Keep the entire bharatbox_data directory. The DEB uses your home directory. No automatic import into the workspace. Do not upload IDs, financial records or private images to this unencrypted preview. If the browser fails to open, restart in a desktop session with the default browser enabled and 8754 available. A VPN or virtual network can cause the QR to select an unreachable address.

## Full workspace

Install Git and Docker Compose v2. In a terminal run

```sh
git clone https://github.com/itspsr/bharatbox.git
cd bharatbox
docker compose up -d --build --wait
curl -f http://localhost:8080/api/health
```

Open http://localhost:8080 and register locally before sharing. Use [phone setup](REMOTE_ACCESS.md). Test an ordinary photo first. For sensitive personal copies use Vault only after testing recovery with a disposable file. Keep the recovery key offline. Never run a volume purge to resolve startup errors. Use docker compose logs and docker compose stop. Review [backup](backup.md) before upgrading.
