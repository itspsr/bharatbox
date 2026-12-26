# HTTPS setup

For the full workspace, start with [installation](INSTALL.md). Local desktop testing at <http://localhost:8080> is supported; phones opening a raw LAN IP over HTTP may not have PWA installation, clipboard or Web Crypto. Do not use Vault or send credentials over an untrusted network.

## Caddy and your domain (Beta)

1. Point a hostname you control at your server. Confirm ports 80 and 443 are available and reachable. Do not expose the database or storage services.
2. From the source checkout run `./install.sh --mode caddy --domain cloud.example.com --dry-run`. Replace the example hostname; then repeat without the dry run if the choices are correct.
3. Open your HTTPS hostname on a second device and confirm the browser trusts the certificate before signing in. Keep the local backup.

The included Compose overlay requests and renews certificates. Existing installs must not replace their local configuration; use [safe updates](SAFE_UPDATES.md). Domain and certificate issuance require a real server (Untested here).

## Nginx Proxy Manager alternative

Use a supported installation of Nginx Proxy Manager, create a proxy host for your hostname to the BharatBox web service on a private network, enable a trusted certificate and redirect HTTP to HTTPS. Set the server's public URL to that exact HTTPS origin, and allow large upload requests. Do not forward the other services. Check login and one sample upload; exact proxy settings depend on your installation.

**हिन्दी:** फ़ोन पर HTTPS वाला पता खोलें। प्रमाणपत्र की चेतावनी आए तो आगे न बढ़ें।

**Hinglish:** Pehle trusted HTTPS check karo, phir login aur sample upload.
