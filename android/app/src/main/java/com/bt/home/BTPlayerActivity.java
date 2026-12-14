package com.bt.home;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.LinkedHashSet;

/** BT Player: plays user-selected local audio and publishes standard media controls. */
public final class BTPlayerActivity extends Activity {
    private static final int REQUEST_AUDIO_FILES = 6101;
    private static final int GRAPHITE = 0xFF101817;
    private static final int CARD = 0xFF1C2724;
    private static final int MINT = 0xFF8FD6B5;
    private static final int TEXT = 0xFFF5F7F4;
    private static final int MUTED = 0xFFB6C1BC;

    private TextView titleView;
    private TextView subtitleView;
    private TextView counterView;
    private TextView playPauseView;
    private SeekBar progress;
    private boolean playing;
    private boolean draggingProgress;

    private final BroadcastReceiver playerStateReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (intent == null || !BTPlayerService.ACTION_STATE.equals(intent.getAction())) return;
            String title = intent.getStringExtra("title");
            String error = intent.getStringExtra("error");
            int index = intent.getIntExtra("index", -1);
            int count = intent.getIntExtra("count", 0);
            int position = intent.getIntExtra("position", 0);
            int duration = intent.getIntExtra("duration", 0);
            playing = intent.getBooleanExtra("playing", false);
            titleView.setText(title == null ? "Choose audio files" : title);
            subtitleView.setText(error == null || error.isEmpty()
                    ? (playing ? "Playing from this device" : "Ready · local audio") : error);
            counterView.setText(count > 0 ? "TRACK " + (index + 1) + " / " + count : "LOCAL AUDIO · PRIVATE TO YOUR DEVICE");
            playPauseView.setText(playing ? "Ⅱ" : "▶");
            playPauseView.setContentDescription(playing ? "Pause" : "Play");
            if (!draggingProgress) {
                progress.setMax(Math.max(1, duration));
                progress.setProgress(Math.max(0, Math.min(position, Math.max(1, duration))));
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(GRAPHITE);
        getWindow().setNavigationBarColor(GRAPHITE);
        setContentView(buildContent());
    }

    private View buildContent() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setPadding(dp(22), dp(22), dp(22), dp(24));
        root.setBackgroundColor(GRAPHITE);

        TextView brand = text("BT PLAYER", 12, MINT, true);
        brand.setLetterSpacing(.16f);
        LinearLayout.LayoutParams brandParams = new LinearLayout.LayoutParams(-1, -2);
        brandParams.bottomMargin = dp(20);
        root.addView(brand, brandParams);

        LinearLayout artwork = new LinearLayout(this);
        artwork.setGravity(Gravity.CENTER);
        artwork.setOrientation(LinearLayout.VERTICAL);
        artwork.setBackgroundTintList(ColorStateList.valueOf(CARD));
        artwork.setBackgroundColor(CARD);
        TextView note = text("♫", 74, MINT, true);
        note.setGravity(Gravity.CENTER);
        artwork.addView(note, new LinearLayout.LayoutParams(-1, dp(190)));
        LinearLayout.LayoutParams artworkParams = new LinearLayout.LayoutParams(-1, dp(190));
        artworkParams.bottomMargin = dp(24);
        root.addView(artwork, artworkParams);

        titleView = text("Choose audio files", 21, TEXT, true);
        titleView.setGravity(Gravity.CENTER);
        titleView.setMaxLines(2);
        root.addView(titleView, new LinearLayout.LayoutParams(-1, -2));
        subtitleView = text("Your music stays on your device", 13, MUTED, false);
        subtitleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subtitleParams = new LinearLayout.LayoutParams(-1, -2);
        subtitleParams.topMargin = dp(7);
        root.addView(subtitleView, subtitleParams);
        counterView = text("LOCAL AUDIO · PRIVATE TO YOUR DEVICE", 10, MUTED, true);
        counterView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams counterParams = new LinearLayout.LayoutParams(-1, -2);
        counterParams.topMargin = dp(22);
        root.addView(counterView, counterParams);

        progress = new SeekBar(this);
        progress.setProgressTintList(ColorStateList.valueOf(MINT));
        progress.setThumbTintList(ColorStateList.valueOf(MINT));
        progress.setMax(1);
        LinearLayout.LayoutParams progressParams = new LinearLayout.LayoutParams(-1, -2);
        progressParams.topMargin = dp(6);
        root.addView(progress, progressParams);
        progress.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int value, boolean fromUser) { }
            @Override public void onStartTrackingTouch(SeekBar seekBar) { draggingProgress = true; }
            @Override public void onStopTrackingTouch(SeekBar seekBar) {
                draggingProgress = false;
                sendPlayerAction(BTPlayerService.ACTION_SEEK, seekBar.getProgress());
            }
        });

        LinearLayout transport = new LinearLayout(this);
        transport.setGravity(Gravity.CENTER);
        Button previous = button("‹", CARD, TEXT);
        previous.setContentDescription("Previous track");
        transport.addView(previous, buttonParams(58));
        previous.setOnClickListener(view -> sendPlayerAction(BTPlayerService.ACTION_PREVIOUS, null));

        Button playPause = button("▶", MINT, GRAPHITE);
        playPauseView = playPause;
        playPause.setTextSize(24);
        playPause.setContentDescription("Play");
        LinearLayout.LayoutParams playParams = buttonParams(74);
        playParams.setMargins(dp(14), 0, dp(14), 0);
        transport.addView(playPause, playParams);
        playPause.setOnClickListener(view -> sendPlayerAction(
                playing ? BTPlayerService.ACTION_PAUSE : BTPlayerService.ACTION_PLAY, null));

        Button next = button("›", CARD, TEXT);
        next.setContentDescription("Next track");
        transport.addView(next, buttonParams(58));
        next.setOnClickListener(view -> sendPlayerAction(BTPlayerService.ACTION_NEXT, null));
        LinearLayout.LayoutParams transportParams = new LinearLayout.LayoutParams(-1, -2);
        transportParams.topMargin = dp(12);
        root.addView(transport, transportParams);

        Button chooseFiles = button("Choose audio files", CARD, MINT);
        LinearLayout.LayoutParams chooseParams = new LinearLayout.LayoutParams(-1, dp(52));
        chooseParams.topMargin = dp(22);
        root.addView(chooseFiles, chooseParams);
        chooseFiles.setOnClickListener(view -> chooseAudioFiles());

        Button openInstalled = button("Open another installed music app", GRAPHITE, MUTED);
        LinearLayout.LayoutParams installedParams = new LinearLayout.LayoutParams(-1, dp(46));
        installedParams.topMargin = dp(4);
        root.addView(openInstalled, installedParams);
        openInstalled.setOnClickListener(view -> openInstalledMusicApp());

        TextView privacy = text("Only files you select are accessed. BT Island can control playback after you grant media-session access.", 11, MUTED, false);
        privacy.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams privacyParams = new LinearLayout.LayoutParams(-1, -2);
        privacyParams.topMargin = dp(14);
        root.addView(privacy, privacyParams);
        return root;
    }

    private TextView text(String value, int sp, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(sp);
        view.setTextColor(color);
        if (bold) view.setTypeface(null, android.graphics.Typeface.BOLD);
        return view;
    }

    private Button button(String label, int background, int foreground) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextColor(foreground);
        button.setTextSize(14);
        button.setAllCaps(false);
        button.setBackgroundTintList(ColorStateList.valueOf(background));
        return button;
    }

    private LinearLayout.LayoutParams buttonParams(int sizeDp) {
        return new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp));
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void chooseAudioFiles() {
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType("audio/*");
        picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        picker.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try { startActivityForResult(picker, REQUEST_AUDIO_FILES); }
        catch (Exception ignored) { Toast.makeText(this, "Android could not open the audio picker.", Toast.LENGTH_SHORT).show(); }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_AUDIO_FILES || resultCode != RESULT_OK || data == null) return;
        LinkedHashSet<String> uris = new LinkedHashSet<>();
        if (data.getClipData() != null) {
            for (int index = 0; index < data.getClipData().getItemCount(); index++) {
                Uri uri = data.getClipData().getItemAt(index).getUri();
                if (uri != null) persistUriAndAdd(uri, data.getFlags(), uris);
            }
        } else if (data.getData() != null) {
            persistUriAndAdd(data.getData(), data.getFlags(), uris);
        }
        if (uris.isEmpty()) {
            Toast.makeText(this, "No audio files were selected.", Toast.LENGTH_SHORT).show();
            return;
        }
        ArrayList<String> selected = new ArrayList<>(uris);
        Intent service = new Intent(this, BTPlayerService.class)
                .setAction(BTPlayerService.ACTION_LOAD_PLAYLIST)
                .putStringArrayListExtra(BTPlayerService.EXTRA_URIS, selected);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(service);
            else startService(service);
        } catch (Exception ignored) {
            Toast.makeText(this, "BT Player could not start. Check notification permission and try again.", Toast.LENGTH_LONG).show();
        }
    }

    private void persistUriAndAdd(Uri uri, int flags, LinkedHashSet<String> uris) {
        try {
            int permission = flags & Intent.FLAG_GRANT_READ_URI_PERMISSION;
            if (permission != 0) getContentResolver().takePersistableUriPermission(uri, permission);
        } catch (Exception ignored) {
            // Some document providers grant only temporary access; playback can still start now.
        }
        uris.add(uri.toString());
    }

    private void sendPlayerAction(String action, Integer position) {
        Intent intent = new Intent(this, BTPlayerService.class).setAction(action);
        if (position != null) intent.putExtra("position", position);
        try { startService(intent); }
        catch (Exception ignored) { Toast.makeText(this, "BT Player is not ready yet.", Toast.LENGTH_SHORT).show(); }
    }

    private void openInstalledMusicApp() {
        Intent intent = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC);
        try { startActivity(intent); }
        catch (Exception ignored) { Toast.makeText(this, "No compatible installed music app was found.", Toast.LENGTH_SHORT).show(); }
    }

    @Override
    protected void onStart() {
        super.onStart();
        IntentFilter filter = new IntentFilter(BTPlayerService.ACTION_STATE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) registerReceiver(playerStateReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(playerStateReceiver, filter);
        sendPlayerAction(BTPlayerService.ACTION_QUERY, null);
    }

    @Override
    protected void onStop() {
        try { unregisterReceiver(playerStateReceiver); } catch (IllegalArgumentException ignored) { }
        super.onStop();
    }
}
