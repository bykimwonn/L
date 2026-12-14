# BT Home — product direction and requirements

## Product direction

BT Home is an Android-first launcher for the Redmi 14C, with a small family of companion features: **BT Island**, **BT Shelf**, **BT Care**, and optional **BT AI**. Take broad design cues from Pixel, Samsung, Xiaomi, iPhone, Huawei, and Linux, but create an original BT identity. Aim for feature parity where public Android APIs and the device allow it; do not claim access to OEM-only or privileged system features.

## Non-negotiable home-screen behavior

- **No app drawer.** Do not require opening a drawer to find installed apps.
- Show installed apps directly across one or more home pages in a clean, configurable grid. Use folders and page indicators to keep larger app collections organized.
- Support long-press drag-and-drop to move apps, reorder pages, make folders, and place widgets.
- Offer optional auto-organization (for example: alphabetical, category, or most-used). It must be user-controlled and reversible; it must not unexpectedly overwrite the user's manual layout.
- Allow a hybrid mode: preserve manually positioned apps while offering a configurable place for newly installed apps.
- Keep optional search on the home screen; search must not open an app drawer.
- Put launcher and companion-feature controls in **BT Settings**, reachable from a home-screen Settings icon or shortcut. Do not crowd the home pages with every feature's controls.

## BT Settings sections

1. **Appearance:** light/dark themes, colors, icon packs, icon size, labels, grid size, wallpaper, animation and accessibility options.
2. **Home & apps:** page/grid layout, folders, manual/auto/hybrid organization, new-app placement, search and widget settings.
3. **BT Island:** media, Bluetooth-device, call and alert cards; position, appearance and permissions.
4. **BT Shelf:** shortcuts, edge/gesture behavior, layout and optional overlay permission.
5. **BT Care:** battery thresholds and alert sound, available thermal status, weather cards and user-approved suggestions.
6. **Gestures & system shortcuts:** launcher gestures and links to Android settings where direct system control is unavailable.
7. **BT app integrations:** BT Player, BT Dialer and future BT apps.
8. **AI & privacy:** opt-in status, data shared, retention and suggestion controls.
9. **Permissions & diagnostics:** clear explanations of permissions, HyperOS background behavior and a test/status page.

## Companion behavior

- **BT Player:** publish standard Android media-session controls so BT Island can show track information and play/pause/skip actions.
- **BT Dialer:** use Android's dialer/telecom integration for full call controls; request the default-dialer role only when the user chooses to enable that integration.
- **BT Island:** compact by default; expand for media or other useful actions. Ask for notification/overlay access only when the user enables the relevant feature.
- **BT Shelf:** make the in-launcher shelf reliable first. A system-wide edge overlay is optional because it needs special permission and can conflict with Android back gestures.
- **BT Care:** prefer event-driven, low-battery monitoring. Give clear alerts and settings shortcuts; do not advertise fake cache cleaning or memory boosting.
- **BT AI:** optional and advisory by default. Keep device data local unless the user explicitly enables a network feature; never put a private API key in the Android client.

## Android and Redmi 14C limits

A normal third-party launcher can replace the home screen after the user selects it as the default Home app. It cannot automatically replace the OEM lock screen, own Android's system navigation, clear every other app's cache, force-stop arbitrary apps, or change protected thermal/performance policies. Some settings actions may be offered as user-approved requests or shortcuts, but HyperOS and Android version differences matter.

Battery percentage and notifications are practical targets. Exact CPU temperature is not guaranteed; use public thermal status where available, and label any accessible battery-temperature reading accurately. Brightness changes, overlays, background reminders, and call/media access can require user-granted permissions and must be tested on the actual Redmi 14C / HyperOS build. A weather card can inform or suggest; it should not secretly close apps or alter protected system settings.

## Feature-parity rule

For each desired feature inspired by another launcher, record one of these implementation states before promising it:

- **Launcher/API:** supported directly by BT Home.
- **User permission / system hand-off:** possible only after an explicit permission or confirmation in Android settings.
- **OEM/system-only:** unavailable to a normal third-party launcher on this device; provide an honest shortcut or safe alternative rather than claiming parity.

Exact feature sets vary by phone model, operating-system release, region and hardware. Treat the latest OEM launchers as a feature checklist, not a guarantee that every system-level behavior can be copied onto the Redmi 14C.

## First implementation sequence

1. Default Home app, app grid/pages, folders, search, manual placement and reversible auto-organization.
2. Themes, widgets, BT Settings and the in-launcher BT Shelf.
3. BT Player media-session integration and battery-threshold notifications.
4. BT Island expansion, BT Dialer role integration and permission-tested overlays.
5. Weather suggestions, thermal status and optional privacy-first AI.

## Current implementation status

- Browser preview: no-drawer home pages, in-place search, manual drag-to-reorder, app folders, A–Z/category/most-used organization, themes, wallpaper previews, BT Island preview, BT Shelf, BT Settings and battery threshold controls.
- Android shell source: default Home intent, launchable-app discovery/launch, package-change refresh, larger app icons and category metadata, user-selected system Home wallpapers, permission-gated media-session controls, a built-in local-file BT Player with a standard media session, a BT Dialer keypad that hands off to Android's Phone app, a user-enabled battery-threshold foreground service, and an `AppWidgetHost` flow that opens Android's widget picker, runs provider setup, persists selected widgets, and displays them in a scrollable home-screen slot. Standard widget providers supply their own UI and behavior; OS permissions, provider support, notification-channel, and HyperOS background restrictions still apply.
- Weather: a manually entered city can be sent to Open-Meteo only after an explicit forecast request; no GPS permission is used. Cloud AI and automatic system-setting changes are not connected. Browser sensor values are demos.
- Validation: `npm run check`, `git diff --check`, Android XML parsing, and Java syntax parsing pass. Hosted `:app:assembleDebug` succeeded for `bdaa2d1d466863911ea4dbce2a044c55e441fe86`; the [installable debug APK](https://github.com/bykimwonn/L/releases/download/bt-home-debug-bdaa2d1d4668/BT-Home-debug.apk) is published. This environment has no Redmi 14C/HyperOS device, so runtime behavior remains unverified. Full default-dialer/in-call role integration, freeform widget positioning/resizing, system-wide Island/Shelf overlays, reboot autostart guarantees, and OEM-only controls remain outside the current implementation.

## Design concepts

- Main no-drawer home: `bt-home-no-drawer.png`
- Expanded music island: `bt-island-concept.png`
- Care & automations settings: `bt-care-concept.png`
