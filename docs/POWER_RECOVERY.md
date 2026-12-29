# Power loss and recovery

Keep a second independent backup and practice restoring a test photo. For a home server, consider a UPS and configure the computer's firmware AC Power Recovery to Power On if appropriate. That choice is hardware-specific; check the manufacturer's guide.

Enable Docker to start at boot using your operating system's supported service settings. Existing services use restart policies; after power returns check the server health page, storage mounts, pending jobs and a sample file. The portable edition makes consistent database copies through its existing backup tools. Do not unplug any drive while a backup or restore is active.

Optionally configure Network UPS Tools (NUT) on supported hardware for graceful shutdown before the battery runs out. Physical sudden-power-loss and UPS tests are Untested.

## Quick guide

**हिन्दी** — बिजली लौटने पर ड्राइव, सर्वर की स्थिति और एक फ़ोटो जाँचें। UPS का परीक्षण उपकरण के निर्देशों के अनुसार करें।

**Hinglish** — Power lautne par drive, server health aur ek photo check karein. UPS test ke liye device ki guide dekhein.
