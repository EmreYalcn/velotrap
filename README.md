<div align="center">

  <img src="docs/assets/logo.png" alt="Velotrap Liquid Glass Logo" width="112" height="112" />

  # Velotrap

  **Apple Liquid Glass Multi-Threaded Download Accelerator & Universal 4K Media Grabber**

  [![Release](https://img.shields.io/badge/release-v3.1.53-94c73d.svg?style=for-the-badge)](https://github.com/EmreYalcn/velotrap/releases)
  [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)
  [![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Linux%20%7C%20Windows-lightgrey.svg?style=for-the-badge)](https://github.com/EmreYalcn/velotrap)
  [![Electron](https://img.shields.io/badge/Electron-33.2.0-47848F?style=for-the-badge&logo=electron)](https://www.electronjs.org/)
  [![React](https://img.shields.io/badge/React-18.3.1-61DAFB?style=for-the-badge&logo=react)](https://react.dev/)
  [![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)

  <p align="center">
    <a href="#about">About</a> •
    <a href="#key-features">Key Features</a> •
    <a href="#screenshots">Screenshots</a> •
    <a href="#browser-extension-setup">Browser Extension</a> •
    <a href="#building-from-source">Build from Source</a> •
    <a href="README.tr.md">Türkçe Dokümantasyon 🇹🇷</a>
  </p>

</div>

---

## 🚀 About

**Velotrap** is a modern, open-source, **Apple Liquid Glass** download manager and universal 4K media grabber for macOS, built with **Electron**, **TypeScript**, and **React**.

It accelerates downloads with up to **32 parallel connections**, supports **4K/2160p**, **Clip Range Trimming**, **YouTube, Vimeo, TikTok, X, Instagram, Dailymotion, and HLS (`.m3u8`)** streams, and pairs with a **Manifest V3 Chrome Extension** featuring a compact Liquid Glass video hover pill that auto-launches the desktop app on click. Hardened with Electron `sandbox: true`, strict extension-only local API origin checks, shell-free subprocess execution, and strict TLS verification.

---

## ✨ Key Features

| Feature | Description |
| :--- | :--- |
| ⚡ **16x Multi-Thread Acceleration** | Slices files into dynamic contiguous byte ranges and downloads them in parallel over independent TCP sockets. |
| 🎬 **Universal Video Sniffer** | Captures HLS (`.m3u8`) playlists and segmented video streams directly from web players in real-time. |
| 🎵 **1-Click 320kbps MP3 Converter** | Seamlessly converts video streams into pristine 320 kbps MP3, 256 kbps M4A, or lossless WAV audio with FFmpeg. |
| 🧩 **Manifest V3 Chrome Extension** | Sleek video overlay widget and popup menu with real-time stream counter and quality selector. |
| 🌐 **Bilingual (English & Turkish)** | Native internationalization (`en` and `tr`) that synchronizes live between desktop and browser extension. |
| 🎨 **Modern Dark UI** | Dark glassmorphism dashboard built with Tailwind CSS, Lucide icons, real-time speed graphs, and category filters. |
| 📋 **Smart Clipboard Monitor** | Automatically detects copied media URLs and prompts for immediate download. |
| 🛡️ **100% Private & Open Source** | Zero tracking, no ads, no telemetry. Operates entirely locally on your machine. |

---

## 📸 Screenshots

<div align="center">

### 🖥️ Desktop Dashboard
<img src="docs/assets/screenshot-desktop.png" alt="Velotrap Desktop App" width="90%" style="border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.5);" />

<br/><br/>

### 🧩 Chrome Extension Popup & Compact Liquid Glass Video Overlay
<table width="100%">
  <tr>
    <td width="40%" align="center">
      <b>Liquid Glass Extension Popup</b><br/><br/>
      <img src="docs/assets/screenshot-ext-tr.png" alt="Velotrap Extension Popup" style="border-radius: 12px;" />
    </td>
    <td width="60%" align="center">
      <b>Compact Liquid Glass Video Hover Pill & Quality Menu</b><br/><br/>
      <img src="docs/assets/screenshot-overlay.png" alt="Velotrap Video Overlay" style="border-radius: 12px;" />
    </td>
  </tr>
</table>

</div>

---

## ⚡ Quick Start (macOS)

### 1. Download Pre-built Release
Download the latest macOS disk image (`.dmg`) from our [GitHub Releases](https://github.com/velotrap/velotrap/releases):

* **Apple Silicon & Intel DMG**: `Velotrap_3.1.11.dmg`

Open the `.dmg` file and drag **Velotrap** into your `/Applications` folder.

---

## 🧩 Browser Extension Setup

To enable video stream sniffing and 1-click web downloads:

1. Launch **Velotrap**.
2. Open **Google Chrome** (or any Chromium browser: Brave, Edge, Arc, Opera, Vivaldi).
3. Navigate to:
   ```text
   chrome://extensions/
   ```
4. Enable the **Developer mode** toggle in the top-right corner.
5. Click **Load unpacked** (*Paketlenmemiş öge yükle*).
6. Select the `browser-extension` folder inside the Velotrap installation (or copy the path directly from Velotrap's Settings dialog).
7. The extension icon will now appear in your browser toolbar with a green status indicator: **● Velotrap Connected**.

---

## 🛠️ Building from Source

### Prerequisites
* **Node.js**: v18.0.0+ (or [Bun](https://bun.sh) v1.0+)
* **npm** or **bun**
* **Git**
* **FFmpeg** (recommended for media processing)

### Installation Steps

```bash
# 1. Clone the repository
git clone https://github.com/velotrap/velotrap.git
cd velotrap

# 2. Install dependencies
bun install
# or: npm install

# 3. Build Electron backend and Vite frontend
bun run build:electron
bun run build:vite

# 4. Run the application
bun start
# or: npm start
```

### Packaging macOS DMG
To generate a standalone `.app` bundle and an Apple `.dmg` disk image:

```bash
npm run package:mac
```
The compiled installer will be output to `release/Velotrap.dmg`.

---

## 🧪 Testing

Run the automated download engine test suite verifying HTTP range requests, 8-connection concurrent chunk integrity, SHA256 checksums, and HLS playlist stream parsing:

```bash
npm test
# or: node --test tests/engine.test.mjs
```

---

## 🏛️ Architecture Overview

Velotrap operates via a decoupled architecture:

```
┌─────────────────────────────────┐      HTTP (127.0.0.1:46890)      ┌─────────────────────────────────┐
│     Google Chrome Extension     │ ◄──────────────────────────────► │    Velotrap Desktop Application │
│  - Network Request Sniffer      │                                  │  - Electron Main Process        │
│  - HTML5 Video Hover Widget     │                                  │  - 16x Parallel Download Engine │
│  - Quick MP3 Action Popup       │                                  │  - yt-dlp & FFmpeg Pipeline     │
└─────────────────────────────────┘                                  │  - React 18 / Tailwind GUI      │
                                                                     └─────────────────────────────────┘
```

For comprehensive details on stream capture, socket pooling, and file assembly, see [ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 🤝 Contributing

Contributions of all types are welcome! Please check out [CONTRIBUTING.md](CONTRIBUTING.md) for development workflows, guidelines, and PR procedures.

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">
  <sub>Engineered with ❤️ by the Velotrap Open Source Community.</sub>
</div>
