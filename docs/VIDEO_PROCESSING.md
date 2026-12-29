# Video previews in the full server

Upload an MP4, M4V, MOV, MKV, WebM, AVI or 3GP file to Drive. Open the video in Photos. The original stays available while the worker makes a WebP poster and a smaller MP4. When ready, choose **Play smaller preview** to switch to H.264 video with AAC audio where the source includes sound. Switch back with **Play original**. Download always returns the original.

- The beta worker accepts inputs up to 1 GiB, five minutes, and 16,777,216 pixels per frame. Some containers or codecs may be unavailable. Processing also needs free temporary disk space for one input plus its preview. The preview must fit within 32 MiB.
- Previews target a 720 px long edge and 480 kb/s video. In Server health, **Space Saver** changes future jobs for the current account to 480 px and 240 kb/s. It never replaces or deletes originals. Previews consume additional server storage.
- Choose **Cancel preview** while waiting or encoding. Cancellation does not remove the source. Processing older photos also queues eligible videos, including cancelled ones. Pausing older jobs leaves new uploads active.
- Refresh Server health to see video counts and current encoding progress. The standard worker includes FFmpeg and FFprobe. If unavailable, check the worker deployment. The original can still be downloaded.
- The standard worker handles one job at a time, with one CPU, 768 MiB of memory and reduced process priority. A failed encode retries after 10 and 20 seconds. After a worker interruption a short recovery wait is needed before another attempt. The job starts encoding again from the original. It does not resume at a specific frame.

## Local synthetic check

A one-second 1920 × 1080 synthetic Matroska clip with silent audio produced a 19,291-byte Space Saver preview from 1,003,179 source bytes. Previous local run: 531 ms; repeat on December 27: 291 ms for processing after interrupting the encoder and retrying. This measures neither upload time nor performance on phones or Raspberry Pi. The full-server integration test measures upload and end-to-end time separately and compares the downloaded original byte for byte.

A dedicated disposable CI test passed at candidate head 910fa4d: a synthetic 45-second 1080p clip (42,073,885 bytes) was interrupted during real encoding, retried and produced a preview and poster. The restored original digest matched; two attempts, 53 seconds to recover. This is not a physical low-end laptop benchmark.

## Quick guide

**हिन्दी** — वीडियो अपलोड करके Photos खोलें। छोटी झलक तैयार होने तक मूल वीडियो उपलब्ध रहता है। प्रगति Server health में देखें।

**Hinglish** — Video upload karke Photos kholein. Preview bante waqt original available rahega. Progress Server health mein dekhein.
