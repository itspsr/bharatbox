# BharatBox · v3.0.0-beta.1 · परीक्षण संस्करण

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/site/assets/social-hi.jpg">
  <img src="docs/site/assets/social-hi.jpg" width="880" alt="BharatBox">
</picture>

</div>

[![Release](https://img.shields.io/github/v/release/itspsr/bharatbox?include_prereleases)](https://github.com/itspsr/bharatbox/releases) [![Downloads](https://img.shields.io/github/downloads/itspsr/bharatbox/total)](https://github.com/itspsr/bharatbox/releases) [![Stars](https://img.shields.io/github/stars/itspsr/bharatbox)](https://github.com/itspsr/bharatbox) [![CI](https://img.shields.io/github/actions/workflow/status/itspsr/bharatbox/ci.yml)](https://github.com/itspsr/bharatbox/actions) [![License](https://img.shields.io/github/license/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/blob/main/LICENSE) [![Beta platforms](https://img.shields.io/badge/Beta-Android%20%C2%B7%20Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-08634B)](https://bharatbox.cloud/download.html)

[Website](https://bharatbox.cloud/hi/) · [Download](https://github.com/itspsr/bharatbox/releases/tag/v3.0.0-beta.1) · [Docs](docs/INSTALL.md) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md)

[English](README.md) · [हिन्दी](README.hi.md) · [Hinglish](README.hinglish.md)

अपने पुराने लैपटॉप और हार्ड डिस्क पर परिवार की तस्वीरें और दस्तावेज़ रखें। घर के वाई-फ़ाई पर चलाएँ। सॉफ़्टवेयर का कोई मासिक शुल्क नहीं है।

![Sheets · दो ब्राउज़र में एक साथ बदलाव](docs/site/assets/sheets.gif)

**3.1 स्मार्ट फैमिली क्लाउड बीटा — सोर्स की जाँच जारी है।** [काम और परीक्षण की स्थिति](docs/V3_1_BETA_STATUS.md), [स्थानीय AI](ai/README.md) और [Takeout तैयार करने की गाइड](docs/TAKEOUT.md) देखें। नया रिलीज़ प्रकाशित होने तक डाउनलोड पिछले 3.0 बीटा के हैं।

<details>
<summary>विषय सूची</summary>

[1](#why) भारतबॉक्स क्यों? · [2](#tools) सुविधाएँ · [3](#get) डाउनलोड · [4](#setup) पाँच मिनट में शुरुआत · [FAQ](#faq)

</details>

<div id="why"></div>

## सुझाया गया सेटअप — पोलिश सोर्स बीटा

SSD पर ऑपरेटिंग सिस्टम और डेटाबेस, HDD पर फ़ाइलें, परिवार की निजी पहुँच के लिए Tailscale और एक अलग Restic बैकअप रखें। प्रकाशित डाउनलोड अभी भी पुराना परीक्षण संस्करण है; 3.1 सोर्स अभी नई रिलीज़ नहीं है।

dde9eb36 पर पाँचों मुख्य CI जाँच सफल रहीं। इनमें WebDAV, 2 GiB अपलोड की पुनर्प्राप्ति और MinIO से 128 ऑब्जेक्ट वापस लाना शामिल था। दोनों Apple बिल्ड रद्द हुए। गैलरी एक बार में 20,000 तक रिकॉर्ड लोड करती है। खोज और डुप्लिकेट की गिनती इसी समूह तक सीमित हैं। पर्याप्त मेमोरी हो तो पूरी लाइब्रेरी लोड करें। 79 स्थानीय Node परीक्षण सफल रहे। 60 fps का लक्ष्य, असली उपकरण और ऑफ़साइट खाते अभी सत्यापित नहीं हैं। [3.1 Beta · जाँच](docs/POLISH_RELEASE_STATUS.md)

| सुविधा | स्थिति | गाइड |
| --- | --- | --- |
| इंस्टॉलर और ब्राउज़र ऐप | Beta | [इंस्टॉल](docs/INSTALL.md), [PWA](docs/PWA_INSTALL.md) |
| फ़ोन से ऑटो-अपलोड | Beta; फ़ोन Untested | [मोबाइल सिंक](docs/MOBILE_SYNC.md) |
| HTTPS और निजी नेटवर्क | सर्वर Untested | [HTTPS](docs/HTTPS.md), [Tailscale](docs/TAILSCALE.md) |
| अलग बैकअप और अपडेट | असली ड्राइव Untested | [बैकअप](docs/BACKUP_RESTIC.md), [अपडेट](docs/SAFE_UPDATES.md) |

## भारतबॉक्स क्यों?

- अपनी फ़ाइलें कहाँ रखें, यह आप तय करें।
- पुराने कंप्यूटर और डिस्क को फिर काम में लाएँ।
- पहले एक तस्वीर सहेजकर जाँचें।

<div id="tools"></div>

## सुविधाएँ

| सुविधाएँ | स्थिति | दायरा |
| --- | --- | --- |
| Drive · Photos · Notes · Reminders | Beta | घरेलू नेटवर्क |
| Vault · Sheets | Beta | बड़ी फ़ाइलों और साझा शीट की अलग प्रति रखें |
| Study Hub | Available | [Guide](docs/STUDY_HUB.md) |
| Android · USB · Pi | Untested | असली उपकरणों पर जाँच बाकी है |

## झलकियाँ

| जोड़ें | Vault | Sheets |
| --- | --- | --- |
| ![Connect](docs/site/assets/connect.webp) | ![Locker](docs/site/assets/locker.webp) | ![Sheets](docs/site/assets/collaborate.webp) |
| ![Photos illustration](docs/site/assets/photos.webp) | ![Vault illustration](docs/site/assets/vault.webp) | ![Sheets illustration](docs/site/assets/sheets.webp) |

3.0 का परीक्षण · ये रिकॉर्डिंग कंप्यूटर पर एक अस्थायी ड्राइव और नमूना फ़ाइलों से बनाई गई हैं।

| बैकअप ड्राइव | चुनी हुई फ़ाइलें वापस लाएँ |
| --- | --- |
| ![बैकअप ड्राइव](docs/site/assets/drive-setup.gif) | ![चुनी हुई फ़ाइलें वापस लाएँ](docs/site/assets/select-restore.gif) |

<div id="get"></div>

## डाउनलोड

**Android Pocket Server · v3.1.0-beta.3 · Build 24**  
[Android APK डाउनलोड करें](https://github.com/itspsr/bharatbox/releases/download/v3.1.0-beta.3/BharatBox-v3.1.0-beta.3-debug.apk) · [रिलीज़ की जानकारी](https://github.com/itspsr/bharatbox/releases/tag/v3.1.0-beta.3) · [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.1.0-beta.3/SHA256SUMS)

सिर्फ़ Android के लिए · Pocket Server का परीक्षण संस्करण। इंस्टॉल करने से पहले अपनी फ़ाइलों का बैकअप लें।

**v3.0.0-beta.1 · परीक्षण संस्करण** · [Release](https://github.com/itspsr/bharatbox/releases/tag/v3.0.0-beta.1) · [SBOM](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/sbom.json)

पहले एक नमूना फ़ोटो भेजकर देखें। मूल फ़ाइलें संभालकर रखें और एक अलग बैकअप बनाएँ।

| Platform | Install | SHA-256 |
| --- | --- | --- |
| Android · debug | [APK](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-debug.apk) · [AAB](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-debug.aab) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| iOS · unsigned archive | [XCArchive](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-unsigned.xcarchive.zip) · [Guide](docs/IOS_SIDELOAD.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| macOS DMG · unnotarized | [DMG](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-universal-unnotarized.dmg) · [Guide](docs/MACOS_GATEKEEPER.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| Windows EXE / ZIP | [EXE](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-portable.exe) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-windows-portable.zip) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| Linux DEB / ZIP / AppImage | [DEB](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-amd64.deb) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-linux-x64-portable.zip) · [AppImage](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-x86_64.AppImage) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| Docker v2.3.0 | [Guide](docs/INSTALL.md) | [SHA-256](docs/DOWNLOADS.md#container-digest) |
| Pendrive | [Guide](docs/PENDRIVE.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| Pi v2.3.0 · [Guide](docs/PI.md) | [ARM64 · Untested](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-pi-arm64-untested.img.xz) | [SHA-256](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |

<div id="setup"></div>

## पाँच मिनट में शुरुआत

1. [निर्देश](docs/INSTALL.md) के अनुसार सर्वर शुरू करें।
2. दोनों उपकरण एक वाई-फ़ाई से जोड़ें। फ़ोन से कंप्यूटर का क्यूआर कोड स्कैन करें।
3. एक तस्वीर भेजें और कंप्यूटर पर खोलें। मूल तस्वीर अभी रखें।

## मदद

[Remote access](docs/REMOTE_ACCESS.md) · [Backup & restore](docs/BACKUP.md) · [Pendrive](docs/PENDRIVE.md) · [Hotspot](docs/HOTSPOT_MODE.md) · [Family accounts](docs/FAMILY.md)

## तुलना

| सेवा | मुख्य उपयोग |
| --- | --- |
| BharatBox | अपने कंप्यूटर पर पारिवारिक संग्रह |
| Google Drive / Photos | क्लाउड पर फ़ाइलें और तस्वीरें |
| iCloud | ऐपल उपकरणों के बीच सिंक |
| DigiLocker | जारी किए गए दस्तावेज़ |

## v3.0 में नया

पोर्टेबल संस्करण अब बदलाव से पहले डेटाबेस की प्रति बनाता है। अंग्रेज़ी के साथ हिंदी और हिंग्लिश में भी मुखपृष्ठ पढ़ें। [Roadmap](ROADMAP.md)

### सीमाएँ

दोनों संस्करणों में खातों की सुविधाएँ अलग हैं। फ़ाइल खोलने का काम रुकने पर दोबारा शुरू करना पड़ सकता है। अलग प्रति रखें और उससे फ़ाइल वापस लाकर देखें।

## FAQ

<details>
<summary>क्या डिस्क भी मुफ़्त है?</summary>

डिस्क और बिजली का ख़र्च आपका है। सॉफ़्टवेयर का मासिक शुल्क नहीं है।

</details>

## समुदाय और सहायता

[Contribute](CONTRIBUTING.md) · [Good first issues](https://github.com/itspsr/bharatbox/labels/good%20first%20issue) · [Support](https://github.com/itspsr/bharatbox/issues) · [Family trials](marketing/FAMILIES.md) · [FOSS United](https://fossunited.org/)

[डेमो देखें](https://bharatbox.cloud/try.html) · [Indie Hackers](https://www.indiehackers.com/product/bharatbox)

## Contributors

- [@Phantom6Paradise7](https://github.com/Phantom6Paradise7) wrote a [beginner recovery drill](https://github.com/itspsr/bharatbox/pull/103) showing how to back up a test image, restore it to a separate folder, and compare both copies byte for byte.
- [@Divyanshgupta2580](https://github.com/Divyanshgupta2580) added a [desktop restore regression test](https://github.com/itspsr/bharatbox/pull/87) that checks files stay inside the selected folder.
- [@suirindo](https://github.com/suirindo) proposed a [Sheets CSV regression test](https://github.com/itspsr/bharatbox/pull/22) that checks whether Hindi text and quoted fields survive export and reimport.
- [@rishav-raj-genx](https://github.com/rishav-raj-genx) documented [Android setup options](https://github.com/itspsr/bharatbox/pull/21), comparing the on-device demo with a personal server.

[See all contributors](https://github.com/itspsr/bharatbox/graphs/contributors)

## BharatBox को सहयोग दें

सभी सुविधाएँ मुफ़्त हैं। स्वेच्छा से सहयोग करने के लिए बटन दबाएँ या QR कोड स्कैन करें।

**[Sponsor @itspsr on GitHub](https://github.com/sponsors/itspsr)**

[<img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60">](https://www.buymeacoffee.com/Bharatboxcloud)

[<img src="docs/buy-me-a-coffee-qr.png" alt="BharatBox · Buy Me a Coffee QR" width="210" height="210">](https://www.buymeacoffee.com/Bharatboxcloud)

[<img src="docs/ko-fi-button.svg" alt="Support on Ko-fi" width="217" height="60">](https://ko-fi.com/bharatboxcloud)

[<img src="docs/ko-fi-qr.png" alt="BharatBox · Ko-fi QR" width="205" height="205">](https://ko-fi.com/bharatboxcloud)

[Bitcoin](https://bharatbox.cloud/#support)

## Security

Report security issues privately by email.

## License

[AGPL-3.0](LICENSE) · [Art & recordings](ASSETS_LICENSES.md) · BharatBox · Made in India
