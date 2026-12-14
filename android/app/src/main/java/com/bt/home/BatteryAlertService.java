package com.bt.home;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.IBinder;

/**
 * User-enabled, visible battery-threshold monitor. Android/HyperOS may still
 * restrict background work; the ongoing notification makes this service visible.
 */
public final class BatteryAlertService extends Service {
    private static final String PREFS_NAME = "bt-home-native";
    private static final String MONITOR_CHANNEL_ID = "bt-care-monitor";
    private static final String BATTERY_CHANNEL_ID = "bt-care-battery";
    private static final int MONITOR_NOTIFICATION_ID = 7815;
    private static final int BATTERY_NOTIFICATION_ID = 7814;

    private boolean receiverRegistered;

    private final BroadcastReceiver batteryReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent != null && Intent.ACTION_BATTERY_CHANGED.equals(intent.getAction())) {
                inspectBattery(intent);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannels();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        SharedPreferences preferences = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!preferences.getBoolean("batteryAlerts", false)) {
            stopSelf(startId);
            return START_NOT_STICKY;
        }

        startMonitoringNotification(preferences.getInt("batteryThreshold", 20));
        if (!receiverRegistered) registerBatteryReceiver();
        else checkCurrentBattery();
        return START_STICKY;
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel monitor = new NotificationChannel(
                MONITOR_CHANNEL_ID, "BT Care monitoring", NotificationManager.IMPORTANCE_LOW);
        monitor.setDescription("Visible status while BT Care watches for your battery threshold.");
        monitor.setShowBadge(false);
        monitor.setSound(null, null);
        manager.createNotificationChannel(monitor);

        NotificationChannel alert = new NotificationChannel(
                BATTERY_CHANNEL_ID,
                getString(com.bt.home.R.string.battery_channel_name),
                NotificationManager.IMPORTANCE_DEFAULT);
        alert.setDescription(getString(com.bt.home.R.string.battery_channel_description));
        manager.createNotificationChannel(alert);
    }

    private void startMonitoringNotification(int threshold) {
        Intent openHome = new Intent(this, MainActivity.class);
        openHome.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this, 7816, openHome,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, MONITOR_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("BT Care battery monitor is on")
                .setContentText("Low-battery reminder set to " + threshold + "%. Tap to manage.")
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setCategory(Notification.CATEGORY_SERVICE)
                .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(MONITOR_NOTIFICATION_ID, notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(MONITOR_NOTIFICATION_ID, notification);
        }
    }

    private void registerBatteryReceiver() {
        IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
        Intent initial;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            initial = registerReceiver(batteryReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            initial = registerReceiver(batteryReceiver, filter);
        }
        receiverRegistered = true;
        if (initial != null) inspectBattery(initial);
    }

    private void checkCurrentBattery() {
        Intent current = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (current != null) inspectBattery(current);
    }

    private void inspectBattery(Intent battery) {
        int level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
        if (level < 0 || scale <= 0) return;
        int percent = Math.round((level * 100f) / scale);
        int status = battery.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
        SharedPreferences preferences = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        int previous = preferences.getInt("lastBatteryLevel", -1);
        int threshold = preferences.getInt("batteryThreshold", 20);
        boolean enabled = preferences.getBoolean("batteryAlerts", false);
        boolean canNotify = canPostBatteryNotification();

        boolean discharging = status != BatteryManager.BATTERY_STATUS_CHARGING
                && status != BatteryManager.BATTERY_STATUS_FULL;
        boolean crossedThreshold = previous > threshold && percent <= threshold;
        boolean enabledWhileAlreadyLow = previous < 0 && percent <= threshold;
        if (enabled && discharging && canNotify && (crossedThreshold || enabledWhileAlreadyLow)) {
            postBatteryNotification(percent, threshold);
        }
        // Keep a pending crossing if notification permission or its channel is unavailable;
        // the next service start (including after returning from Settings) rechecks it.
        if (!enabled || percent > threshold || canNotify) {
            preferences.edit().putInt("lastBatteryLevel", percent).apply();
        }
    }

    private boolean canPostBatteryNotification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        NotificationChannel channel = manager.getNotificationChannel(BATTERY_CHANNEL_ID);
        return channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    private void postBatteryNotification(int percent, int threshold) {
        if (!canPostBatteryNotification()) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        Intent openHome = new Intent(this, MainActivity.class);
        openHome.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this, 7817, openHome,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, BATTERY_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("BT Care: battery at " + percent + "%")
                .setContentText("You set a reminder at " + threshold + "%. Plug in or open battery settings.")
                .setContentIntent(pendingIntent)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_STATUS)
                .build();
        manager.notify(BATTERY_NOTIFICATION_ID, notification);
    }

    @Override
    public void onDestroy() {
        if (receiverRegistered) {
            try { unregisterReceiver(batteryReceiver); } catch (IllegalArgumentException ignored) { }
            receiverRegistered = false;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
