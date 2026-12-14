package com.bt.home;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.WallpaperManager;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.Collator;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Minimal native Android Home shell for BT Home.
 *
 * The web UI is a local, packaged asset. The bridge exposes launchable apps,
 * user-selected system wallpapers, public battery/thermal status, optional
 * media-session controls, battery-alert settings, and Android system hand-offs.
 */
public final class MainActivity extends Activity {
    private static final String BATTERY_CHANNEL_ID = "bt-care-battery";
    private static final int REQUEST_POST_NOTIFICATIONS = 4102;
    private static final int APP_WIDGET_HOST_ID = 0x425448;
    private static final int REQUEST_PICK_HOME_WIDGET = 4201;
    private static final int REQUEST_CONFIGURE_HOME_WIDGET = 4202;
    private static final String PREFS_NAME = "bt-home-native";
    private static final String HOME_WIDGET_IDS_KEY = "homeWidgetIds";

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService weatherExecutor = Executors.newSingleThreadExecutor();
    private WebView webView;
    private FrameLayout widgetOverlay;
    private ScrollView widgetScrollView;
    private LinearLayout nativeWidgetStack;
    private AppWidgetHost appWidgetHost;
    private AppWidgetManager appWidgetManager;
    private final Map<Integer, AppWidgetHostView> homeWidgetViews = new HashMap<>();
    private float homeWidgetLeft;
    private float homeWidgetTop;
    private float homeWidgetWidth;
    private float homeWidgetHeight;
    private float homeWidgetPixelRatio = 1f;
    private boolean homeWidgetBoundsKnown;
    private boolean homeWidgetsVisible = true;
    private boolean widgetHostListening;
    private int pendingWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private boolean pageReady;
    private boolean batteryReceiverRegistered;
    private boolean packageReceiverRegistered;
    private boolean thermalListenerRegistered;
    private PowerManager thermalPowerManager;
    private PowerManager.OnThermalStatusChangedListener thermalStatusListener;
    private boolean mediaListenerRegistered;
    private MediaSessionManager mediaSessionManager;
    private MediaSessionManager.OnActiveSessionsChangedListener mediaSessionsListener;
    private MediaController observedMediaController;
    private final MediaController.Callback mediaControllerCallback = new MediaController.Callback() {
        @Override public void onMetadataChanged(MediaMetadata metadata) { sendMediaStatusToPage(); }
        @Override public void onPlaybackStateChanged(PlaybackState state) { sendMediaStatusToPage(); }
        @Override public void onSessionDestroyed() { sendMediaStatusToPage(); }
    };

    private final BroadcastReceiver packageReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            mainHandler.postDelayed(() -> {
                refreshHomeWidgetViews();
                if (webView != null && pageReady) {
                    webView.evaluateJavascript("window.btRefreshApps && window.btRefreshApps()", null);
                    sendHomeWidgetsToPage();
                }
            }, 350);
        }
    };

    private final BroadcastReceiver batteryReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null || !Intent.ACTION_BATTERY_CHANGED.equals(intent.getAction())) return;
            sendDeviceStatusToPage();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBars();
        createBatteryNotificationChannel();
        appWidgetManager = AppWidgetManager.getInstance(this);
        appWidgetHost = new AppWidgetHost(this, APP_WIDGET_HOST_ID);
        createWebView();
    }

    private void configureSystemBars() {
        applySystemBarTheme(false);
    }

    private void applySystemBarTheme(boolean dark) {
        mainHandler.post(() -> {
            Window window = getWindow();
            int color = dark ? 0xFF101817 : 0xFFF6F5EF;
            window.setStatusBarColor(color);
            window.setNavigationBarColor(color);
            int flags = window.getDecorView().getSystemUiVisibility();
            if (dark) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            } else {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            window.getDecorView().setSystemUiVisibility(flags);
        });
    }

    private void createWebView() {
        webView = new WebView(this);
        webView.setBackgroundColor(0xFFF6F5EF);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setWebChromeClient(new WebChromeClient());

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true); // Required for the packaged android_asset entry point.
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        webView.addJavascriptInterface(new LauncherBridge(), "BTBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isPackagedAsset(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return url == null || !isPackagedAsset(Uri.parse(url));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageReady = true;
                sendDeviceStatusToPage();
            }
        });

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFFF6F5EF);
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        widgetOverlay = new FrameLayout(this);
        widgetOverlay.setClipChildren(false);
        widgetOverlay.setClipToPadding(false);
        root.addView(widgetOverlay, new FrameLayout.LayoutParams(-1, -1));
        widgetScrollView = new ScrollView(this);
        widgetScrollView.setFillViewport(false);
        widgetScrollView.setClipToPadding(true);
        widgetScrollView.setVerticalScrollBarEnabled(false);
        widgetScrollView.setOverScrollMode(View.OVER_SCROLL_IF_CONTENT_SCROLLS);
        GradientDrawable widgetClip = new GradientDrawable();
        widgetClip.setColor(0x00000000);
        widgetClip.setCornerRadius(dpToPixels(14));
        widgetScrollView.setBackground(widgetClip);
        widgetScrollView.setClipToOutline(true);
        widgetScrollView.setVisibility(View.GONE);
        nativeWidgetStack = new LinearLayout(this);
        nativeWidgetStack.setOrientation(LinearLayout.VERTICAL);
        nativeWidgetStack.setClipChildren(false);
        nativeWidgetStack.setClipToPadding(false);
        widgetScrollView.addView(nativeWidgetStack,
                new FrameLayout.LayoutParams(-1, ViewGroup.LayoutParams.WRAP_CONTENT));
        widgetOverlay.addView(widgetScrollView, new FrameLayout.LayoutParams(0, 0));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
                view.setPadding(0, bars.top, 0, bars.bottom);
                return insets;
            });
        }
        setContentView(root);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private boolean isPackagedAsset(Uri uri) {
        return uri != null
                && "file".equals(uri.getScheme())
                && "/android_asset/index.html".equals(uri.getPath());
    }

    private List<Integer> readHomeWidgetIds() {
        String encoded = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .getString(HOME_WIDGET_IDS_KEY, "");
        List<Integer> ids = new ArrayList<>();
        Set<Integer> seen = new HashSet<>();
        if (encoded == null || encoded.trim().isEmpty()) return ids;
        for (String value : encoded.split(",")) {
            try {
                int id = Integer.parseInt(value.trim());
                if (id >= 0 && seen.add(id)) ids.add(id);
            } catch (NumberFormatException ignored) {
                // Ignore a malformed preference entry without losing valid widget IDs.
            }
        }
        return ids;
    }

    private void writeHomeWidgetIds(List<Integer> ids) {
        StringBuilder encoded = new StringBuilder();
        Set<Integer> seen = new HashSet<>();
        for (Integer id : ids) {
            if (id == null || id < 0 || !seen.add(id)) continue;
            if (encoded.length() > 0) encoded.append(',');
            encoded.append(id);
        }
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                .putString(HOME_WIDGET_IDS_KEY, encoded.toString()).apply();
    }

    private String getHomeWidgetsJson() {
        JSONArray result = new JSONArray();
        if (appWidgetManager == null) return result.toString();
        for (int widgetId : readHomeWidgetIds()) {
            AppWidgetProviderInfo info;
            try { info = appWidgetManager.getAppWidgetInfo(widgetId); }
            catch (Exception ignored) { continue; }
            if (info == null) continue;
            try {
                JSONObject widget = new JSONObject();
                widget.put("id", widgetId);
                widget.put("minHeight", Math.max(110, info.minHeight));
                CharSequence label = info.loadLabel(getPackageManager());
                widget.put("label", label == null ? "Home widget" : label.toString());
                result.put(widget);
            } catch (Exception ignored) {
                // Skip a provider that cannot currently supply its metadata.
            }
        }
        return result.toString();
    }

    private void sendHomeWidgetsToPage() {
        if (webView == null || !pageReady) return;
        String widgets = getHomeWidgetsJson();
        webView.evaluateJavascript(
                "window.btWidgetsChanged && window.btWidgetsChanged(" + widgets + ")", null);
    }

    private void startHomeWidgetListening() {
        if (appWidgetHost == null || widgetHostListening) return;
        try {
            appWidgetHost.startListening();
            widgetHostListening = true;
            refreshHomeWidgetViews();
        } catch (Exception ignored) {
            widgetHostListening = false;
        }
    }

    private void stopHomeWidgetListening() {
        if (appWidgetHost == null || !widgetHostListening) return;
        try { appWidgetHost.stopListening(); }
        catch (Exception ignored) { }
        widgetHostListening = false;
    }

    private void refreshHomeWidgetViews() {
        if (appWidgetHost == null || appWidgetManager == null || nativeWidgetStack == null) return;
        List<Integer> storedIds = readHomeWidgetIds();
        Set<Integer> stored = new HashSet<>(storedIds);
        for (Map.Entry<Integer, AppWidgetHostView> entry : new ArrayList<>(homeWidgetViews.entrySet())) {
            if (!stored.contains(entry.getKey())) {
                View view = entry.getValue();
                if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
                homeWidgetViews.remove(entry.getKey());
            }
        }

        List<Integer> validIds = new ArrayList<>();
        for (int widgetId : storedIds) {
            AppWidgetProviderInfo info;
            try { info = appWidgetManager.getAppWidgetInfo(widgetId); }
            catch (Exception ignored) { info = null; }
            if (info == null) {
                AppWidgetHostView staleView = homeWidgetViews.remove(widgetId);
                if (staleView != null && staleView.getParent() instanceof ViewGroup) {
                    ((ViewGroup) staleView.getParent()).removeView(staleView);
                }
                try { appWidgetHost.deleteAppWidgetId(widgetId); } catch (Exception ignored) { }
                continue;
            }
            validIds.add(widgetId);
            AppWidgetHostView widgetView = homeWidgetViews.get(widgetId);
            if (widgetView == null) {
                try {
                    widgetView = appWidgetHost.createView(this, widgetId, info);
                    widgetView.setOnLongClickListener(view -> confirmRemoveHomeWidget(widgetId));
                    homeWidgetViews.put(widgetId, widgetView);
                    nativeWidgetStack.addView(widgetView);
                } catch (Exception ignored) {
                    // Keep the ID so Android can retry attaching the host view next time.
                }
            } else if (widgetView.getParent() != nativeWidgetStack) {
                if (widgetView.getParent() instanceof ViewGroup) {
                    ((ViewGroup) widgetView.getParent()).removeView(widgetView);
                }
                nativeWidgetStack.addView(widgetView);
            }
        }
        if (!validIds.equals(storedIds)) writeHomeWidgetIds(validIds);
        layoutHomeWidgetViews();
    }

    private boolean confirmRemoveHomeWidget(int widgetId) {
        AppWidgetProviderInfo info = appWidgetManager == null ? null : appWidgetManager.getAppWidgetInfo(widgetId);
        String label = "this widget";
        if (info != null) {
            try {
                CharSequence providerLabel = info.loadLabel(getPackageManager());
                if (providerLabel != null && providerLabel.length() > 0) label = providerLabel.toString();
            } catch (Exception ignored) { }
        }
        new AlertDialog.Builder(this)
                .setTitle("Remove widget?")
                .setMessage("Remove " + label + " from your BT Home screen?")
                .setNegativeButton("Keep", null)
                .setPositiveButton("Remove", (dialog, which) -> removeHomeWidget(widgetId))
                .show();
        return true;
    }

    private void removeHomeWidget(int widgetId) {
        List<Integer> ids = readHomeWidgetIds();
        ids.remove(Integer.valueOf(widgetId));
        writeHomeWidgetIds(ids);
        AppWidgetHostView view = homeWidgetViews.remove(widgetId);
        if (view != null && view.getParent() instanceof ViewGroup) {
            ((ViewGroup) view.getParent()).removeView(view);
        }
        try { appWidgetHost.deleteAppWidgetId(widgetId); } catch (Exception ignored) { }
        refreshHomeWidgetViews();
        sendHomeWidgetsToPage();
        Toast.makeText(this, "Widget removed", Toast.LENGTH_SHORT).show();
    }

    private void updateHomeWidgetBounds(double left, double top, double width, double height, double pixelRatio) {
        if (!Double.isFinite(left) || !Double.isFinite(top) || !Double.isFinite(width)
                || !Double.isFinite(height) || !Double.isFinite(pixelRatio)) return;
        homeWidgetLeft = (float) Math.max(0, left);
        homeWidgetTop = (float) Math.max(0, top);
        homeWidgetWidth = (float) Math.max(0, width);
        homeWidgetHeight = (float) Math.max(0, height);
        homeWidgetPixelRatio = (float) Math.max(0.5, Math.min(5.0, pixelRatio));
        homeWidgetBoundsKnown = homeWidgetWidth > 0 && homeWidgetHeight > 0;
        layoutHomeWidgetViews();
    }

    private int widgetHeightDp(AppWidgetProviderInfo info) {
        return Math.max(110, info == null ? 140 : info.minHeight);
    }

    private int dpToPixels(int dp) {
        return Math.round(dp * getResources().getDisplayMetrics().density);
    }

    private void layoutHomeWidgetViews() {
        if (widgetScrollView == null || nativeWidgetStack == null || widgetOverlay == null) return;
        List<Integer> ids = readHomeWidgetIds();
        for (int widgetId : ids) {
            AppWidgetHostView widgetView = homeWidgetViews.get(widgetId);
            if (widgetView == null) continue;
            AppWidgetProviderInfo info = appWidgetManager == null ? null : appWidgetManager.getAppWidgetInfo(widgetId);
            int heightDp = widgetHeightDp(info);
            LinearLayout.LayoutParams widgetParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dpToPixels(heightDp));
            widgetParams.bottomMargin = dpToPixels(8);
            widgetView.setLayoutParams(widgetParams);
            if (homeWidgetBoundsKnown && homeWidgetWidth > 0) {
                int widthDp = Math.max(1, Math.round(homeWidgetWidth / homeWidgetPixelRatio));
                try {
                    widgetView.updateAppWidgetSize(new Bundle(), widthDp, heightDp, widthDp, heightDp);
                } catch (Exception ignored) {
                    // Older providers may ignore size options; their host view remains usable.
                }
            }
        }
        if (!homeWidgetBoundsKnown || homeWidgetViews.isEmpty()) {
            widgetScrollView.setVisibility(View.GONE);
            return;
        }
        int overlayWidth = widgetOverlay.getWidth();
        int overlayHeight = widgetOverlay.getHeight();
        int left = Math.round(homeWidgetLeft * homeWidgetPixelRatio);
        int top = Math.round(homeWidgetTop * homeWidgetPixelRatio);
        int width = Math.min(Math.round(homeWidgetWidth * homeWidgetPixelRatio), overlayWidth - left);
        int height = Math.min(Math.round(homeWidgetHeight * homeWidgetPixelRatio), overlayHeight - top);
        if (width <= 0 || height <= 0 || left < 0 || top < 0) {
            widgetScrollView.setVisibility(View.GONE);
            return;
        }
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(width, height);
        params.leftMargin = left;
        params.topMargin = top;
        widgetScrollView.setLayoutParams(params);
        widgetScrollView.setVisibility(homeWidgetsVisible ? View.VISIBLE : View.GONE);
    }

    private void setHomeWidgetsVisible(boolean visible) {
        homeWidgetsVisible = visible;
        if (widgetScrollView != null) {
            widgetScrollView.setVisibility(visible && homeWidgetBoundsKnown && !homeWidgetViews.isEmpty()
                    ? View.VISIBLE : View.GONE);
        }
    }

    private void beginHomeWidgetPicker() {
        if (appWidgetHost == null || appWidgetManager == null) {
            Toast.makeText(this, "Android widgets are unavailable on this device.", Toast.LENGTH_SHORT).show();
            return;
        }
        if (pendingWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            Toast.makeText(this, "Finish choosing the current widget first.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            pendingWidgetId = appWidgetHost.allocateAppWidgetId();
            Intent picker = new Intent(AppWidgetManager.ACTION_APPWIDGET_PICK);
            picker.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, pendingWidgetId);
            startActivityForResult(picker, REQUEST_PICK_HOME_WIDGET);
        } catch (Exception exception) {
            discardPendingHomeWidget(pendingWidgetId);
            Toast.makeText(this, "The Android widget picker could not be opened.", Toast.LENGTH_LONG).show();
        }
    }

    private void handleHomeWidgetPickerResult(int resultCode, Intent data) {
        int allocatedId = pendingWidgetId;
        int selectedId = data == null ? allocatedId
                : data.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, allocatedId);
        if (resultCode != RESULT_OK || selectedId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            discardPendingHomeWidget(allocatedId);
            if (selectedId != allocatedId && selectedId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                try { appWidgetHost.deleteAppWidgetId(selectedId); } catch (Exception ignored) { }
            }
            Toast.makeText(this, "Widget selection cancelled", Toast.LENGTH_SHORT).show();
            return;
        }
        if (selectedId != allocatedId && allocatedId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            try { appWidgetHost.deleteAppWidgetId(allocatedId); } catch (Exception ignored) { }
        }
        pendingWidgetId = selectedId;
        AppWidgetProviderInfo info = appWidgetManager.getAppWidgetInfo(selectedId);
        if (info == null) {
            discardPendingHomeWidget(selectedId);
            Toast.makeText(this, "That widget is no longer available.", Toast.LENGTH_LONG).show();
            return;
        }
        if (info.configure == null) {
            finishHomeWidgetSelection(selectedId);
            return;
        }
        try {
            Intent configure = new Intent(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE);
            configure.setComponent(info.configure);
            configure.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, selectedId);
            startActivityForResult(configure, REQUEST_CONFIGURE_HOME_WIDGET);
        } catch (Exception exception) {
            discardPendingHomeWidget(selectedId);
            Toast.makeText(this, "This widget's setup screen could not be opened.", Toast.LENGTH_LONG).show();
        }
    }

    private void finishHomeWidgetConfiguration(int resultCode, Intent data) {
        int originalId = pendingWidgetId;
        int widgetId = data == null ? originalId
                : data.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, originalId);
        if (widgetId != originalId && originalId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            try { appWidgetHost.deleteAppWidgetId(originalId); } catch (Exception ignored) { }
        }
        if (resultCode == RESULT_OK && widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            finishHomeWidgetSelection(widgetId);
        } else {
            discardPendingHomeWidget(widgetId);
            Toast.makeText(this, "Widget setup cancelled", Toast.LENGTH_SHORT).show();
        }
    }

    private void finishHomeWidgetSelection(int widgetId) {
        if (appWidgetManager == null || appWidgetManager.getAppWidgetInfo(widgetId) == null) {
            discardPendingHomeWidget(widgetId);
            Toast.makeText(this, "That widget is no longer available.", Toast.LENGTH_LONG).show();
            return;
        }
        pendingWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
        startHomeWidgetListening();
        List<Integer> ids = readHomeWidgetIds();
        if (!ids.contains(widgetId)) ids.add(widgetId);
        writeHomeWidgetIds(ids);
        refreshHomeWidgetViews();
        sendHomeWidgetsToPage();
        Toast.makeText(this, "Widget added to BT Home", Toast.LENGTH_SHORT).show();
    }

    private void discardPendingHomeWidget(int widgetId) {
        pendingWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
        if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID && appWidgetHost != null) {
            try { appWidgetHost.deleteAppWidgetId(widgetId); } catch (Exception ignored) { }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_PICK_HOME_WIDGET) {
            handleHomeWidgetPickerResult(resultCode, data);
        } else if (requestCode == REQUEST_CONFIGURE_HOME_WIDGET) {
            finishHomeWidgetConfiguration(resultCode, data);
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        startHomeWidgetListening();
        if (!batteryReceiverRegistered) {
            IntentFilter batteryFilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(batteryReceiver, batteryFilter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(batteryReceiver, batteryFilter);
            }
            batteryReceiverRegistered = true;
        }
        if (!packageReceiverRegistered) {
            IntentFilter packageFilter = new IntentFilter();
            packageFilter.addAction(Intent.ACTION_PACKAGE_ADDED);
            packageFilter.addAction(Intent.ACTION_PACKAGE_REMOVED);
            packageFilter.addAction(Intent.ACTION_PACKAGE_CHANGED);
            packageFilter.addDataScheme("package");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(packageReceiver, packageFilter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(packageReceiver, packageFilter);
            }
            packageReceiverRegistered = true;
        }
        registerThermalListener();
        registerMediaListener();
        if (getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getBoolean("batteryAlerts", false)) {
            startBatteryAlertService();
        }
    }

    private void startBatteryAlertService() {
        try {
            Intent serviceIntent = new Intent(this, BatteryAlertService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(serviceIntent);
            else startService(serviceIntent);
        } catch (Exception ignored) {
            Toast.makeText(this, "Battery monitoring could not start. Check Android background settings.", Toast.LENGTH_LONG).show();
        }
    }

    private void registerThermalListener() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || thermalListenerRegistered) return;
        thermalPowerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (thermalPowerManager == null) return;
        if (thermalStatusListener == null) thermalStatusListener = status -> sendDeviceStatusToPage();
        try {
            thermalPowerManager.addThermalStatusListener(command -> mainHandler.post(command), thermalStatusListener);
            thermalListenerRegistered = true;
        } catch (Exception ignored) {
            // Public thermal status is optional on devices that do not expose it.
        }
    }

    private void registerMediaListener() {
        if (mediaListenerRegistered || !areMediaControlsEnabled() || !hasNotificationListenerAccess()) return;
        mediaSessionManager = (MediaSessionManager) getSystemService(Context.MEDIA_SESSION_SERVICE);
        if (mediaSessionManager == null) return;
        if (mediaSessionsListener == null) {
            mediaSessionsListener = controllers -> {
                attachMediaController(controllers);
                sendMediaStatusToPage();
            };
        }
        try {
            ComponentName listener = new ComponentName(this, BTNotificationListenerService.class);
            mediaSessionManager.addOnActiveSessionsChangedListener(mediaSessionsListener, listener, mainHandler);
            mediaListenerRegistered = true;
            attachMediaController(mediaSessionManager.getActiveSessions(listener));
            sendMediaStatusToPage();
        } catch (SecurityException ignored) {
            mediaListenerRegistered = false;
        } catch (Exception ignored) {
            mediaListenerRegistered = false;
        }
    }

    private void attachMediaController(List<MediaController> controllers) {
        MediaController selected = selectMediaController(controllers);
        if (observedMediaController == selected) return;
        if (observedMediaController != null) {
            try { observedMediaController.unregisterCallback(mediaControllerCallback); } catch (Exception ignored) { }
        }
        observedMediaController = selected;
        if (observedMediaController != null) {
            try { observedMediaController.registerCallback(mediaControllerCallback, mainHandler); } catch (Exception ignored) { }
        }
    }

    private void unregisterMediaListener() {
        if (observedMediaController != null) {
            try { observedMediaController.unregisterCallback(mediaControllerCallback); } catch (Exception ignored) { }
            observedMediaController = null;
        }
        if (mediaListenerRegistered && mediaSessionManager != null && mediaSessionsListener != null) {
            try { mediaSessionManager.removeOnActiveSessionsChangedListener(mediaSessionsListener); } catch (Exception ignored) { }
        }
        mediaListenerRegistered = false;
    }

    @Override
    protected void onStop() {
        if (batteryReceiverRegistered) {
            try { unregisterReceiver(batteryReceiver); } catch (IllegalArgumentException ignored) { }
            batteryReceiverRegistered = false;
        }
        if (packageReceiverRegistered) {
            try { unregisterReceiver(packageReceiver); } catch (IllegalArgumentException ignored) { }
            packageReceiverRegistered = false;
        }
        if (thermalListenerRegistered && thermalPowerManager != null && thermalStatusListener != null) {
            try { thermalPowerManager.removeThermalStatusListener(thermalStatusListener); } catch (Exception ignored) { }
            thermalListenerRegistered = false;
        }
        unregisterMediaListener();
        stopHomeWidgetListening();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        weatherExecutor.shutdownNow();
        stopHomeWidgetListening();
        if (webView != null) {
            webView.removeJavascriptInterface("BTBridge");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    protected void onResume() {
        super.onResume();
        registerMediaListener();
        mainHandler.postDelayed(() -> {
            sendDeviceStatusToPage();
            sendMediaStatusToPage();
        }, 350);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_POST_NOTIFICATIONS) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            if (getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getBoolean("batteryAlerts", false)) {
                // Re-delivery rechecks the sticky battery state so a threshold crossed
                // while the permission dialog was open is not silently lost.
                startBatteryAlertService();
            }
        } else {
            Toast.makeText(this, "Allow BT Home notifications for low-battery reminders.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null || !pageReady) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "window.btHomeBack ? String(window.btHomeBack()) : 'false'",
                value -> {
                    if (!"\"true\"".equals(value) && !"true".equals(value)) {
                        // A Home activity should normally remain the Home surface on Back.
                        moveTaskToBack(true);
                    }
                });
    }

    private void createBatteryNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
                BATTERY_CHANNEL_ID,
                getString(com.bt.home.R.string.battery_channel_name),
                NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription(getString(com.bt.home.R.string.battery_channel_description));
        // Android's notification channel owns the sound. The user can change it in system settings.
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.createNotificationChannel(channel);
    }

    private JSONObject buildDeviceStatus() {
        JSONObject result = new JSONObject();
        try {
            Intent battery = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            int percent = -1;
            int batteryTemperatureTenths = -1;
            int chargeStatus = -1;
            if (battery != null) {
                int level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                if (level >= 0 && scale > 0) percent = Math.round((level * 100f) / scale);
                batteryTemperatureTenths = battery.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1);
                chargeStatus = battery.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            }
            result.put("isNative", true);
            if (percent >= 0) result.put("battery", percent);
            result.put("charging", chargeStatus == BatteryManager.BATTERY_STATUS_CHARGING
                    || chargeStatus == BatteryManager.BATTERY_STATUS_FULL);

            String thermalLabel = "Unavailable";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (powerManager != null) thermalLabel = thermalStatusLabel(powerManager.getCurrentThermalStatus());
            }
            result.put("thermal", thermalLabel);

            // This is battery temperature only, not an inferred CPU/system temperature.
            if (batteryTemperatureTenths > 0) {
                result.put("batteryTemperature", batteryTemperatureTenths / 10.0);
            }
        } catch (Exception ignored) {
            try {
                result.put("isNative", true);
                result.put("thermal", "Unavailable");
            } catch (JSONException ignoredAgain) {
                // JSONObject construction is best-effort only.
            }
        }
        return result;
    }

    private String thermalStatusLabel(int status) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "Unavailable";
        switch (status) {
            case PowerManager.THERMAL_STATUS_NONE: return "Normal";
            case PowerManager.THERMAL_STATUS_LIGHT: return "Light";
            case PowerManager.THERMAL_STATUS_MODERATE: return "Moderate";
            case PowerManager.THERMAL_STATUS_SEVERE: return "Severe";
            case PowerManager.THERMAL_STATUS_CRITICAL: return "Critical";
            case PowerManager.THERMAL_STATUS_EMERGENCY: return "Emergency";
            case PowerManager.THERMAL_STATUS_SHUTDOWN: return "Shutdown risk";
            default: return "Unavailable";
        }
    }

    private void sendDeviceStatusToPage() {
        if (webView == null || !pageReady) return;
        String json = buildDeviceStatus().toString();
        webView.evaluateJavascript(
                "window.btNativeState && window.btNativeState(" + json + ")",
                null);
    }

    private void sendMediaStatusToPage() {
        if (webView == null || !pageReady) return;
        String json = getActiveMediaJson();
        webView.evaluateJavascript(
                "window.btMediaState && window.btMediaState(" + json + ")",
                null);
    }

    private void fetchWeatherForCity(String city) {
        String requestedCity = city == null ? "" : city.trim();
        if (requestedCity.length() < 2) {
            deliverWeatherError("Enter a city name first.");
            return;
        }
        weatherExecutor.execute(() -> {
            JSONObject result;
            try {
                result = loadWeather(requestedCity);
            } catch (Exception exception) {
                result = new JSONObject();
                try { result.put("error", "Forecast unavailable. Check the city or try again later."); } catch (JSONException ignored) { }
            }
            String payload = result.toString();
            mainHandler.post(() -> {
                if (webView != null && pageReady) {
                    webView.evaluateJavascript("window.btWeatherState && window.btWeatherState(" + payload + ")", null);
                }
            });
        });
    }

    private void deliverWeatherError(String message) {
        JSONObject result = new JSONObject();
        try { result.put("error", message); } catch (JSONException ignored) { }
        String payload = result.toString();
        mainHandler.post(() -> {
            if (webView != null && pageReady) {
                webView.evaluateJavascript("window.btWeatherState && window.btWeatherState(" + payload + ")", null);
            }
        });
    }

    private JSONObject loadWeather(String city) throws Exception {
        String encodedCity = URLEncoder.encode(city, "UTF-8");
        JSONObject geocoding = new JSONObject(readUrl(
                "https://geocoding-api.open-meteo.com/v1/search?name=" + encodedCity + "&count=1&language=en&format=json"));
        if (!geocoding.has("results") || geocoding.getJSONArray("results").length() == 0) {
            JSONObject error = new JSONObject();
            error.put("error", "City not found. Try a larger nearby city.");
            return error;
        }
        JSONObject place = geocoding.getJSONArray("results").getJSONObject(0);
        String latitude = Double.toString(place.getDouble("latitude"));
        String longitude = Double.toString(place.getDouble("longitude"));
        String forecastUrl = "https://api.open-meteo.com/v1/forecast?latitude=" + latitude
                + "&longitude=" + longitude
                + "&current=temperature_2m,apparent_temperature,weather_code"
                + "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code"
                + "&forecast_days=2&timezone=auto";
        JSONObject forecast = new JSONObject(readUrl(forecastUrl));
        JSONObject current = forecast.getJSONObject("current");
        JSONObject daily = forecast.getJSONObject("daily");
        JSONArray dailyCodes = daily.getJSONArray("weather_code");
        JSONArray highs = daily.getJSONArray("temperature_2m_max");
        JSONArray lows = daily.getJSONArray("temperature_2m_min");
        JSONArray rainChances = daily.getJSONArray("precipitation_probability_max");
        int tomorrowCode = dailyCodes.length() > 1 ? dailyCodes.getInt(1) : current.getInt("weather_code");
        int rainChance = rainChances.length() > 1 && !rainChances.isNull(1) ? rainChances.getInt(1) : -1;

        JSONObject result = new JSONObject();
        result.put("city", place.optString("name", city));
        result.put("country", place.optString("country", ""));
        result.put("temperature", current.getDouble("temperature_2m"));
        result.put("condition", weatherDescription(current.getInt("weather_code")));
        result.put("tomorrow", weatherDescription(tomorrowCode));
        if (highs.length() > 1 && !highs.isNull(1)) result.put("tomorrowHigh", highs.getDouble(1));
        if (lows.length() > 1 && !lows.isNull(1)) result.put("tomorrowLow", lows.getDouble(1));
        if (rainChance >= 0) result.put("rainChance", rainChance);
        result.put("source", "Open-Meteo");
        return result;
    }

    private String readUrl(String address) throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(address).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(7000);
            connection.setReadTimeout(7000);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "BT-Home/0.1");
            int responseCode = connection.getResponseCode();
            InputStream stream = responseCode >= 200 && responseCode < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("Weather service returned no data.");
            StringBuilder body = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, "UTF-8"))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
            }
            if (responseCode < 200 || responseCode >= 300) throw new IllegalStateException("Weather service error.");
            return body.toString();
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private String weatherDescription(int code) {
        switch (code) {
            case 0: return "Clear";
            case 1: return "Mainly clear";
            case 2: return "Partly cloudy";
            case 3: return "Overcast";
            case 45: case 48: return "Foggy";
            case 51: case 53: case 55: return "Drizzle";
            case 56: case 57: return "Freezing drizzle";
            case 61: case 63: case 65: return "Rain";
            case 66: case 67: return "Freezing rain";
            case 71: case 73: case 75: case 77: return "Snow";
            case 80: case 81: case 82: return "Rain showers";
            case 85: case 86: return "Snow showers";
            case 95: case 96: case 99: return "Thunderstorm";
            default: return "Conditions available";
        }
    }

    private String getLaunchableAppsJson() {
        JSONArray array = new JSONArray();
        PackageManager packageManager = getPackageManager();
        Intent query = new Intent(Intent.ACTION_MAIN);
        query.addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> resolved;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                resolved = packageManager.queryIntentActivities(
                        query,
                        PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY));
            } else {
                //noinspection deprecation
                resolved = packageManager.queryIntentActivities(query, PackageManager.MATCH_DEFAULT_ONLY);
            }
        } catch (Exception exception) {
            return "[]";
        }

        List<ResolveInfo> apps = new ArrayList<>();
        for (ResolveInfo info : resolved) {
            if (info.activityInfo == null) continue;
            if (getPackageName().equals(info.activityInfo.packageName)
                    && !isBTCompanionActivity(info.activityInfo.name)) continue;
            apps.add(info);
        }
        Collator collator = Collator.getInstance(Locale.getDefault());
        apps.sort(Comparator.comparing(
                info -> String.valueOf(info.loadLabel(packageManager)), collator));

        for (ResolveInfo info : apps) {
            try {
                String label = String.valueOf(info.loadLabel(packageManager));
                ComponentName component = new ComponentName(info.activityInfo.packageName, info.activityInfo.name);
                JSONObject item = new JSONObject();
                item.put("label", label);
                item.put("packageName", info.activityInfo.packageName);
                item.put("component", component.flattenToString());
                item.put("category", launcherCategoryFor(info.activityInfo.applicationInfo.category));
                item.put("icon", iconAsDataUri(info));
                array.put(item);
            } catch (Exception ignored) {
                // Skip a launcher activity whose metadata is unavailable.
            }
        }
        return array.toString();
    }

    private boolean isBTCompanionActivity(String activityName) {
        return BTPlayerActivity.class.getName().equals(activityName)
                || BTDialerActivity.class.getName().equals(activityName);
    }

    private String launcherCategoryFor(int category) {
        switch (category) {
            case ApplicationInfo.CATEGORY_GAME: return "games";
            case ApplicationInfo.CATEGORY_PRODUCTIVITY: return "productivity";
            case ApplicationInfo.CATEGORY_AUDIO:
            case ApplicationInfo.CATEGORY_VIDEO:
            case ApplicationInfo.CATEGORY_IMAGE: return "media";
            case ApplicationInfo.CATEGORY_SOCIAL: return "social";
            case ApplicationInfo.CATEGORY_NEWS: return "news";
            case ApplicationInfo.CATEGORY_MAPS: return "maps";
            default: return "";
        }
    }

    private String iconAsDataUri(ResolveInfo info) {
        try {
            Drawable drawable = info.loadIcon(getPackageManager());
            if (drawable == null) return "";
            // Preserve crisp detail on high-density screens; CSS scales this to the chosen dp size.
            int size = 192;
            Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            drawable.setBounds(0, 0, size, size);
            drawable.draw(canvas);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, output);
            bitmap.recycle();
            return "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
        } catch (Exception ignored) {
            return "";
        }
    }

    private boolean launchComponent(String flattenedComponent) {
        if (flattenedComponent == null || flattenedComponent.trim().isEmpty()) return false;
        try {
            ComponentName component = ComponentName.unflattenFromString(flattenedComponent);
            Intent intent;
            if (component != null) {
                intent = new Intent(Intent.ACTION_MAIN);
                intent.addCategory(Intent.CATEGORY_LAUNCHER);
                intent.setComponent(component);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            } else {
                intent = getPackageManager().getLaunchIntentForPackage(flattenedComponent);
                if (intent == null) return false;
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            }
            startActivity(intent);
            return true;
        } catch (Exception exception) {
            Toast.makeText(this, "That app could not be opened.", Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    private boolean hasNotificationListenerAccess() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                try {
                    return manager.isNotificationListenerAccessGranted(
                            new ComponentName(this, BTNotificationListenerService.class));
                } catch (Exception ignored) {
                    // Use the secure setting below on OEM builds that do not expose the check.
                }
            }
        }
        // The key is exposed by Settings but its constant is hidden from the public SDK stub.
        String enabled = Settings.Secure.getString(
                getContentResolver(), "enabled_notification_listeners");
        return enabled != null && enabled.contains(getPackageName());
    }

    private MediaController findMediaController() {
        if (!areMediaControlsEnabled() || !hasNotificationListenerAccess()) return null;
        try {
            MediaSessionManager manager = (MediaSessionManager) getSystemService(Context.MEDIA_SESSION_SERVICE);
            if (manager == null) return null;
            List<MediaController> controllers = manager.getActiveSessions(
                    new ComponentName(this, BTNotificationListenerService.class));
            return selectMediaController(controllers);
        } catch (SecurityException ignored) {
            return null;
        } catch (Exception ignored) {
            return null;
        }
    }

    private MediaController selectMediaController(List<MediaController> controllers) {
        if (controllers == null || controllers.isEmpty()) return null;
        MediaController firstWithMetadata = null;
        for (MediaController controller : controllers) {
            PlaybackState state = controller.getPlaybackState();
            if (state != null && state.getState() == PlaybackState.STATE_PLAYING) return controller;
            if (firstWithMetadata == null && controller.getMetadata() != null) firstWithMetadata = controller;
        }
        return firstWithMetadata != null ? firstWithMetadata : controllers.get(0);
    }

    private String getActiveMediaJson() {
        JSONObject result = new JSONObject();
        try {
            boolean enabled = areMediaControlsEnabled();
            result.put("enabled", enabled);
            boolean allowed = enabled && hasNotificationListenerAccess();
            result.put("allowed", allowed);
            if (!enabled) return result.toString();
            MediaController controller = findMediaController();
            if (controller == null) return result.toString();
            MediaMetadata metadata = controller.getMetadata();
            PlaybackState state = controller.getPlaybackState();
            if (metadata != null) {
                result.put("title", safeJsonString(metadata.getString(MediaMetadata.METADATA_KEY_TITLE)));
                result.put("artist", safeJsonString(metadata.getString(MediaMetadata.METADATA_KEY_ARTIST)));
                result.put("album", safeJsonString(metadata.getString(MediaMetadata.METADATA_KEY_ALBUM)));
                result.put("duration", metadata.getLong(MediaMetadata.METADATA_KEY_DURATION));
            }
            result.put("packageName", controller.getPackageName());
            result.put("isPlaying", state != null && state.getState() == PlaybackState.STATE_PLAYING);
            result.put("position", state == null ? 0L : state.getPosition());
        } catch (Exception ignored) {
            try { result.put("allowed", hasNotificationListenerAccess()); } catch (JSONException ignoredAgain) { }
        }
        return result.toString();
    }

    private String safeJsonString(String value) {
        return value == null ? "" : value;
    }

    private void launchActiveMediaApp() {
        MediaController controller = findMediaController();
        if (controller == null) {
            Toast.makeText(this, "Start playback in a music app first.", Toast.LENGTH_SHORT).show();
            return;
        }
        if (getPackageName().equals(controller.getPackageName())) {
            try { startActivity(new Intent(this, BTPlayerActivity.class)); }
            catch (Exception ignored) { Toast.makeText(this, "Could not open BT Player.", Toast.LENGTH_SHORT).show(); }
            return;
        }
        Intent intent = getPackageManager().getLaunchIntentForPackage(controller.getPackageName());
        if (intent == null) {
            Toast.makeText(this, "The active player does not expose a launch screen.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            startActivity(intent);
        } catch (Exception ignored) {
            Toast.makeText(this, "Could not open the active player.", Toast.LENGTH_SHORT).show();
        }
    }

    private void launchMusicApp() {
        try {
            startActivity(new Intent(this, BTPlayerActivity.class));
        } catch (Exception ignored) {
            Toast.makeText(this, "Could not open BT Player.", Toast.LENGTH_SHORT).show();
        }
    }

    private void launchDialer() {
        try {
            startActivity(new Intent(this, BTDialerActivity.class));
        } catch (Exception ignored) {
            Toast.makeText(this, "Could not open BT Dialer.", Toast.LENGTH_SHORT).show();
        }
    }

    private boolean controlActiveMedia(String action) {
        MediaController controller = findMediaController();
        if (controller == null || action == null) return false;
        try {
            MediaController.TransportControls controls = controller.getTransportControls();
            switch (action) {
                case "play": controls.play(); return true;
                case "pause": controls.pause(); return true;
                case "play-pause":
                    PlaybackState state = controller.getPlaybackState();
                    if (state != null && state.getState() == PlaybackState.STATE_PLAYING) controls.pause();
                    else controls.play();
                    return true;
                case "next": controls.skipToNext(); return true;
                case "previous": controls.skipToPrevious(); return true;
                default: return false;
            }
        } catch (SecurityException ignored) {
            return false;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean applySystemWallpaper(String wallpaperId) {
        String assetPath;
        switch (wallpaperId == null ? "" : wallpaperId) {
            case "classic": assetPath = "wallpapers/graphite.jpg"; break;
            case "chessboard": assetPath = "wallpapers/chessboard.jpg"; break;
            case "metallurgy": assetPath = "wallpapers/metallurgy.jpg"; break;
            default: return false;
        }
        try (InputStream stream = getAssets().open(assetPath)) {
            WallpaperManager.getInstance(this).setStream(
                    stream, null, true, WallpaperManager.FLAG_SYSTEM);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean areMediaControlsEnabled() {
        return getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getBoolean("mediaControls", true);
    }

    private void setMediaControlsEnabledFromWeb(boolean enabled) {
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                .putBoolean("mediaControls", enabled).apply();
        mainHandler.post(() -> {
            if (enabled) registerMediaListener();
            else unregisterMediaListener();
            sendMediaStatusToPage();
        });
    }

    private void openSystemScreen(String key) {
        if ("app-info".equals(key)) {
            mainHandler.post(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    intent.setData(Uri.parse("package:" + getPackageName()));
                    startActivity(intent);
                } catch (Exception ignored) {
                    openSettingsAction(Settings.ACTION_SETTINGS);
                }
            });
            return;
        }
        if ("battery-sound".equals(key)) {
            mainHandler.post(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                    intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    intent.putExtra(Settings.EXTRA_CHANNEL_ID, BATTERY_CHANNEL_ID);
                    startActivity(intent);
                } catch (Exception exception) {
                    openSettingsAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                }
            });
            return;
        }
        String action;
        switch (key == null ? "" : key) {
            case "display": action = Settings.ACTION_DISPLAY_SETTINGS; break;
            case "bluetooth": action = Settings.ACTION_BLUETOOTH_SETTINGS; break;
            case "battery": action = Settings.ACTION_BATTERY_SAVER_SETTINGS; break;
            case "accessibility": action = Settings.ACTION_ACCESSIBILITY_SETTINGS; break;
            case "default-apps": action = Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS; break;
            case "notification-access": action = Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS; break;
            default: action = Settings.ACTION_SETTINGS; break;
        }
        openSettingsAction(action);
    }

    private void openSettingsAction(String action) {
        if (action == null || action.isEmpty()) return;
        mainHandler.post(() -> {
            try {
                startActivity(new Intent(action));
            } catch (Exception exception) {
                try {
                    startActivity(new Intent(Settings.ACTION_SETTINGS));
                } catch (Exception ignored) {
                    Toast.makeText(this, "Open Android Settings to continue.", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    private void requestBatteryNotificationPermission() {
        mainHandler.post(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_POST_NOTIFICATIONS);
            } else {
                Toast.makeText(this, "Battery reminders are ready if notifications are allowed.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void setBatteryThresholdFromWeb(String value) {
        try {
            int threshold = Integer.parseInt(value);
            threshold = Math.max(5, Math.min(50, threshold));
            SharedPreferences preferences = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            preferences.edit().putInt("batteryThreshold", threshold).apply();
            if (preferences.getBoolean("batteryAlerts", false)) {
                mainHandler.post(this::startBatteryAlertService);
            }
        } catch (NumberFormatException ignored) {
            // Ignore invalid values from the WebView.
        }
    }

    private void setBatteryAlertsFromWeb(boolean enabled) {
        SharedPreferences preferences = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        boolean wasEnabled = preferences.getBoolean("batteryAlerts", false);
        preferences.edit().putBoolean("batteryAlerts", enabled).apply();
        mainHandler.post(() -> {
            if (enabled) {
                if (!wasEnabled) requestBatteryNotificationPermission();
                startBatteryAlertService();
            } else {
                stopService(new Intent(this, BatteryAlertService.class));
            }
        });
    }

    private final class LauncherBridge {
        @JavascriptInterface
        public String getApps() { return getLaunchableAppsJson(); }

        @JavascriptInterface
        public String getHomeWidgets() { return getHomeWidgetsJson(); }

        @JavascriptInterface
        public void addHomeWidget() { mainHandler.post(MainActivity.this::beginHomeWidgetPicker); }

        @JavascriptInterface
        public void setHomeWidgetBounds(double left, double top, double width, double height, double pixelRatio) {
            mainHandler.post(() -> updateHomeWidgetBounds(left, top, width, height, pixelRatio));
        }

        @JavascriptInterface
        public void setHomeWidgetsVisible(boolean visible) {
            mainHandler.post(() -> MainActivity.this.setHomeWidgetsVisible(visible));
        }

        @JavascriptInterface
        public void setTheme(String theme) { applySystemBarTheme("dark".equals(theme)); }

        @JavascriptInterface
        public boolean setWallpaper(String wallpaperId) { return applySystemWallpaper(wallpaperId); }

        @JavascriptInterface
        public void setMediaControlsEnabled(boolean enabled) { setMediaControlsEnabledFromWeb(enabled); }

        @JavascriptInterface
        public String getDeviceStatus() { return buildDeviceStatus().toString(); }

        @JavascriptInterface
        public String getActiveMedia() { return getActiveMediaJson(); }

        @JavascriptInterface
        public void fetchWeather(String city) { fetchWeatherForCity(city); }

        @JavascriptInterface
        public boolean launchApp(String component) {
            mainHandler.post(() -> launchComponent(component));
            return true;
        }

        @JavascriptInterface
        public boolean controlMedia(String action) {
            boolean sent = controlActiveMedia(action);
            mainHandler.post(MainActivity.this::sendMediaStatusToPage);
            return sent;
        }

        @JavascriptInterface
        public void openActiveMediaApp() { mainHandler.post(MainActivity.this::launchActiveMediaApp); }

        @JavascriptInterface
        public void openMusicApp() { mainHandler.post(MainActivity.this::launchMusicApp); }

        @JavascriptInterface
        public void openDialer() { mainHandler.post(MainActivity.this::launchDialer); }

        @JavascriptInterface
        public void openSystemSettings(String key) { MainActivity.this.openSystemScreen(key); }

        @JavascriptInterface
        public void openNotificationListenerSettings() {
            MainActivity.this.openSystemScreen("notification-access");
        }

        @JavascriptInterface
        public void openDefaultAppsSettings() {
            MainActivity.this.openSystemScreen("default-apps");
        }

        @JavascriptInterface
        public void requestBatteryNotifications() { requestBatteryNotificationPermission(); }

        @JavascriptInterface
        public void setBatteryThreshold(String value) { setBatteryThresholdFromWeb(value); }

        @JavascriptInterface
        public void setBatteryAlerts(boolean enabled) { setBatteryAlertsFromWeb(enabled); }

    }
}
