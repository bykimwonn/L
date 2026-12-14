# BT Home

BT Home is a no-app-drawer Android launcher concept for the Redmi 14C: every launchable app appears on home pages, with manual placement, optional auto-organization, BT Island, BT Shelf, and BT Care.

## Interactive preview

Run the browser preview with Node.js (no npm packages required):

```sh
npm run dev
```

The preview opens as a responsive launcher lab. It includes a paged app grid, in-place search, manual drag-to-reorder, folder creation, A–Z/category/most-used sorting, light/dark themes, BT Island media controls, a shortcut shelf, BT Settings, and an opt-in manual-city weather forecast. Browser mode uses sample apps and sample battery state; it cannot launch the browser user's installed Android apps or read phone sensors.

## Android Home app source

The `android/` directory contains a native Android Home activity that packages the same UI in a WebView and bridges to Android for:

- querying and launching installed launcher activities;
- adding standard Android app widgets through the system widget picker, hosting configured widgets in a scrollable home-screen slot, and removing them with a long press;
- refreshing the home grid when apps are installed or removed;
- reading battery percentage and public thermal status (and battery temperature when exposed);
- user-selected home wallpapers (BT Graphite, Chessboard, and Liquid steel) through Android's wallpaper API;
- user-enabled low-battery reminders in a visible foreground service, subject to notification permission and Android/HyperOS background rules;
- a built-in BT Player for audio files the user selects, publishing a standard Android media session for Island controls;
- a BT Dialer keypad that hands numbers to Android's selected Phone app for final confirmation (without claiming default-dialer/in-call control);
- optional active-media controls after the user grants notification-listener access;
- links to Android's own Display, Battery, Bluetooth, Accessibility and default-app settings;
- manual-city weather forecasts from Open-Meteo, fetched only after the user opts in and taps Get forecast (no GPS permission).

Choose **BT Home** in Android's default Home app settings after installing it. The `.github/workflows/android-apk.yml` workflow builds a debug APK on this branch, keeps a 30-day Actions artifact, and publishes a public prerelease APK download for successful builds.

A fresh hosted Android build succeeded for commit `bdaa2d1d466863911ea4dbce2a044c55e441fe86`, assembling the BT Player, BT Dialer, media-progress and native widget-host changes. Download the [installable debug APK](https://github.com/bykimwonn/L/releases/download/bt-home-debug-bdaa2d1d4668/BT-Home-debug.apk) or view the [release notes](https://github.com/bykimwonn/L/releases/tag/bt-home-debug-bdaa2d1d4668). Actual Redmi 14C/HyperOS behavior remains unverified from this coding environment. BT Home does not promise survival against HyperOS process restrictions, automatic launch after reboot, or OEM-only controls. Cloud AI and full weather-triggered system automation are not connected; BT Care explains unavailable data rather than inventing it.

## Checks

```sh
npm run check
```

See [`BT_HOME_REQUIREMENTS.md`](BT_HOME_REQUIREMENTS.md) for the product rules and Android capability boundaries. The concept images are in the repository root.
