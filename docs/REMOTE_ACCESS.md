# Ghar se bahar

For the full workspace only. Install Tailscale on both devices. Restrict access to family devices. Use Serve within your private network. Keep public Funnel off.

```sh
tailscale serve --bg http://127.0.0.1:8080
tailscale serve status
```

Complete the certificate prompt. Set PUBLIC_ORIGIN in the local .env to the reported https address without a trailing slash. Preserve existing values. Run docker compose up -d --build --wait. Open the private address, sign in, then Security settings → Connect Android phone. Scan inside the app, compare the address, sign in and pick a test folder. Do not scan a stranger's QR. Scheduled sync needs unmetered Wi-Fi, charging and a valid login. If a phone is lost, revoke its active session and remove the device from the private network.

Cloudflare Tunnel automation is planned. Never expose the portable inbox or use public forwarding for it.

## Desktop companion · Beta

On a dedicated computer, sign in to the full workspace first. Restrict your private network to family devices. Choose **Tailscale status** in Storage Hub, read the warning and select **Sharing on**. Check the private address before pairing. Use **Sharing off** when done. If another route already exists, the helper leaves it alone. Physical network validation is pending.
