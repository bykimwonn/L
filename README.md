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
- refreshing the home grid when apps are installed or removed;
- reading battery percentage and public thermal status (and battery temperature when exposed);
- opt-in low-battery notifications while the launcher process is active;
- optional active-media controls after the user grants notification-listener access;
- links to Android's own Display, Battery, Bluetooth, Accessibility and default-app settings;
- manual-city weather forecasts from Open-Meteo, fetched only after the user opts in and taps Get forecast (no GPS permission).

Open `android/` in Android Studio with JDK 17 and Android SDK 35, build, and install on the Redmi 14C. Then choose **BT Home** in Android's default Home app settings. HyperOS background restrictions and permission prompts should be tested on the actual phone. The `.github/workflows/android-apk.yml` workflow builds a debug APK on this branch, keeps a 30-day Actions artifact, and publishes a public prerelease APK download for successful builds.

The hosted Android build has successfully compiled and packaged an installable debug APK; it has not been installed or device-tested on the Redmi 14C. The Android source is an initial implementation shell, not a claim of verified HyperOS behavior. Cloud AI and full weather-triggered system automation are not connected yet; BT Care explains unavailable data rather than inventing it.

## Checks

```sh
npm run check
```

See [`BT_HOME_REQUIREMENTS.md`](BT_HOME_REQUIREMENTS.md) for the product rules and Android capability boundaries. The concept images are in the repository root.
