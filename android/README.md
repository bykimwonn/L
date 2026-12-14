# BT Home Android shell

This is the native Home-app shell for the shared BT Home interface in `../web/`.

## Open and run

1. Install Android Studio with JDK 17 and Android SDK Platform 35.
2. Open this `android/` directory as a project and sync Gradle.
3. Run the `app` configuration on a device or emulator.
4. On the Redmi 14C, select **BT Home** as the default Home app in Android/HyperOS default-app settings.

The source uses the Android framework only (no AndroidX runtime dependency). Gradle will use the Android Gradle Plugin declared in `build.gradle`.

## Included native bridge

- Enumerates activities with `MAIN` + `LAUNCHER` and launches the selected component.
- Refreshes the app list when packages are installed, removed or changed.
- Reads battery level, Android thermal status, and battery temperature where exposed.
- Posts a user-configured threshold notification while `MainActivity` is running and notification permission is allowed. The notification channel's sound is controlled by Android settings.
- Reads active media sessions and sends play/pause/skip commands only after the user enables BT Home in Notification access settings.
- Fetches an Open-Meteo forecast for a city the user manually enters and explicitly requests; no location permission is used.
- Opens allowlisted Android Settings screens. It does not silently alter system navigation, brightness, other apps, caches, or thermal limits.

The media listener is permission-gated and does not inspect notification text. The web content is packaged locally; external navigation is blocked.

## Current boundaries

The browser prototype has simulated sensor values. In the Android shell, battery and thermal readings come from Android APIs, but an exact CPU/system temperature is not promised. A battery alert receiver is active while the Home activity is running; a future background monitor would need a separately designed, user-visible foreground service and HyperOS testing. Weather uses a manually entered city and sends it to Open-Meteo only after the user requests a forecast. Cloud AI and weather-triggered system changes are not connected.

The coding sandbox has no local JDK/Android SDK, but the GitHub Actions workflow has successfully assembled and uploaded a debug APK. Successful branch builds also publish a public prerelease APK asset so it can be downloaded without the authenticated Actions-artifact API. The APK has not been installed or tested on a Redmi 14C; verify HyperOS behavior on the device.
