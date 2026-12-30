# Known limitations · published previews and 3.1 candidate

- Use matching phone and desktop apps. Portable Photo Drop requires a foreground phone and expires after ten minutes. Keep originals.
- The full server has separate user accounts, quotas and sharing controls. Portable has separate storage, basic tools and a single reminder; family roles and account parity are incomplete. Do not point either at the other’s data.
- Android scheduled folders require the full server. Choose the folder again if the server changes. Reboot, battery saver and phone hotspot trials are pending.
- Desktop Vault needs temporary browser space and sufficient quota. For large files, retry encryption with the same original and credentials in the same browser. Temporary storage may require twice the input size. Decryption restarts. Use 2.3 or newer to open new large files. Older envelopes can still be opened.
- Live Sheets works in browser tabs. To test a private network invitation, a maintainer must first configure a dedicated private HTTPS proxy for Sheets. The QR permits editing for ten minutes. Keep offline tabs open until reconnected. Owners can restore the latest 200 recorded changes and checkpoints. Guest labels identify sessions, not people.
- The Backup Drive wizard needs an existing backup disk. Published 3.0 selective recovery stages the full snapshot. The 3.1 candidate streams selected objects and validates interrupted partial files. Real Restic and physical disk validation remain pending. Tray and offline update tools are separate desktop companions. Stop the app before updates. Physical removal and rollback trials remain pending.
- Regional control translations need community review. Some messages and editors are English only. Photo review can misclassify files. Trash retains the original bytes.
- Use the iOS developer archive for development only. The Pi lab image has no hardware results yet. The App Store and a Windows installer are planned.

## Language review

The preview Portable translation matrix covers selected controls, counts and dates. Community review is needed for Hindi, Tamil, Telugu, Marathi, Bengali, Gujarati and Hinglish. Editors and alerts still contain English and Hinglish. Please include the control name and suggested text without sharing personal files.

## 3.1 candidate

See [the verification tracker](V3_1_BETA_STATUS.md). Pocket remains a time-limited inbox, not an always-on server. Google Takeout can be staged offline, not automatically imported as application albums. Smart Photos metadata search and optional local model ranking are distinct features; model weights and inference quality have not been validated.
