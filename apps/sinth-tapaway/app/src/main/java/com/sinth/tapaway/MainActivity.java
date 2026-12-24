package com.sinth.tapaway;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Locale;
import java.util.Random;

/**
 * Sinth TapAway — puzzle de setas geométricas.
 * Fases geradas de trás para frente a partir de uma ordem de saída válida:
 * toda fase tem solução garantida. Progresso, recorde e som persistem.
 * O módulo de atualização consulta as releases tapaway-* no GitHub e só
 * oferece versão numericamente maior que a instalada.
 */
public class MainActivity extends Activity {
    static final int MAX_LEVEL = 60;
    static final int[] COLORS = {0xffef4444, 0xfff59e0b, 0xffeab308, 0xff22c55e,
            0xff06b6d4, 0xff3b82f6, 0xff8b5cf6, 0xffec4899};

    final Handler handler = new Handler();
    SharedPreferences prefs;
    FrameLayout root;
    Board board;
    TextView levelLabel, movesLabel, progressLabel, timeLabel, msgLabel, nextBtn, soundBtn;
    int stage = 1, moveCount = 0, hints = 0, undos = 0;
    long startAt;
    boolean soundOn = true;
    ToneGenerator tones;

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("tapaway", MODE_PRIVATE);
        soundOn = prefs.getBoolean("sound", true);
        getWindow().setStatusBarColor(0xffffffff);
        getWindow().setNavigationBarColor(0xffffffff);
        intro();
        checkUpdates(false);
    }

    int dp(float n) { return (int) (n * getResources().getDisplayMetrics().density + .5f); }

    void intro() {
        root = new FrameLayout(this);
        root.setBackgroundColor(0xffffffff);
        setContentView(root);
        root.addView(new Intro(this));
        handler.postDelayed(this::game, 1500);
    }

    TextView label(String s, int size, int color) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(size); t.setTextColor(color);
        return t;
    }

    TextView chip(String s) {
        TextView t = label(s, 12, 0xff182230);
        t.setTypeface(null, Typeface.BOLD);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(14), 0, dp(14), 0);
        android.graphics.drawable.GradientDrawable d = new android.graphics.drawable.GradientDrawable();
        d.setColor(0xfff1f3f6); d.setCornerRadius(dp(22));
        t.setBackground(d);
        return t;
    }

    void game() {
        root.removeAllViews();
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(20), dp(14), dp(20), dp(10));
        root.addView(col);

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        col.addView(top, new LinearLayout.LayoutParams(-1, dp(54)));
        levelLabel = label("FASE 01", 22, 0xff182230);
        levelLabel.setTypeface(null, Typeface.BOLD);
        top.addView(levelLabel, new LinearLayout.LayoutParams(0, -2, 1));
        progressLabel = label("0/0", 13, 0xff64748b); top.addView(progressLabel);
        movesLabel = label("MOV. 0", 13, 0xff64748b);
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(-2, -2);
        mp.leftMargin = dp(12); top.addView(movesLabel, mp);
        timeLabel = label("0:00", 13, 0xff64748b);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(-2, -2);
        tp.leftMargin = dp(12); top.addView(timeLabel, tp);

        msgLabel = label("Toque em uma seta para liberar o caminho.", 13, 0xff778190);
        col.addView(msgLabel, new LinearLayout.LayoutParams(-1, dp(30)));

        board = new Board(this);
        col.addView(board, new LinearLayout.LayoutParams(-1, 0, 1));

        LinearLayout row1 = new LinearLayout(this);
        row1.setGravity(Gravity.CENTER);
        col.addView(row1, new LinearLayout.LayoutParams(-1, dp(50)));
        TextView hint = chip("DICA"); row1.addView(hint, chipParams());
        hint.setOnClickListener(v -> board.hint());
        TextView undo = chip("DESFAZER"); row1.addView(undo, chipParams());
        undo.setOnClickListener(v -> board.undo());
        TextView restart = chip("REINICIAR"); row1.addView(restart, chipParams());
        restart.setOnClickListener(v -> load(stage));

        LinearLayout row2 = new LinearLayout(this);
        row2.setGravity(Gravity.CENTER);
        col.addView(row2, new LinearLayout.LayoutParams(-1, dp(50)));
        TextView levels = chip("FASES"); row2.addView(levels, chipParams());
        levels.setOnClickListener(v -> showLevels());
        soundBtn = chip(soundOn ? "SOM: LIGADO" : "SOM: DESLIGADO"); row2.addView(soundBtn, chipParams());
        soundBtn.setOnClickListener(v -> {
            soundOn = !soundOn;
            prefs.edit().putBoolean("sound", soundOn).apply();
            soundBtn.setText(soundOn ? "SOM: LIGADO" : "SOM: DESLIGADO");
            if (soundOn) tone(880);
        });
        nextBtn = chip("PRÓXIMA →"); row2.addView(nextBtn, chipParams());
        nextBtn.setAlpha(0.35f);
        nextBtn.setOnClickListener(v -> { if (board.solvedAll && stage < MAX_LEVEL) load(stage + 1); });

        TextView update = label("Verificar atualização · v" + BuildConfig.VERSION_NAME, 12, 0xff94a3b8);
        update.setGravity(Gravity.CENTER);
        col.addView(update, new LinearLayout.LayoutParams(-1, dp(34)));
        update.setOnClickListener(v -> checkUpdates(true));

        load(Math.min(prefs.getInt("level", 1), prefs.getInt("unlocked", 1)));
        handler.post(ticker);
    }

    LinearLayout.LayoutParams chipParams() {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, dp(42));
        p.leftMargin = dp(4); p.rightMargin = dp(4);
        return p;
    }

    final Runnable ticker = new Runnable() {
        public void run() {
            if (timeLabel != null && board != null && !board.solvedAll) {
                long s = (System.currentTimeMillis() - startAt) / 1000;
                timeLabel.setText(String.format(Locale.US, "%d:%02d", s / 60, s % 60));
            }
            handler.postDelayed(this, 500);
        }
    };

    void load(int n) {
        stage = Math.max(1, Math.min(MAX_LEVEL, n));
        moveCount = 0; hints = 0; undos = 0;
        startAt = System.currentTimeMillis();
        prefs.edit().putInt("level", stage).apply();
        if (nextBtn != null) nextBtn.setAlpha(0.35f);
        if (msgLabel != null) msgLabel.setText("Toque em uma seta para liberar o caminho.");
        if (board != null) { board.setStage(stage); hud(); }
    }

    void hud() {
        levelLabel.setText(String.format(Locale.US, "FASE %02d", stage));
        progressLabel.setText(board.gone + "/" + board.arrows.size());
        movesLabel.setText("MOV. " + moveCount);
    }

    void showLevels() {
        int unlocked = prefs.getInt("unlocked", 1);
        ScrollView scroll = new ScrollView(this);
        LinearLayout grid = new LinearLayout(this);
        grid.setOrientation(LinearLayout.VERTICAL);
        grid.setPadding(dp(16), dp(8), dp(16), dp(8));
        scroll.addView(grid);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Fases").setView(scroll).create();
        for (int r = 0; r < MAX_LEVEL / 6; r++) {
            LinearLayout row = new LinearLayout(this);
            grid.addView(row);
            for (int c = 1; c <= 6; c++) {
                final int n = r * 6 + c;
                TextView b = chip(String.valueOf(n));
                b.setAlpha(n <= unlocked ? 1f : 0.3f);
                LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(44), 1);
                p.setMargins(dp(3), dp(3), dp(3), dp(3));
                row.addView(b, p);
                b.setOnClickListener(v -> { if (n <= unlocked) { load(n); dialog.dismiss(); } });
            }
        }
        dialog.show();
    }

    void solved() {
        long sec = Math.max(1, (System.currentTimeMillis() - startAt) / 1000);
        int score = (int) Math.max(300, 1200 - moveCount * 18 - sec * 3 - hints * 90 - undos * 50);
        int stars = score >= 950 ? 3 : score >= 700 ? 2 : 1;
        int prev = prefs.getInt("best." + stage, 0);
        SharedPreferences.Editor e = prefs.edit();
        if (score > prev) e.putInt("best." + stage, score);
        e.putInt("unlocked", Math.max(prefs.getInt("unlocked", 1), Math.min(MAX_LEVEL, stage + 1)));
        e.apply();
        nextBtn.setAlpha(stage < MAX_LEVEL ? 1f : 0.35f);
        StringBuilder starText = new StringBuilder();
        for (int i = 0; i < 3; i++) starText.append(i < stars ? "★" : "☆");
        msgLabel.setText("Fase concluída! " + starText + " " + score + " pontos"
                + (score > prev ? " · novo recorde!" : ""));
        tone(1046);
        new AlertDialog.Builder(this)
                .setTitle("Fase " + stage + " concluída " + starText)
                .setMessage(score + " pontos · " + moveCount + " movimentos · " + sec + "s"
                        + (score > prev ? "\nNovo recorde da fase!" : "\nRecorde: " + prev + " pontos"))
                .setPositiveButton(stage >= MAX_LEVEL ? "Recomeçar" : "Próxima fase",
                        (d, w) -> load(stage >= MAX_LEVEL ? 1 : stage + 1))
                .setNegativeButton("Repetir", (d, w) -> load(stage))
                .show();
    }

    void tone(int freq) {
        if (!soundOn) return;
        try {
            if (tones == null) tones = new ToneGenerator(AudioManager.STREAM_MUSIC, 45);
            tones.startTone(freq > 900 ? ToneGenerator.TONE_PROP_ACK : ToneGenerator.TONE_PROP_BEEP, 120);
        } catch (Exception ignored) { }
    }

    void buzz() {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v != null) v.vibrate(35);
        } catch (Exception ignored) { }
    }

    /** Módulo de atualização: releases tapaway-* do GitHub, só versão maior. */
    void checkUpdates(boolean manual) {
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(
                        "https://api.github.com/repos/linkialex-star/SINTH-S/releases?per_page=20")
                        .openConnection();
                c.setConnectTimeout(5000); c.setReadTimeout(5000);
                c.setRequestProperty("Accept", "application/vnd.github+json");
                if (c.getResponseCode() != 200) throw new Exception("http");
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                InputStream in = c.getInputStream();
                byte[] buf = new byte[4096]; int n;
                while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
                JSONArray rels = new JSONArray(out.toString("UTF-8"));
                String bestTag = null, bestUrl = null;
                int[] bestVer = parseVersion(BuildConfig.VERSION_NAME);
                for (int i = 0; i < rels.length(); i++) {
                    JSONObject rel = rels.optJSONObject(i);
                    if (rel == null) continue;
                    String tag = rel.optString("tag_name", "");
                    if (!tag.startsWith("tapaway-v")) continue;
                    int[] ver = parseVersion(tag.substring("tapaway-v".length()));
                    if (compareVersion(ver, bestVer) <= 0) continue;
                    JSONArray assets = rel.optJSONArray("assets");
                    if (assets == null) continue;
                    for (int j = 0; j < assets.length(); j++) {
                        JSONObject asset = assets.optJSONObject(j);
                        if (asset != null && asset.optString("name", "")
                                .toLowerCase(Locale.ROOT).endsWith(".apk")) {
                            bestVer = ver; bestTag = tag;
                            bestUrl = asset.optString("browser_download_url", null);
                        }
                    }
                }
                if (bestTag != null && bestUrl != null) {
                    final String tag = bestTag, url = bestUrl;
                    runOnUiThread(() -> new AlertDialog.Builder(this)
                            .setTitle("Nova versão do Sinth TapAway")
                            .setMessage(tag.replace("tapaway-", "") + " está disponível. "
                                    + "Baixe o APK e confirme a instalação no Android — "
                                    + "seu progresso é mantido.")
                            .setPositiveButton("Baixar atualização",
                                    (d, w) -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))))
                            .setNegativeButton("Depois", null)
                            .show());
                } else if (manual) {
                    runOnUiThread(() -> new AlertDialog.Builder(this)
                            .setTitle("Sinth TapAway")
                            .setMessage("Você já está na versão mais recente (v"
                                    + BuildConfig.VERSION_NAME + ").")
                            .setPositiveButton("OK", null).show());
                }
            } catch (Exception e) {
                if (manual) runOnUiThread(() -> new AlertDialog.Builder(this)
                        .setTitle("Sinth TapAway")
                        .setMessage("Não consegui verificar atualizações agora. Tente de novo com internet.")
                        .setPositiveButton("OK", null).show());
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    static int[] parseVersion(String s) {
        String[] parts = s.trim().split("\\.");
        int[] v = new int[3];
        for (int i = 0; i < Math.min(3, parts.length); i++) {
            try { v[i] = Integer.parseInt(parts[i].replaceAll("[^0-9]", "")); }
            catch (Exception e) { v[i] = 0; }
        }
        return v;
    }

    static int compareVersion(int[] a, int[] b) {
        for (int i = 0; i < 3; i++) if (a[i] != b[i]) return a[i] - b[i];
        return 0;
    }

    class Intro extends View {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float progress;
        Intro(Activity a) {
            super(a);
            android.animation.ValueAnimator v = android.animation.ValueAnimator.ofFloat(0f, 1f);
            v.setDuration(1400);
            v.addUpdateListener(x -> { progress = (float) x.getAnimatedValue(); invalidate(); });
            v.start();
        }
        @Override protected void onDraw(Canvas c) {
            float x = getWidth() / 2f, y = getHeight() / 2f;
            p.setTextAlign(Paint.Align.CENTER);
            p.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
            p.setTextSize(dp(32)); p.setColor(0xff182230);
            c.drawText("SINTH", x, y - dp(12), p);
            p.setTypeface(Typeface.DEFAULT); p.setTextSize(dp(12)); p.setColor(0xff687386);
            c.drawText("T A P A W A Y", x, y + dp(18), p);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(dp(3)); p.setStrokeCap(Paint.Cap.SQUARE);
            for (int i = 0; i < 8; i++) {
                p.setColor(COLORS[i]);
                float sx = x - dp(56) + i * dp(16);
                float lift = (float) Math.sin(progress * Math.PI + i * 0.45) * dp(7);
                c.drawLine(sx, y + dp(52) - lift, sx + dp(10), y + dp(52) - lift, p);
            }
            p.setStyle(Paint.Style.FILL);
        }
    }

    static class Arrow {
        int x1, y1, x2, y2, color;
        boolean out;
        float travel, alpha = 1, shake, flash;
        Arrow(int a, int b, int c, int d, int e) { x1 = a; y1 = b; x2 = c; y2 = d; color = e; }
    }

    class Board extends View {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        ArrayList<Arrow> arrows = new ArrayList<>();
        final ArrayList<Arrow> history = new ArrayList<>();
        int gone = 0, size = 5;
        boolean solvedAll = false, animating = false;

        Board(Activity a) { super(a); }

        /** Geração reversa: cada seta colocada tem a saída livre das já colocadas. */
        void setStage(int level) {
            size = Math.min(9, 5 + (level - 1) / 6);
            int count = Math.min(18, 6 + (int) ((level - 1) * 0.25));
            arrows = generate(level, size, count);
            gone = 0; solvedAll = false; animating = false;
            history.clear();
            invalidate();
        }

        ArrayList<Arrow> generate(int level, int sz, int count) {
            for (int attempt = 0; attempt < 60; attempt++) {
                Random rand = new Random(1234567L + level * 7919L + attempt * 104729L);
                ArrayList<Arrow> placed = new ArrayList<>();
                HashSet<String> occ = new HashSet<>();
                int guard = 0;
                while (placed.size() < count && guard++ < 4000) {
                    boolean horiz = rand.nextBoolean();
                    int dir = rand.nextBoolean() ? 1 : -1;
                    int len = 1 + rand.nextInt(Math.min(4, sz - 1));
                    int x1 = rand.nextInt(sz), y1 = rand.nextInt(sz);
                    int x2 = horiz ? x1 + dir * len : x1;
                    int y2 = horiz ? y1 : y1 + dir * len;
                    if (x2 < 0 || y2 < 0 || x2 >= sz || y2 >= sz) continue;
                    Arrow a = new Arrow(x1, y1, x2, y2, COLORS[placed.size() % 8]);
                    boolean bad = false;
                    for (int[] cell : segCells(a)) if (occ.contains(cell[0] + "," + cell[1])) bad = true;
                    for (int[] cell : pathCells(a, sz)) if (occ.contains(cell[0] + "," + cell[1])) bad = true;
                    if (bad) continue;
                    for (int[] cell : segCells(a)) occ.add(cell[0] + "," + cell[1]);
                    placed.add(a);
                }
                if (placed.size() < count) continue;
                ArrayList<Arrow> result = new ArrayList<>();
                for (int i = placed.size() - 1; i >= 0; i--) result.add(placed.get(i));
                int clear = 0;
                for (Arrow a : result) if (blockerOf(a, result, sz) == null) clear++;
                if (level > 2 && (clear == 0 || clear > (int) Math.ceil(count * 0.55))) continue;
                return result;
            }
            ArrayList<Arrow> fallback = new ArrayList<>();
            fallback.add(new Arrow(0, 2, 2, 2, COLORS[4]));
            return fallback;
        }

        ArrayList<int[]> segCells(Arrow a) {
            ArrayList<int[]> cells = new ArrayList<>();
            int dx = Integer.signum(a.x2 - a.x1), dy = Integer.signum(a.y2 - a.y1);
            int x = a.x1, y = a.y1;
            cells.add(new int[]{x, y});
            while (x != a.x2 || y != a.y2) { x += dx; y += dy; cells.add(new int[]{x, y}); }
            return cells;
        }

        ArrayList<int[]> pathCells(Arrow a, int sz) {
            ArrayList<int[]> cells = new ArrayList<>();
            int dx = Integer.signum(a.x2 - a.x1), dy = Integer.signum(a.y2 - a.y1);
            int x = a.x2 + dx, y = a.y2 + dy;
            while (x >= 0 && y >= 0 && x < sz && y < sz) {
                cells.add(new int[]{x, y}); x += dx; y += dy;
            }
            return cells;
        }

        Arrow blockerOf(Arrow a, ArrayList<Arrow> all, int sz) {
            HashSet<String> path = new HashSet<>();
            for (int[] cell : pathCells(a, sz)) path.add(cell[0] + "," + cell[1]);
            for (Arrow b : all) {
                if (b == a || b.out) continue;
                for (int[] cell : segCells(b))
                    if (path.contains(cell[0] + "," + cell[1])) return b;
            }
            return null;
        }

        float unit() { return Math.min(getWidth(), getHeight()) / (size + 0.6f); }
        float originX() { return (getWidth() - unit() * (size - 1)) / 2f; }
        float originY() { return (getHeight() - unit() * (size - 1)) / 2f; }

        @Override protected void onDraw(Canvas c) {
            super.onDraw(c);
            float u = unit(), x0 = originX(), y0 = originY();
            p.setStyle(Paint.Style.FILL); p.setColor(0xffd9dee6);
            for (int x = 0; x < size; x++)
                for (int y = 0; y < size; y++)
                    c.drawCircle(x0 + x * u, y0 + y * u, dp(1.4f), p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.SQUARE);
            p.setStrokeJoin(Paint.Join.MITER);
            for (Arrow a : arrows) {
                if (a.out && a.alpha <= 0) continue;
                float dx = Integer.signum(a.x2 - a.x1), dy = Integer.signum(a.y2 - a.y1);
                float shakeOff = a.shake > 0 ? (float) Math.sin(System.currentTimeMillis() / 28.0) * dp(3) * a.shake : 0;
                float ox = dx * u * a.travel + (dy != 0 ? shakeOff : 0);
                float oy = dy * u * a.travel + (dx != 0 ? shakeOff : 0);
                p.setAlpha((int) (255 * Math.max(0, a.alpha)));
                p.setColor(a.flash > 0 ? 0xff17212f : a.color);
                p.setStrokeWidth(dp(a.flash > 0 ? 5 : 3.6f));
                float X1 = x0 + a.x1 * u + ox, Y1 = y0 + a.y1 * u + oy;
                float X2 = x0 + a.x2 * u + ox, Y2 = y0 + a.y2 * u + oy;
                Path path = new Path();
                path.moveTo(X1, Y1); path.lineTo(X2, Y2);
                float h = dp(13), w = dp(7);
                path.moveTo(X2, Y2); path.lineTo(X2 - dx * h - dy * w, Y2 - dy * h + dx * w);
                path.moveTo(X2, Y2); path.lineTo(X2 - dx * h + dy * w, Y2 - dy * h - dx * w);
                c.drawPath(path, p);
            }
            p.setAlpha(255);
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            if (e.getAction() != MotionEvent.ACTION_DOWN) return true;
            float u = unit();
            float px = (e.getX() - originX()) / u, py = (e.getY() - originY()) / u;
            Arrow hit = null; float best = 0.55f;
            for (Arrow a : arrows) {
                if (a.out) continue;
                float d = dist(px, py, a);
                if (d < best) { best = d; hit = a; }
            }
            if (hit != null) tap(hit);
            return true;
        }

        float dist(float x, float y, Arrow a) {
            float dx = a.x2 - a.x1, dy = a.y2 - a.y1;
            float t = Math.max(0, Math.min(1, ((x - a.x1) * dx + (y - a.y1) * dy) / (dx * dx + dy * dy + .001f)));
            return (float) Math.hypot(x - a.x1 - t * dx, y - a.y1 - t * dy);
        }

        void tap(Arrow a) {
            if (animating || a.out) return;
            Arrow blocker = blockerOf(a, arrows, size);
            moveCount++;
            if (blocker != null) {
                a.shake = 1; blocker.flash = 1;
                tone(300); buzz();
                msgLabel.setText("Bloqueada — quem segura essa seta está piscando.");
                animateValue(420, k -> {
                    a.shake = 1 - k; blocker.flash = 1 - k; invalidate();
                });
                hud();
                return;
            }
            animating = true;
            history.add(a);
            tone(700 + gone * 30);
            animateValue(460, k -> {
                a.travel = k * (size + 2);
                a.alpha = 1 - k;
                invalidate();
                if (k >= 1) {
                    a.out = true; a.alpha = 0; animating = false; gone++;
                    hud();
                    if (gone == arrows.size()) { solvedAll = true; solved(); }
                    else msgLabel.setText("Boa. Continue liberando.");
                }
            });
            hud();
        }

        void hint() {
            for (Arrow a : arrows) {
                if (!a.out && blockerOf(a, arrows, size) == null) {
                    hints++; a.flash = 1; tone(1046);
                    msgLabel.setText("Dica: a seta piscando está livre. (−90 pts)");
                    animateValue(900, k -> { a.flash = 1 - k; invalidate(); });
                    return;
                }
            }
            msgLabel.setText("Nenhuma seta livre agora — desfaça um movimento.");
        }

        void undo() {
            if (history.isEmpty()) { msgLabel.setText("Nada para desfazer."); return; }
            Arrow a = history.remove(history.size() - 1);
            undos++;
            a.out = false; a.travel = 0; a.alpha = 1;
            if (gone > 0) gone--;
            solvedAll = false;
            nextBtn.setAlpha(0.35f);
            msgLabel.setText("Movimento desfeito. (−50 pts)");
            invalidate(); hud();
        }

        interface AnimStep { void step(float k); }
        void animateValue(long duration, AnimStep step) {
            android.animation.ValueAnimator v = android.animation.ValueAnimator.ofFloat(0f, 1f);
            v.setDuration(duration);
            v.setInterpolator(new android.view.animation.AccelerateDecelerateInterpolator());
            v.addUpdateListener(x -> step.step((float) x.getAnimatedValue()));
            v.start();
        }
    }
}
