# Drive health

Install smartmontools using your host operating system's package manager. Some USB adapters do not expose drive health. An unavailable or unknown reading is not a healthy reading.

On the host, choose the correct drive and a private report directory that already exists. Example with a placeholder device path:

```sh
./scripts/smart-alert.sh /dev/your-drive /private/reports/smart.json
```

For a new optional health overlay, configure the existing data and report directories as described in `deploy/compose.health.yaml`; open Admin Health to read available summaries. A warning means verify backups and investigate. Schedule the host script with cron or a timer if desired. Email/Telegram alert delivery is not implemented; do not assume the dashboard sends notifications. Mock SMART results were tested; real disks and USB bridges are Untested.

## Quick guide

**हिन्दी** — अगर USB से रिपोर्ट नहीं मिलती तो ड्राइव की स्थिति अज्ञात है। चेतावनी पर पहले दूसरी कॉपी जाँचें।

**Hinglish** — USB se report na aaye to drive ki health unknown hai. Warning par doosri copy pehle check karein.
