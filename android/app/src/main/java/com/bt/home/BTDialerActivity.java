package com.bt.home;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/** A private keypad that hands calls to Android's selected dialer for confirmation. */
public final class BTDialerActivity extends Activity {
    private static final int GRAPHITE = 0xFF111A18;
    private static final int CARD = 0xFF1E2B26;
    private static final int MINT = 0xFF92D8B8;
    private static final int TEXT = 0xFFF5F7F4;
    private static final int MUTED = 0xFFB9C4BE;
    private EditText number;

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
        root.setPadding(dp(24), dp(26), dp(24), dp(28));
        root.setBackgroundColor(GRAPHITE);

        TextView brand = new TextView(this);
        brand.setText("BT DIALER");
        brand.setTextColor(MINT);
        brand.setTextSize(12);
        brand.setLetterSpacing(.16f);
        brand.setTypeface(null, android.graphics.Typeface.BOLD);
        root.addView(brand, new LinearLayout.LayoutParams(-1, -2));

        number = new EditText(this);
        number.setSingleLine(true);
        number.setTextSize(30);
        number.setTextColor(TEXT);
        number.setHintTextColor(MUTED);
        number.setHint("Enter a number");
        number.setInputType(InputType.TYPE_CLASS_PHONE);
        number.setSelectAllOnFocus(false);
        number.setBackgroundTintList(ColorStateList.valueOf(MINT));
        number.setPadding(0, dp(18), 0, dp(12));
        LinearLayout.LayoutParams numberParams = new LinearLayout.LayoutParams(-1, dp(90));
        numberParams.topMargin = dp(20);
        root.addView(number, numberParams);

        GridLayout keypad = new GridLayout(this);
        keypad.setColumnCount(3);
        keypad.setRowCount(4);
        String[] keys = {"1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"};
        for (String key : keys) {
            Button digit = button(key, CARD, TEXT, 25);
            GridLayout.LayoutParams params = new GridLayout.LayoutParams();
            params.width = 0;
            params.height = dp(62);
            params.columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f);
            params.setMargins(dp(5), dp(5), dp(5), dp(5));
            keypad.addView(digit, params);
            digit.setOnClickListener(view -> number.append(key));
        }
        LinearLayout.LayoutParams keypadParams = new LinearLayout.LayoutParams(-1, -2);
        keypadParams.topMargin = dp(15);
        root.addView(keypad, keypadParams);

        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER);
        Button clear = button("Clear", GRAPHITE, MUTED, 14);
        controls.addView(clear, new LinearLayout.LayoutParams(0, dp(52), 1f));
        clear.setOnClickListener(view -> number.setText(""));
        Button backspace = button("⌫", GRAPHITE, MUTED, 22);
        controls.addView(backspace, new LinearLayout.LayoutParams(0, dp(52), 1f));
        backspace.setContentDescription("Delete last digit");
        backspace.setOnClickListener(view -> {
            int length = number.length();
            if (length > 0) number.getText().delete(length - 1, length);
        });
        LinearLayout.LayoutParams controlParams = new LinearLayout.LayoutParams(-1, -2);
        controlParams.topMargin = dp(6);
        root.addView(controls, controlParams);

        Button call = button("Open system dialer", MINT, GRAPHITE, 16);
        LinearLayout.LayoutParams callParams = new LinearLayout.LayoutParams(-1, dp(56));
        callParams.topMargin = dp(8);
        root.addView(call, callParams);
        call.setOnClickListener(view -> handOffToSystemDialer());

        TextView note = new TextView(this);
        note.setText("BT Dialer never places a call directly. Android's selected Phone app opens with your number for review and confirmation.");
        note.setTextColor(MUTED);
        note.setTextSize(11);
        note.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams noteParams = new LinearLayout.LayoutParams(-1, -2);
        noteParams.topMargin = dp(15);
        root.addView(note, noteParams);
        return root;
    }

    private Button button(String label, int background, int foreground, int textSize) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextColor(foreground);
        button.setTextSize(textSize);
        button.setAllCaps(false);
        button.setBackgroundTintList(ColorStateList.valueOf(background));
        return button;
    }

    private void handOffToSystemDialer() {
        String value = number.getText().toString().trim();
        if (value.isEmpty()) {
            Toast.makeText(this, "Enter a phone number first.", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent = new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", value, null));
        try { startActivity(intent); }
        catch (ActivityNotFoundException ignored) { Toast.makeText(this, "No Android dialer is available.", Toast.LENGTH_LONG).show(); }
        catch (Exception ignored) { Toast.makeText(this, "Could not open the Android dialer.", Toast.LENGTH_SHORT).show(); }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
