# Native language review needed

The new command palette and loading/error copy in `apps/web/app/polish-copy.ts` shares the same keys in English, Hindi and Hinglish.

- palette, search, help
- upload, folder, note, sheet, settings
- theme, language, empty, failed
- loading, close, folderFail, retry, workspaceError

Please check tone, readability, screen-reader pronunciation and terminology on a phone and desktop. Automated key parity is not a substitute for native review. Existing screens and new admin/PWA/WebDAV copy still require broader translation coverage.

Review the full Hindi and Hinglish homepages, their README translations, language controls and Portable action labels. Check the words for locker, recovery and storage in context. Native review is pending for all Indian languages. The action dictionary covers only part of the application.

## 3.1 Hinglish restore glossary

Proposed wording for a consistent restore flow (native review pending):

| Action | Preferred Hinglish | Example |
| --- | --- | --- |
| Resume restore | Restore jahan ruka tha, wahin se jaari rakhein | Continue a paused restore of Photo.jpg. |
| Conflict | Same naam ki file pehle se maujood hai | Photo.jpg is already in the destination. |
| Skip | Chhod dein (existing file rakhein) | Do not replace Photo.jpg. |
| Keep both | Dono copies rakhein | Save another copy with a different name. |
| Overwrite | Maujooda file badlein | Replace Photo.jpg only after confirmation. |

Use these terms only where the underlying action has that behavior. In particular,
do not promise a resumable restore on platforms where it restarts from the beginning.

- Review the Hindi and Hinglish candidate notes in both localized READMEs and the health and online recovery summaries in HEALTH_ALERTS and BACKUP_RESTIC.

## Polish follow-up strings

- Photo change could not be confirmed. Previous view restored; refresh to check server state.
- Undo photo change
- Export next archived page (CSV)
- Restart export
- Preview unavailable: the server needs FFmpeg and FFprobe. Download the original or ask your administrator to check the worker.
- Updated Hindi and Hinglish README summaries for HTTP/video recovery and snapshot rollback.

- Command palette: Navigate results / नतीजे चुनें / Results select karo.
- Open selected result / चुना हुआ नतीजा खोलें / Selected result kholo.
- Search Drive / ड्राइव में खोजें / Drive mein khojo.
- Rename selection / चुनी हुई फ़ाइल का नाम बदलें / Selection ka naam badlo.
- Review the new export acknowledgment, archive limits and backup schedule status labels.

- Note change rejected. Previous view restored; your draft is saved locally.
- Retry saved change / Discard saved change.
- Review scheduled alert status messages in the host guide.

- Review the latest localized README and website polish candidate summaries; administrator backup, restore, alert and update action labels need native review.

- Review progressive gallery loading, Undo note/reminder/workbook change, conflict and restore-expiry messages, health threshold labels and integrity report status.
- Review the Hindi/Hinglish README and website candidate summaries for this follow-up.

- Review the expanded common workspace label dictionary (Drive, Photos, Notes, Reminders, Vault, health, backup and workbook toolbar). Vendor spreadsheet grid and some explanatory/error messages remain in English. Review the updated localized candidate homepages and READMEs.

- Review the 206 added workspace dictionary entries, including gallery collections and statuses, recovery/retention warnings, Vault, WebDAV, mobile pairing and PWA labels; confirm role labels, phrasing and safety-critical warnings with native Hindi/Hinglish reviewers.

- Review the additional spreadsheet ribbon and menu overlay (133 entries), including destructive/merge warnings and placeholder-bearing freeze commands. Formula help and uncommon vendor strings deliberately fall back to English.

### Photos and Sheets feedback

Review Hindi and Hinglish dates, duplicate labels, trash counts, incomplete restore
messages and workbook revision, delete and undo prompts. Keep {n} and {title}
unchanged. Check singular and plural selection with long filenames.
Review the gallery batch scope warning, older uploads and whole-library memory prompt in both languages.

Review the three candidate summaries and setup, recovery, mobile sync and update guidance, including the meaning of batch-scoped search.

Review UTC timing, retention opt-out, destination names and workbook conflict messages in Hindi and Hinglish.
