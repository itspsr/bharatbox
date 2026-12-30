# Private access for your family

Tailscale is optional. Use it on the host and each approved family device. No public router port is required, including many JioFiber or Airtel CGNAT connections, where inbound port forwarding may not work.

1. Install the official Tailscale client on your server and phone, and sign in to your tailnet.
2. Enable MagicDNS and HTTPS in your Tailscale account. Check the server's exact HTTPS hostname.
3. For a fresh workspace, run `./install.sh --mode tailscale --domain your-server.example.ts.net --dry-run`, then repeat without dry-run. For an existing instance, follow the [upgrade guide](SAFE_UPDATES.md).
4. On the server run `tailscale serve --bg http://127.0.0.1:8080`. Confirm the HTTPS URL reported by the tool. Do not enable Funnel for private family access.
5. Connect the family phone to the same approved tailnet, open the HTTPS URL, then pair in BharatBox. Remove devices you no longer trust from both services.

Use the host client rather than a privileged Compose sidecar. Account, MagicDNS and real network validation are Untested. See [Remote access](REMOTE_ACCESS.md).

**हिन्दी:** घर के सर्वर और फ़ोन में Tailscale जोड़ें; दोनों को एक ही निजी नेटवर्क में रखें।
**Hinglish:** Family phone approve karo; public link ki zarurat nahi.
