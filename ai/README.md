# Optional offline photo analysis

This experimental Python 3.11+ command is disabled by default. Run it on your own computer against a trusted BharatBox origin. It requests your account's previews and runs local inference in memory. Terminal output includes filenames and IDs. Use only with consent. Similarity groups can be inaccurate and should never establish identity.

## Setup

Install the packages below in a virtual environment. Supply trusted, licensed local weights. No model weights ship here. A CLIP directory must contain a compatible Hugging Face model, tokenizer and image processor. Face matching requires OpenCV YuNet detection and SFace recognition ONNX files.

```sh
python -m pip install requests numpy opencv-python-headless torch 'transformers>=4.48,<5' pillow
```

## Run from the repository root

Set `EMAIL` and the model paths for your chosen command. Run either search or face grouping.

```sh
python ai/photos.py --email "$EMAIL" --query 'mountain lake' --clip "$CLIP_DIR"
python ai/photos.py --email "$EMAIL" --faces "$YUNET" "$SFACE"
```

The default origin is <http://localhost:8080>. Pass `--origin` with your trusted HTTPS origin for remote use. The command prompts for login details, ranks the top 20 previews or reports repeated face groups, then exits. It reprocesses photos each run. Model inference has not been verified with real weights.

## People in the web app

Use only with consent. Install the dependencies above and supply the local YuNet and SFace files. From the repository root, choose a new output path outside the repository.

```sh
python ai/photos.py --email "$EMAIL" --faces "$YUNET" "$SFACE" --people "$HOME/people.json"
```

In **Photos → People**, select that JSON file. It contains grouped photo IDs without faces, names or feature vectors. Keep it private and delete it when finished. Only repeated matches from your current library appear. Leaving Photos clears the browser selection. Rerun after changing photos. Similar faces can be grouped incorrectly.

### Automatic local face grouping

Append `--watch 300` to the existing `--faces` and `--people people.json` command. Keep it running on a trusted computer with local models installed. Each change to the list of photo IDs or names triggers a fresh scan. Import the newest timestamped JSON in Photos → People. Old snapshots stay on disk until you delete them. Ctrl+C ends the worker. Sign in again after session expiry.

## Family album scope

For a consented test album owned by your account, append `--album ALBUM_UUID --family-consent` to a local query or face command. The client reads your account's photo list, then filters by album before downloading previews. Only include people who agreed. Removing a photo excludes it on the next scan. Previously exported snapshots must be removed separately. Results remain private unless you share them yourself. This experiment does not create family accounts or change server access.

## Search results in Photos

To inspect a local CLIP ranking in the browser, export a new private results file:

```sh
python ai/photos.py --email "$EMAIL" --query 'beach photos' --clip "$CLIP_DIR" --results "$HOME/photo-matches.json"
```

In **Photos → Collections → Offline AI search**, select the exported JSON.
The browser shows up to 100 ranked IDs still present in your unarchived library.
This uses the actual model ranking rather than pretending filename matches are
AI results. The file contains your query and photo IDs, not image data,
filenames, model vectors or credentials. Keep it private and delete it when
finished. Leaving Photos clears the imported ranking.

The optional CLI does not keep a permanent vector index. Running another query
processes previews again. Unscoped queries and face scans skip archived items;
scope to a consented album to process its explicit members instead. The browser
import always excludes archived items. Model inference quality, Hindi queries
and hardware acceleration have not been verified with real model weights.
