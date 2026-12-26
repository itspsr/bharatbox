# Practice recovering one photo

Use a disposable Portable library and a separate test drive already set up in Backup Drive. Keep your real library disconnected. Run each test in a new practice folder. Keep the same terminal window open for the commands below.

1. Create a new practice folder. In Paint or another drawing app, draw a bright triangle on a blank canvas and save it as `triangle.png` there. Keep this original for comparison.
2. Start a fresh Portable instance in a separate writable location. Send the PNG as a file through Photo Drop and open the saved copy. Confirm the name is unchanged.
3. In Backup Drive, select the test library’s data folder and the prepared test disk. Check its repository ID, then run **Backup aur verify**. Stop if verification fails.
4. Choose **Date aur files chuno**, pick that snapshot and search for `triangle.png`. Choose **Preview aur verify**. Select the file and choose **Skip** for conflicts.
5. For selected-file export, create an empty folder named `recovered` inside the practice folder and select it. Choose **Chuni hui files restore karo**.
6. Open both images. From the practice folder, compare the files with one command below.

| System | Command | Passing result |
| --- | --- | --- |
| Windows PowerShell | `(Get-FileHash ./triangle.png).Hash -eq (Get-FileHash ./recovered/triangle.png).Hash` | True with no errors |
| macOS or Linux | `cmp triangle.png recovered/triangle.png && echo Match` | Match |

If either copy is missing or different, keep both copies and check the snapshot and file selection before retrying in a new empty folder. Keep your originals even after a successful test.

## Optional full restore with a tiny test image

Use a fresh test library for this second exercise. A full restore uses the latest backup and stores each image under its content hash. The selected-file instructions above use the original filename.

Create a new folder and a 69-byte white PNG. Stop if any command fails. On Linux or macOS, run this in Bash.

```bash
practice=$(mktemp -d) && cd "$practice" && pwd &&
printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC' | openssl base64 -d -A > sample-drill.png
```

On Windows, use PowerShell.

```powershell
$practice = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())) -ErrorAction Stop
Set-Location -LiteralPath $practice.FullName -ErrorAction Stop
Get-Location
[IO.File]::WriteAllBytes((Join-Path $practice.FullName 'sample-drill.png'), [Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC'))
```

1. Note the printed folder path. Repeat steps 2 and 3 above with `sample-drill.png` as a file. Do not create another backup before restoring.
2. Choose **Latest copy restore karo** and select the printed folder. The wizard creates `BharatBox-restored` inside it. Wait for success.
3. Compare the original with the recovered file from the same terminal. On Linux or macOS, use the following commands.

```bash
digest=$(openssl dgst -sha256 -r sample-drill.png | cut -d ' ' -f 1)
cmp sample-drill.png "BharatBox-restored/$digest" && echo Match
```

On Windows, use PowerShell.

```powershell
$digest = (Get-FileHash -LiteralPath ./sample-drill.png -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()
(Get-FileHash -LiteralPath "./BharatBox-restored/$digest" -Algorithm SHA256 -ErrorAction Stop).Hash -eq $digest
```

Expect `Match` or `True` with no errors. If the comparison fails, keep both copies for investigation. After success, leave the folder and remove only the disposable directory at the path printed for this run. Never delete the backup drive or your working library.

Thanks to [@Phantom6Paradise7](https://github.com/itspsr/bharatbox/pull/103) for proposing this drill.
