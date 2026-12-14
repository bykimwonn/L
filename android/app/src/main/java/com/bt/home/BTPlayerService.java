package com.bt.home;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.OpenableColumns;

import java.util.ArrayList;

/** Local-file player that publishes a standard Android media session for BT Island. */
public final class BTPlayerService extends Service {
    public static final String ACTION_LOAD_PLAYLIST = "com.bt.home.player.LOAD_PLAYLIST";
    public static final String ACTION_PLAY = "com.bt.home.player.PLAY";
    public static final String ACTION_PAUSE = "com.bt.home.player.PAUSE";
    public static final String ACTION_NEXT = "com.bt.home.player.NEXT";
    public static final String ACTION_PREVIOUS = "com.bt.home.player.PREVIOUS";
    public static final String ACTION_STOP = "com.bt.home.player.STOP";
    public static final String ACTION_SEEK = "com.bt.home.player.SEEK";
    public static final String ACTION_QUERY = "com.bt.home.player.QUERY";
    public static final String ACTION_STATE = "com.bt.home.player.STATE";
    public static final String EXTRA_URIS = "audioUris";

    private static final String CHANNEL_ID = "bt-player-playback";
    private static final int NOTIFICATION_ID = 7818;
    private static final long STATE_INTERVAL_MS = 1000;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ArrayList<String> playlist = new ArrayList<>();
    private MediaSession mediaSession;
    private MediaPlayer player;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private boolean resumeAfterFocusLoss;
    private int currentIndex = -1;
    private String currentTitle = "Choose audio files";
    private String errorMessage = "";
    private boolean playWhenReady;
    private boolean playerPrepared;
    private boolean foregroundStarted;
    private boolean receiverUpdatesRunning;

    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
            if (player != null) {
                try { player.setVolume(1f, 1f); } catch (IllegalStateException ignored) { }
            }
            if (resumeAfterFocusLoss) {
                resumeAfterFocusLoss = false;
                play();
            }
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            if (player != null) {
                try { player.setVolume(.2f, .2f); } catch (IllegalStateException ignored) { }
            }
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            resumeAfterFocusLoss = isPlaying();
            pausePlayback(false);
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
            resumeAfterFocusLoss = false;
            pausePlayback(true);
        }
    };

    private final Runnable stateTicker = new Runnable() {
        @Override public void run() {
            if (isPlaying()) updatePlaybackState(PlaybackState.STATE_PLAYING);
            publishState();
            if (isPlaying()) handler.postDelayed(this, STATE_INTERVAL_MS);
            else receiverUpdatesRunning = false;
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        mediaSession = new MediaSession(this, "BT Home Player");
        mediaSession.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS
                | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { play(); }
            @Override public void onPause() { pause(); }
            @Override public void onStop() { stopPlayback(true); }
            @Override public void onSkipToNext() { moveTrack(1); }
            @Override public void onSkipToPrevious() { moveTrack(-1); }
            @Override public void onSeekTo(long position) { seekTo((int) position); }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_QUERY : intent.getAction();
        if (ACTION_LOAD_PLAYLIST.equals(action)) {
            ArrayList<String> incoming = intent.getStringArrayListExtra(EXTRA_URIS);
            if (incoming == null || incoming.isEmpty()) {
                errorMessage = "No audio files were selected.";
                publishState();
                return START_NOT_STICKY;
            }
            playlist.clear();
            playlist.addAll(incoming);
            currentIndex = 0;
            errorMessage = "";
            startTrack(currentIndex);
        } else if (ACTION_PLAY.equals(action)) {
            play();
        } else if (ACTION_PAUSE.equals(action)) {
            pause();
        } else if (ACTION_NEXT.equals(action)) {
            moveTrack(1);
        } else if (ACTION_PREVIOUS.equals(action)) {
            moveTrack(-1);
        } else if (ACTION_STOP.equals(action)) {
            stopPlayback(true);
        } else if (ACTION_SEEK.equals(action) && intent != null) {
            seekTo(intent.getIntExtra("position", 0));
        } else if (ACTION_QUERY.equals(action)) {
            publishState();
            if (playlist.isEmpty() && player == null) stopSelf(startId);
        } else {
            publishState();
        }
        return START_NOT_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "BT Player", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Playback controls for audio files selected in BT Player.");
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }

    private void startTrack(int index) {
        if (playlist.isEmpty()) {
            errorMessage = "Choose audio files to start playback.";
            publishState();
            return;
        }
        currentIndex = Math.floorMod(index, playlist.size());
        playWhenReady = true;
        errorMessage = "";
        abandonAudioFocus();
        releasePlayer();
        Uri source = Uri.parse(playlist.get(currentIndex));
        currentTitle = displayName(source);
        mediaSession.setActive(true);
        updateMetadata(0);
        updatePlaybackState(PlaybackState.STATE_BUFFERING);
        startForegroundNow();

        MediaPlayer nextPlayer = new MediaPlayer();
        player = nextPlayer;
        AudioAttributes audioAttributes = musicAudioAttributes();
        nextPlayer.setAudioAttributes(audioAttributes);
        nextPlayer.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
        nextPlayer.setOnPreparedListener(prepared -> {
            if (player != prepared) return;
            playerPrepared = true;
            updateMetadata(prepared.getDuration());
            if (playWhenReady && requestAudioFocus(audioAttributes)) {
                prepared.start();
                updatePlaybackState(PlaybackState.STATE_PLAYING);
                startTicker();
            } else {
                playWhenReady = false;
                if (errorMessage.isEmpty()) errorMessage = "Audio playback is currently unavailable.";
                updatePlaybackState(PlaybackState.STATE_PAUSED);
            }
            refreshNotification();
            publishState();
        });
        nextPlayer.setOnCompletionListener(completed -> moveTrack(1));
        nextPlayer.setOnErrorListener((failed, what, extra) -> {
            errorMessage = "This audio file could not be played.";
            playWhenReady = false;
            abandonAudioFocus();
            updatePlaybackState(PlaybackState.STATE_ERROR);
            refreshNotification();
            publishState();
            return true;
        });
        try {
            nextPlayer.setDataSource(this, source);
            nextPlayer.prepareAsync();
        } catch (Exception exception) {
            errorMessage = "This audio file is unavailable. Re-select it from device storage.";
            playWhenReady = false;
            updatePlaybackState(PlaybackState.STATE_ERROR);
            refreshNotification();
            publishState();
        }
    }

    private String displayName(Uri uri) {
        Cursor cursor = null;
        try {
            cursor = getContentResolver().query(uri,
                    new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (cursor != null && cursor.moveToFirst()) {
                int column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (column >= 0) {
                    String value = cursor.getString(column);
                    if (value != null && !value.trim().isEmpty()) return value;
                }
            }
        } catch (Exception ignored) {
            // Fall back to a useful title even if a document provider hides its name.
        } finally {
            if (cursor != null) cursor.close();
        }
        String segment = uri.getLastPathSegment();
        return segment == null || segment.isEmpty() ? "Local audio" : segment;
    }

    private void play() {
        if (player == null) {
            if (!playlist.isEmpty()) startTrack(Math.max(0, currentIndex));
            else {
                errorMessage = "Choose audio files to start playback.";
                publishState();
            }
            return;
        }
        if (!playerPrepared) { playWhenReady = true; return; }
        if (isPlaying()) return;
        if (!requestAudioFocus(musicAudioAttributes())) return;
        playWhenReady = true;
        try {
            player.start();
            errorMessage = "";
            updatePlaybackState(PlaybackState.STATE_PLAYING);
            startTicker();
            refreshNotification();
            publishState();
        } catch (IllegalStateException ignored) {
            startTrack(Math.max(0, currentIndex));
        }
    }

    private void pause() {
        pausePlayback(true);
    }

    private void pausePlayback(boolean abandonFocus) {
        if (player == null && playlist.isEmpty()) {
            errorMessage = "Choose audio files to start playback.";
            publishState();
            return;
        }
        playWhenReady = false;
        if (player != null) {
            try { if (player.isPlaying()) player.pause(); } catch (IllegalStateException ignored) { }
        }
        if (abandonFocus) {
            resumeAfterFocusLoss = false;
            abandonAudioFocus();
        }
        updatePlaybackState(PlaybackState.STATE_PAUSED);
        refreshNotification();
        publishState();
    }

    private AudioAttributes musicAudioAttributes() {
        return new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
    }

    private boolean requestAudioFocus(AudioAttributes attributes) {
        if (focusRequest != null) return true;
        if (audioManager == null) audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) {
            errorMessage = "Audio focus is unavailable on this device.";
            publishState();
            return false;
        }
        focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attributes)
                .setOnAudioFocusChangeListener(focusListener, handler)
                .setWillPauseWhenDucked(false)
                .build();
        int result = audioManager.requestAudioFocus(focusRequest);
        if (result != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            focusRequest = null;
            errorMessage = "Another app currently has audio focus.";
            publishState();
            return false;
        }
        errorMessage = "";
        return true;
    }

    private void abandonAudioFocus() {
        if (audioManager != null && focusRequest != null) {
            try { audioManager.abandonAudioFocusRequest(focusRequest); } catch (Exception ignored) { }
            focusRequest = null;
        }
    }

    private void moveTrack(int delta) {
        if (playlist.isEmpty()) {
            publishState();
            return;
        }
        if (playlist.size() == 1 && delta > 0) {
            if (player != null) seekTo(0);
            else startTrack(0);
            return;
        }
        startTrack(Math.max(0, currentIndex + delta));
    }

    private void seekTo(int position) {
        if (player == null) return;
        try {
            player.seekTo(Math.max(0, Math.min(position, player.getDuration())));
            publishState();
        } catch (IllegalStateException ignored) {
            // Ignore scrubs while a file is still being prepared.
        }
    }

    private void stopPlayback(boolean stopService) {
        playWhenReady = false;
        abandonAudioFocus();
        releasePlayer();
        updatePlaybackState(PlaybackState.STATE_STOPPED);
        if (mediaSession != null) mediaSession.setActive(false);
        currentTitle = "Playback stopped";
        stopTicker();
        if (foregroundStarted) {
            stopForeground(true);
            foregroundStarted = false;
        }
        publishState();
        if (stopService) stopSelf();
    }

    private void releasePlayer() {
        if (player != null) {
            try { player.setOnPreparedListener(null); player.setOnCompletionListener(null); player.setOnErrorListener(null); player.release(); }
            catch (Exception ignored) { }
        }
        player = null;
        playerPrepared = false;
        stopTicker();
    }

    private boolean isPlaying() {
        if (player == null) return false;
        try { return player.isPlaying(); }
        catch (IllegalStateException ignored) { return false; }
    }

    private void startForegroundNow() {
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        foregroundStarted = true;
    }

    private void refreshNotification() {
        Notification notification = buildNotification();
        if (foregroundStarted) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notification,
                        android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } else {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.notify(NOTIFICATION_ID, notification);
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, BTPlayerActivity.class);
        PendingIntent contentIntent = PendingIntent.getActivity(this, 7819, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent previous = serviceAction(ACTION_PREVIOUS, 7820);
        PendingIntent playPause = serviceAction(
                isPlaying() ? ACTION_PAUSE : ACTION_PLAY, 7821);
        PendingIntent next = serviceAction(ACTION_NEXT, 7822);
        Notification.Builder builder = new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(currentTitle)
                .setContentText("BT Player · " + Math.max(1, currentIndex + 1) + " of " + Math.max(1, playlist.size()))
                .setContentIntent(contentIntent)
                .setShowWhen(false)
                .setOnlyAlertOnce(true)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "Previous", previous).build())
                .addAction(new Notification.Action.Builder(
                        isPlaying() ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                        isPlaying() ? "Pause" : "Play", playPause).build())
                .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "Next", next).build());
        if (mediaSession != null) {
            builder.setStyle(new Notification.MediaStyle()
                    .setMediaSession(mediaSession.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2));
        }
        return builder.build();
    }

    private PendingIntent serviceAction(String action, int requestCode) {
        Intent intent = new Intent(this, BTPlayerService.class).setAction(action);
        return PendingIntent.getService(this, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void updateMetadata(int duration) {
        if (mediaSession == null) return;
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, "Local audio")
                .putString(MediaMetadata.METADATA_KEY_ALBUM, "BT Player")
                .putLong(MediaMetadata.METADATA_KEY_TRACK_NUMBER, Math.max(1, currentIndex + 1))
                .putLong(MediaMetadata.METADATA_KEY_NUM_TRACKS, playlist.size());
        if (duration > 0) metadata.putLong(MediaMetadata.METADATA_KEY_DURATION, duration);
        mediaSession.setMetadata(metadata.build());
    }

    private void updatePlaybackState(int state) {
        if (mediaSession == null) return;
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
                | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_SEEK_TO;
        PlaybackState.Builder playback = new PlaybackState.Builder().setActions(actions);
        int position = 0;
        if (player != null) {
            try { position = player.getCurrentPosition(); } catch (IllegalStateException ignored) { }
        }
        playback.setState(state, position, state == PlaybackState.STATE_PLAYING ? 1f : 0f);
        mediaSession.setPlaybackState(playback.build());
    }

    private void startTicker() {
        if (receiverUpdatesRunning) return;
        receiverUpdatesRunning = true;
        handler.removeCallbacks(stateTicker);
        handler.post(stateTicker);
    }

    private void stopTicker() {
        handler.removeCallbacks(stateTicker);
        receiverUpdatesRunning = false;
    }

    private void publishState() {
        int position = 0;
        int duration = 0;
        boolean playing = isPlaying();
        if (player != null && playerPrepared) {
            try {
                position = player.getCurrentPosition();
                duration = player.getDuration();
            } catch (IllegalStateException ignored) { }
        }
        Intent state = new Intent(ACTION_STATE).setPackage(getPackageName())
                .putExtra("title", currentTitle)
                .putExtra("playing", playing)
                .putExtra("position", position)
                .putExtra("duration", duration)
                .putExtra("index", currentIndex)
                .putExtra("count", playlist.size())
                .putExtra("error", errorMessage);
        sendBroadcast(state);
    }

    @Override
    public void onDestroy() {
        stopTicker();
        releasePlayer();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
