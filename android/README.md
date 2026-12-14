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
- Applies BT Home's selected home wallpaper through `WallpaperManager`; wallpaper images are packaged from the shared `../web/wallpapers/` directory.
- Monitors a user-enabled battery threshold in a visible foreground service and posts an alert when notification permission and the alert channel are enabled. Android and HyperOS may still restrict background work.
- Reads active media sessions and sends play/pause/skip commands only after the user enables BT Home in Notification access settings.
- Opens compatible installed Music and Phone apps for the shelf shortcuts. A separate BT Player and custom BT Dialer are not included.
- Fetches an Open-Meteo forecast for a city the user manually enters and explicitly requests; no location permission is used.
- Opens allowlisted Android Settings screens. It does not silently alter system navigation, brightness, other apps, caches, or thermal limits.

The media listener is permission-gated and does not inspect notification text. The web content is packaged locally; external navigation is blocked.

## Current boundaries

The browser prototype has simulated sensor values. In the Android shell, battery and thermal readings come from Android APIs, but an exact CPU/system temperature is not promised. Battery reminders use a user-enabled special-use foreground service with an ongoing notification; delivery depends on notification permission and battery-manager behavior. There is no guaranteed autostart after reboot, and HyperOS may stop the service. Weather uses a manually entered city and sends it to Open-Meteo only after the user requests a forecast. Cloud AI and weather-triggered system changes are not connected.

The coding sandbox has no local JDK/Android SDK. An earlier GitHub Actions run assembled and uploaded a debug APK; the current unbuilt source edits need a fresh Android build. Successful branch builds publish a public prerelease APK asset. No APK has been installed or tested on a Redmi 14C; verify permissions, background behavior, wallpaper application, and app launching on the device.
