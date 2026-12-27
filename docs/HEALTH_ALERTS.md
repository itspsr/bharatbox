# Health alerts

Open the administrator health view and refresh it. Check the report time before acting. Missing drive information is not a clean bill of health.

- Low space or a drive warning? Pause large imports and verify an independent copy before moving files.
- Overdue backup? Check the destination, run a backup and restore a sample into a new folder.
- Stuck processing? Check free space and worker availability before retrying.

Retention moves older events into an archive in the same database. Export the recent events in CSV or JSON before changing the policy. Archived pages can also be exported in CSV or JSON; choose Restart export to begin again. For optional archive pruning, set archive day/count limits and explicitly confirm each saved export page in the administrator view. Records that have not been confirmed are protected even when limits are exceeded. Pruning is permanent; keep the export outside the server. PostgreSQL may reuse freed space without shrinking files immediately.

## Scheduled notifications (Beta)

The Linux host can run the optional health notification dispatcher every five minutes from the Compose project directory. Configure Telegram, SMTP over TLS or an HTTPS webhook in the host service environment or the desktop application's supported OS credential store; no notification destination is configured by default. Only fixed health messages are sent. Run a manual test first:

```sh
python -m scripts.health_alerts --state /private/reports/alert-state.json --test
```

For recurring checks use the same command without `--test`. Add `--keyring` only when using a supported OS credential store. The scheduler keeps a six-hour cooldown per active condition and provider and retries failed deliveries with bounded backoff. A recovered condition resets its cooldown. The optional host helper exposes a Test alerts action in the administrator view. Provider settings remain on the host. Live provider delivery remains Untested; mock delivery and scheduler tests are not live delivery evidence.

**हिन्दी** — चेतावनी मिलने पर रिपोर्ट का समय देखें। फ़ाइलें हटाने से पहले दूसरे ड्राइव से एक कॉपी वापस लाकर जाँचें।

**Hinglish** — Warning aaye to report ka time dekhein. Delete karne se pehle doosri drive se ek file restore karke dekhein.
