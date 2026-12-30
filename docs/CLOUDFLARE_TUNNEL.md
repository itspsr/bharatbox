# Cloudflare Tunnel (public share links only)

Prefer [private family access](TAILSCALE.md). Public sharing is optional, and must not expose your full workspace or admin area.

1. Create a free or existing tunnel in your own Cloudflare account. Choose an exact supported cloudflared image version and keep the tunnel credential in a private local file outside this repository.
2. Set the optional public share URL to your share hostname in your local configuration. Set the image selection and credential file path described in `deploy/cloudflared/compose.yaml` locally. Do not send or post credential files.
3. Start the dedicated share proxy using `docker compose -f compose.yaml -f deploy/cloudflared/compose.yaml up -d --build`. In the tunnel dashboard route only your share hostname to `http://share-proxy:8082`.
4. Configure reasonable request/rate limits in the dashboard for the public share routes. Feature availability depends on your account.
5. Test with a disposable share from a different network. Opening the public domain's workspace or settings must return 404. Revoke the sample link and confirm access stops.

A real tunnel, domain, rate-limit rules and public browser test are Untested. Turn the tunnel off if the checks fail.

**हिन्दी:** सिर्फ़ शेयर लिंक सार्वजनिक करें, पूरा निजी सर्वर नहीं।
**Hinglish:** Public sharing enable karne se pehle sample link aur private-page block check karo.
