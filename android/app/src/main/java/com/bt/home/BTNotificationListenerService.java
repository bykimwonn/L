package com.bt.home;

import android.service.notification.NotificationListenerService;

/**
 * User-enabled notification listener component required by MediaSessionManager
 * to inspect/control active media sessions from other apps. BT Home does not
 * read notification content in this MVP.
 */
public final class BTNotificationListenerService extends NotificationListenerService {
    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
    }
}
