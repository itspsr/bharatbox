# BharatBox · v2.3.0 Family Cloud Reliability · Beta

[English](README.md)

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/social.png">
  <img src="docs/social.png" width="690" alt="BharatBox · Family photos and a private locker">
</picture>

घर का अपना फोटो क्लाउड और फैमिली लॉकर। सॉफ्टवेयर के लिए ₹0/माह।

</div>

[![Release](https://img.shields.io/github/v/release/itspsr/bharatbox?include_prereleases)](https://github.com/itspsr/bharatbox/releases) [![Downloads](https://img.shields.io/github/downloads/itspsr/bharatbox/total)](https://github.com/itspsr/bharatbox/releases) [![Stars](https://img.shields.io/github/stars/itspsr/bharatbox)](https://github.com/itspsr/bharatbox) [![CI](https://img.shields.io/github/actions/workflow/status/itspsr/bharatbox/ci.yml)](https://github.com/itspsr/bharatbox/actions) [![License](https://img.shields.io/github/license/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/blob/main/LICENSE) [![Beta platforms](https://img.shields.io/badge/Beta-Android%20%C2%B7%20Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-08634B)](https://itspsr.github.io/bharatbox/download.html)

**[बिना खाते के डेमो खोलें](https://itspsr.github.io/bharatbox/try.html)** · [Website](https://itspsr.github.io/bharatbox/) · [Download](https://github.com/itspsr/bharatbox/releases) · [Docs](docs/INSTALL.md) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md)

पुराने लैपटॉप और हार्ड डिस्क पर अपनी फोटो लाइब्रेरी बनाएं। पहले घर के वाई-फाई पर एक फोटो भेजकर उसकी कॉपी खोलें।

[![भारतबॉक्स की झलक](docs/tour-preview.gif)](https://itspsr.github.io/bharatbox/try.html)

[30 सेकंड का वीडियो](docs/tour.mp4) · [स्क्रीनशॉट](docs/tour/workspace-small.webp)

<details>
<summary>विषय सूची</summary>

[Features](#features) · [Gallery](#gallery) · [Download](#download) · [Quick start](#quick-start) · [FAQ](#faq)

</details>

## Kyun BharatBox?

- मासिक सॉफ्टवेयर शुल्क नहीं। बिजली और डिस्क का खर्च अलग है।
- ओरिजिनल फाइल रखने की जगह खुद चुनें।
- पुराने कंप्यूटर का दोबारा इस्तेमाल करें।
- फोन जोड़ने के लिए आसान हिंग्लिश निर्देश।
- फाइलों के साथ परिवार की लिस्ट और रिमाइंडर रखें।

## Features

| Feature | Status | Notes |
| --- | --- | --- |
| Drive, Photos, Notes, Reminders, Sheets, Vault | Available | Docker Compose वाला पूरा सर्वर |
| Portable 2.3 | Beta | अलग स्टोरेज, बेसिक टूल और 24 सेल की शीट |
| Photo Drop | Beta | एक ही वर्जन का फोन ऐप खुला रखें |
| Vault | Beta | डेस्कटॉप पर 4 GiB तक, खाली जगह जरूरी |
| Live Sheets | Beta | साथ लिखें, कनेक्शन टूटे तो टैब खुला रखें। |
| Backup Drive / USB | Untested | अलग डेस्कटॉप टूल, असली डिस्क पर जांच बाकी। |
| Android | Beta | पूरे सर्वर के साथ फोल्डर बैकअप। |
| Pi image | Untested | हार्डवेयर पर परीक्षण बाकी। |

## Gallery

| Live Sheets · Desktop | Photo Drop · Desktop |
| --- | --- |
| ![Shared sample budget](docs/tour/live-sheet-22.png) | ![Phone setup in Hindi](docs/tour/pairing-22.png) |

| Notes | Reminders |
| --- | --- |
| ![Notes editor](docs/tour/notes.webp) | ![Family reminders](docs/tour/reminders.webp) |
| ![Sheet editor](docs/tour/sheets.webp) | ![Vault](docs/tour/vault.webp) |

![Backup Drive · 2.3](docs/tour/backup-23.png)

## Download

उसी रिलीज की SHA256SUMS सूची से फाइल मिलाएं। प्रीव्यू में कुछ पैकेज उपलब्ध नहीं हो सकते।

| Platform | Install | SHA-256 |
| --- | --- | --- |
| Android · debug | [APK](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-debug.apk) · [AAB](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-debug.aab) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| iOS · developer archive | [XCArchive](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-unsigned.xcarchive.zip) · [Guide](docs/IOS_SIDELOAD.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| macOS DMG | [DMG](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-universal.dmg) · [Guide](docs/MACOS_GATEKEEPER.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| Windows EXE / ZIP | [EXE](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-portable.exe) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-windows-portable.zip) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| Linux DEB / ZIP / AppImage | [DEB](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-amd64.deb) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-linux-x64-portable.zip) · [AppImage](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-x86_64.AppImage) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| Docker | [Guide](docs/INSTALL.md) | [SHA-256](docs/DOWNLOADS.md#container-digest) |
| Pendrive | [Guide](docs/PENDRIVE.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| Pi · [Guide](docs/PI.md) | [ARM64 · Untested](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-pi-arm64-untested.img.xz) | [SHA-256](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |

## Quick start

Portable 2.3 का लक्ष्य पांच मिनट है।

1. Start BharatBox in a writable folder. Laptop par app kholo.
2. Tap QR dikhao. Same Wi-Fi par BharatBox 2.3 app mein Scan server QR chuno.
3. Send one photo. Computer par refresh karke copy kholo aur sharing band karo.

## Remote access

पहले प्राइवेट कनेक्शन लगाएं। [Remote access](docs/REMOTE_ACCESS.md)

## Backup

दूसरी डिस्क से एक फाइल वापस लाकर देखें। [Backup](docs/BACKUP.md)

## Pendrive

ड्राइव निकालने से पहले ऐप बंद करें। [Plug and play](docs/PENDRIVE.md)

## Hotspot

[Router nahi hai?](docs/HOTSPOT_MODE.md)

## Comparison

Google Drive और Google Photos का विकल्प अपने कंप्यूटर पर चलाना चाहते हैं? डेमो में अस्थायी डेटा है। एक फोटो से शुरुआत के लिए Portable चुनें। सभी छह ऐप के लिए [Docker सर्वर](docs/INSTALL.md) लगाएं। दोनों की लाइब्रेरी अलग है। [MCP प्रीव्यू](mcp/README.md) पूरे सर्वर से जुड़ता है।

| BharatBox | Google Drive / Photos | iCloud | DigiLocker |
| --- | --- | --- | --- |
| अपना कंप्यूटर | गूगल क्लाउड | एप्पल डिवाइस सिंक | जारी दस्तावेज |

## What's new in v2.3

बड़ी फ़ाइल का Vault एन्क्रिप्शन वहीं से जारी करें। Sheets में नाम देकर कॉपी रखें। Backup Drive में तारीख और फ़ाइल चुनें।

## Roadmap

[2.3 milestones](ROADMAP.md) · [Known limitations](docs/KNOWN_ISSUES.md)

### Known limitations

Portable और पूरे सर्वर की लाइब्रेरी अलग हैं। ओरिजिनल संभालकर रखें।

उसी ब्राउज़र में मूल फ़ाइल और वही विवरण चुनें। फ़ाइल खोलने का काम रुकने पर शुरू से चलेगा। दोगुनी जगह खाली रखें। नई बड़ी फ़ाइलों के लिए 2.3 या नया संस्करण चाहिए।

## FAQ

<details>
<summary>पहले कैसे आजमाएं?</summary>

[Sample workspace](https://itspsr.github.io/bharatbox/try.html) · [Study Hub](docs/STUDY_HUB.md)

</details>

<details>
<summary>क्या ट्रांसफर के बीच ड्राइव निकाल सकते हैं?</summary>

कॉपी पूरी होने दें, ऐप बंद करें और सिस्टम से ड्राइव इजेक्ट करें।

</details>

## Contributing

[Good first issues](https://github.com/itspsr/bharatbox/issues?q=is%3Aopen+label%3A%22good+first+issue%22) · [FOSS United](https://fossunited.org/) · [Community](https://github.com/itspsr/bharatbox/discussions/34) · [Support](https://itspsr.github.io/bharatbox/#support) · [Family trials](marketing/FAMILIES.md)

## BharatBox को सहयोग दें

सभी सुविधाएँ मुफ़्त हैं। स्वेच्छा से सहयोग करने के लिए बटन दबाएँ या QR कोड स्कैन करें।

**[GitHub Sponsors पर सहयोग दें](https://github.com/sponsors/itspsr)**

<a href="https://www.buymeacoffee.com/Bharatboxcloud"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a>

<a href="https://www.buymeacoffee.com/Bharatboxcloud"><img src="docs/buy-me-a-coffee-qr.png" alt="BharatBox · Buy Me a Coffee QR" width="210" height="210"></a>

<a href="https://ko-fi.com/bharatboxcloud"><img src="docs/ko-fi-button.svg" alt="Support on Ko-fi" width="217" height="60"></a>

<a href="https://ko-fi.com/bharatboxcloud"><img src="docs/ko-fi-qr.png" alt="BharatBox · Ko-fi QR" width="205" height="205"></a>

[Bitcoin](https://itspsr.github.io/bharatbox/#support)

## Security

[सुरक्षा की समस्या GitHub पर निजी तौर पर बताएं।](SECURITY.md)

## License

[AGPL-3.0](LICENSE) · सभी योगदानकर्ताओं और परीक्षण करने वाले परिवारों का धन्यवाद।

[Made in India · BharatBox](https://itspsr.github.io/bharatbox/)
