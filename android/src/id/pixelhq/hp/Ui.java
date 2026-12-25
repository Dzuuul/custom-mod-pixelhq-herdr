package id.pixelhq.hp;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.text.format.DateFormat;
import android.text.format.DateUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.Date;

/** Potongan tampilan yang dipakai semua layar. */
abstract class Ui extends Activity {
    static final int BG = 0xff11111b, CARD = 0xff1e1e2e, FIELD = 0xff313244, TEXT = 0xffcdd6f4, DIM = 0xffa6adc8, BLUE = 0xff89b4fa, GREEN = 0xffa6e3a1,
        RED = 0xfff38ba8, PINK = 0xfff5c2e7, AMBER = 0xfff9b84a, TEAL = 0xff94e2d5, SKY = 0xff74c7ec, PEACH = 0xfffab387, LILAC = 0xffb4befe;

    int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    LinearLayout column() { LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); return l; }
    LinearLayout row() { LinearLayout l = new LinearLayout(this); l.setGravity(Gravity.CENTER_VERTICAL); return l; }
    ScrollView scroll(View body) { ScrollView s = new ScrollView(this); s.setBackgroundColor(BG); s.setFillViewport(true); s.addView(body); return s; }
    GradientDrawable box(int fill, int edge) { GradientDrawable g = new GradientDrawable(); g.setColor(fill); g.setCornerRadius(dp(6)); g.setStroke(dp(1), edge); return g; }
    TextView text(String s, int sp, int color) { TextView t = new TextView(this); t.setText(s); t.setTextSize(sp); t.setTextColor(color); return t; }
    TextView heading(String s, int sp, int color) { TextView t = text(s, sp, color); t.setTypeface(Typeface.MONOSPACE, Typeface.BOLD); return t; }

    <T extends View> T gap(T v, int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        v.setLayoutParams(p);
        return v;
    }
    /** Masukkan ke baris: lebarnya dibagi menurut `weight`, berjarak dari yang sebelumnya. */
    void share(LinearLayout row, View v, float weight) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, weight);
        if (row.getChildCount() > 0) p.leftMargin = dp(8);
        row.addView(v, p);
    }

    TextView button(String s, int color, View.OnClickListener act) {
        TextView b = text(s, 15, color);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(48));
        b.setPadding(dp(12), dp(8), dp(12), dp(8));
        b.setBackground(box(FIELD, FIELD));
        b.setFocusable(true);
        b.setOnClickListener(act);
        b.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View v, AccessibilityNodeInfo i) { super.onInitializeAccessibilityNodeInfo(v, i); i.setClassName("android.widget.Button"); }
        });
        return b;
    }
    /** Tombol yang bisa terpilih (tab, space, model). Yang terpilih berwarna penuh. */
    void select(TextView b, boolean on, int color) {
        b.setSelected(on);
        b.setTextColor(on ? BG : color);
        b.setBackground(box(on ? color : FIELD, on ? color : FIELD));
    }
    /** Sebaris pilihan yang bisa digeser; `pick` dipanggil dengan nomor yang diketuk. */
    interface Pick { void pick(int i); }
    View chips(String[] labels, int chosen, int color, Pick pick) {
        LinearLayout row = row();
        TextView[] all = new TextView[labels.length];
        for (int i = 0; i < labels.length; i++) {
            int n = i;
            all[i] = button(labels[i], color, v -> { for (int k = 0; k < all.length; k++) select(all[k], k == n, color); pick.pick(n); });
            select(all[i], i == chosen, color);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            if (i > 0) p.leftMargin = dp(8);
            row.addView(all[i], p);
        }
        HorizontalScrollView s = new HorizontalScrollView(this);
        s.setHorizontalScrollBarEnabled(false);
        s.addView(row);
        return s;
    }

    EditText field(String hint) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setHintTextColor(0xff7f849c);
        e.setTextColor(TEXT);
        e.setTextSize(15);
        e.setPadding(dp(12), dp(10), dp(12), dp(10));
        e.setBackground(box(BG, 0xff585b70));
        return e;
    }
    EditText prose(String hint, int lines) {
        EditText e = field(hint);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        e.setMaxLines(lines);
        return e;
    }

    void confirm(String question, String yes, Runnable act) {
        new AlertDialog.Builder(this).setMessage(question).setPositiveButton(yes, (d, w) -> act.run()).setNegativeButton("Batal", null).show();
    }
    static final class Look { String label; int color; Look(String l, int c) { label = l; color = c; } }
    static Look lookOf(String s) {
        switch (s) {
            case "nanya": return new Look("PERLU JAWABAN", PINK);
            case "gagal": return new Look("GAGAL", RED);
            case "stop": return new Look("DIHENTIKAN", PEACH);
            case "jalan": return new Look("DIKERJAKAN", AMBER);
            case "cek": return new Look("DICEK", SKY);
            case "tahan": return new Look("DITAHAN", TEAL);
            case "tunggu": return new Look("NUNGGU STAF", AMBER);
            case "kelar": return new Look("SELESAI", GREEN);
            default: return new Look("ANTREAN", BLUE);
        }
    }

    String clock(long ms) { return DateFormat.getTimeFormat(this).format(new Date(ms)); }
    /** "14.30", atau "Jum 14.30" kalau bukan hari ini. */
    String when(long ms) { return when(this, ms); }
    static String when(Context c, long ms) {
        String t = DateFormat.getTimeFormat(c).format(new Date(ms));
        return DateUtils.isToday(ms) ? t : DateFormat.format("EEE", ms) + " " + t;
    }
}
