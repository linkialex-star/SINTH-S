package com.sinth.tapaway;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Camera;
import android.graphics.Matrix;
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
import android.view.ScaleGestureDetector;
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
    static final int MAX_LEVEL = 100;
    static final int[] COLORS = {0xffef4444, 0xfff59e0b, 0xffeab308, 0xff22c55e,
            0xff06b6d4, 0xff3b82f6, 0xff8b5cf6, 0xffec4899};

    final Handler handler = new Handler();
    SharedPreferences prefs;
    FrameLayout root;
    Board board;
    TextView levelLabel, movesLabel, progressLabel, timeLabel, msgLabel, nextBtn, soundBtn;
    int stage = 1, moveCount = 0, hints = 0, undos = 0, hearts = 3, combo = 0, bestCombo = 0;
    TextView heartsLabel, comboLabel;
    long startAt;
    boolean soundOn = true;
    ToneGenerator tones;

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("tapaway", MODE_PRIVATE);
        soundOn = prefs.getBoolean("sound", true);
        getWindow().setStatusBarColor(0xff070b12);
        getWindow().setNavigationBarColor(0xff070b12);
        intro();
        checkUpdates(false);
    }

    int dp(float n) { return (int) (n * getResources().getDisplayMetrics().density + .5f); }

    void intro() {
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff070b12);
        setContentView(root);
        root.addView(new Intro(this));
        handler.postDelayed(this::game, 2200);
    }

    TextView label(String s, int size, int color) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(size); t.setTextColor(color);
        return t;
    }

    TextView chip(String s) {
        TextView t = label(s, 12, 0xfff4f7fb);
        t.setTypeface(null, Typeface.BOLD);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(14), 0, dp(14), 0);
        android.graphics.drawable.GradientDrawable d = new android.graphics.drawable.GradientDrawable();
        d.setColor(0xff0e1a2e); d.setStroke(dp(1), 0xff2b3d57); d.setCornerRadius(dp(22));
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
        levelLabel = label("FASE 01", 22, 0xfff4f7fb);
        levelLabel.setTypeface(null, Typeface.BOLD);
        top.addView(levelLabel, new LinearLayout.LayoutParams(0, -2, 1));
        progressLabel = label("0/0", 13, 0xff93a4bb); top.addView(progressLabel);
        movesLabel = label("MOV. 0", 13, 0xff93a4bb);
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(-2, -2);
        mp.leftMargin = dp(12); top.addView(movesLabel, mp);
        timeLabel = label("0:00", 13, 0xff93a4bb);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(-2, -2);
        tp.leftMargin = dp(12); top.addView(timeLabel, tp);

        LinearLayout hud2 = new LinearLayout(this);
        heartsLabel = label("\u2665\u2665\u2665", 16, 0xfffb7185);
        hud2.addView(heartsLabel, new LinearLayout.LayoutParams(0, -2, 1));
        comboLabel = label("COMBO \u00d70", 13, 0xff38c6d9);
        comboLabel.setTypeface(null, Typeface.BOLD);
        hud2.addView(comboLabel);
        col.addView(hud2, new LinearLayout.LayoutParams(-1, dp(28)));
        msgLabel = label("Toque em uma seta com o caminho livre até a borda.", 13, 0xff93a4bb);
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

        TextView update = label("Verificar atualização · v" + BuildConfig.VERSION_NAME, 12, 0xff93a4bb);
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
        moveCount = 0; hints = 0; undos = 0; hearts = 3; combo = 0; bestCombo = 0;
        startAt = System.currentTimeMillis();
        prefs.edit().putInt("level", stage).apply();
        if (nextBtn != null) nextBtn.setAlpha(0.35f);
        if (msgLabel != null) msgLabel.setText("Toque em uma seta com o caminho livre até a borda.");
        if (board != null) { board.setStage(stage); hud(); }
    }

    void hud() {
        levelLabel.setText(String.format(Locale.US, "FASE %02d", stage));
        progressLabel.setText(board.gone + "/" + board.arrows.size());
        movesLabel.setText("MOV. " + moveCount);
        if (heartsLabel != null) {
            StringBuilder hb = new StringBuilder();
            for (int i = 0; i < 3; i++) hb.append(i < hearts ? "\u2665" : "\u2661");
            heartsLabel.setText(hb.toString());
        }
        if (comboLabel != null) comboLabel.setText("COMBO \u00d7" + combo);
    }

    void showLevels() {
        int unlocked = prefs.getInt("unlocked", 1);
        ScrollView scroll = new ScrollView(this);
        LinearLayout grid = new LinearLayout(this);
        grid.setOrientation(LinearLayout.VERTICAL);
        grid.setPadding(dp(16), dp(8), dp(16), dp(8));
        scroll.addView(grid);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Fases").setView(scroll).create();
        for (int r = 0; r < (MAX_LEVEL + 5) / 6; r++) {
            LinearLayout row = new LinearLayout(this);
            grid.addView(row);
            for (int c = 1; c <= 6; c++) {
                final int n = r * 6 + c;
                if (n > MAX_LEVEL) break;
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
        int score = (int) Math.max(300, 1400 - moveCount * 14 - sec * 3 - hints * 90 - undos * 50 - (3 - hearts) * 120 + bestCombo * 25);
        int stars = score >= 1100 ? 3 : score >= 800 ? 2 : 1;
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
                                    + "Baixe o APK e confirme a instalação no Android. "
                                    + "O progresso é mantido quando a assinatura corresponde à versão instalada.")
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
            v.setDuration(2000);
            v.addUpdateListener(x -> { progress = (float) x.getAnimatedValue(); invalidate(); });
            v.start();
        }
        @Override protected void onDraw(Canvas c) {
            float x = getWidth() / 2f, y = getHeight() / 2f;
            float board = dp(150), cell = board / 4f;
            Camera camera = new Camera();
            Matrix perspective = new Matrix();
            camera.save();
            camera.rotateX(58f - progress * 8f);
            camera.rotateZ(-18f + progress * 8f);
            camera.getMatrix(perspective);
            camera.restore();
            perspective.preTranslate(-x, -y - dp(48));
            perspective.postTranslate(x, y - dp(48));
            c.save(); c.concat(perspective);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(dp(1));
            p.setColor(0x5538c6d9);
            for (int i = 0; i <= 4; i++) {
                float q = -board / 2f + i * cell;
                c.drawLine(x - board / 2f, y - dp(48) - board / 2f + q + board / 2f,
                        x + board / 2f, y - dp(48) - board / 2f + q + board / 2f, p);
                c.drawLine(x - board / 2f + q + board / 2f, y - dp(48) - board / 2f,
                        x - board / 2f + q + board / 2f, y - dp(48) + board / 2f, p);
            }
            p.setStrokeWidth(dp(4)); p.setStrokeCap(Paint.Cap.ROUND);
            for (int i = 0; i < 5; i++) {
                p.setColor(COLORS[i]);
                float sx = x - board / 2f + cell * (i % 4);
                float sy = y - dp(48) - board / 2f + cell * (i % 3 + 1);
                float ex = sx + (i % 2 == 0 ? cell : -cell);
                c.drawLine(sx, sy, ex, sy, p);
                Path arrow = new Path(); arrow.moveTo(ex, sy);
                arrow.lineTo(ex - dp(9), sy - dp(6)); arrow.moveTo(ex, sy);
                arrow.lineTo(ex - dp(9), sy + dp(6)); c.drawPath(arrow, p);
            }
            c.restore();
            p.setTextAlign(Paint.Align.CENTER);
            p.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
            p.setTextSize(dp(30)); p.setColor(0xfff4f7fb);
            c.drawText("SINTH", x, y + dp(64), p);
            p.setTypeface(Typeface.DEFAULT); p.setTextSize(dp(12)); p.setColor(0xff93a4bb);
            c.drawText("T A P A W A Y", x, y + dp(88), p);
            p.setTextSize(dp(13)); p.setColor(0xff38c6d9);
            c.drawText("Olá, Carla! Bem-vinda.", x, y + dp(116), p);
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
        final ArrayList<float[]> particles = new ArrayList<>(); // x,y,vx,vy,life,color
        final ArrayList<float[]> rings = new ArrayList<>(); // x,y,r,life,color
        float zoom = 1f, panX = 0f, panY = 0f, lastX, lastY;
        boolean dragged = false, multiTouch = false;
        final ScaleGestureDetector scaleDetector;

        Board(Activity a) {
            super(a);
            scaleDetector = new ScaleGestureDetector(a, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
                @Override public boolean onScale(ScaleGestureDetector detector) {
                    float old = zoom;
                    float next = Math.max(1f, Math.min(3f, zoom * detector.getScaleFactor()));
                    float cx = getWidth() / 2f, cy = getHeight() / 2f;
                    float fx = detector.getFocusX(), fy = detector.getFocusY();
                    panX = fx - cx - (fx - cx - panX) * next / old;
                    panY = fy - cy - (fy - cy - panY) * next / old;
                    zoom = next;
                    invalidate();
                    return true;
                }
            });
        }

        /** Geração reversa: cada seta colocada tem a saída livre das já colocadas. */
        void setStage(int level) {
            size = Math.min(14, 5 + (level - 1) / 7);
            zoom = 1f; panX = 0f; panY = 0f;
            int count = Math.min(40, 4 + (int) Math.round((level - 1) * 0.36));
            arrows = generate(level, size, count);
            gone = 0; solvedAll = false; animating = false;
            history.clear();
            invalidate();
        }

        ArrayList<Arrow> generate(int level, int sz, int count) {
            ArrayList<Arrow> best = null; double bestScore = -1e9;
            for (int attempt = 0; attempt < 14; attempt++) {
                Random rand = new Random(987654321L + level * 7919L + attempt * 104729L);
                ArrayList<Arrow> placed = new ArrayList<>();
                HashSet<String> occ = new HashSet<>();
                int guard = 0;
                while (placed.size() < count && guard++ < 6000) {
                    Arrow cand = null; double candScore = -1;
                    for (int sample = 0; sample < 8; sample++) {
                        boolean horiz = rand.nextBoolean();
                        int dir = rand.nextBoolean() ? 1 : -1;
                        int maxLen = level > 70 ? 2 : Math.min(4, sz - 1);
                        int len = 1 + (int) (Math.pow(rand.nextDouble(), 0.7) * maxLen);
                        int x1 = rand.nextInt(sz), y1 = rand.nextInt(sz);
                        int x2 = horiz ? x1 + dir * len : x1;
                        int y2 = horiz ? y1 : y1 + dir * len;
                        if (x2 < 0 || y2 < 0 || x2 >= sz || y2 >= sz) continue;
                        Arrow a = new Arrow(x1, y1, x2, y2, COLORS[placed.size() % 8]);
                        boolean bad = false;
                        for (int[] cell : segCells(a)) if (occ.contains(cell[0] + "," + cell[1])) bad = true;
                        for (int[] cell : pathCells(a, sz)) if (occ.contains(cell[0] + "," + cell[1])) bad = true;
                        if (bad) continue;
                        double score = rand.nextDouble() * 0.6;
                        HashSet<String> cells = new HashSet<>();
                        for (int[] cell : segCells(a)) cells.add(cell[0] + "," + cell[1]);
                        for (Arrow b : placed)
                            for (int[] cell : pathCells(b, sz))
                                if (cells.contains(cell[0] + "," + cell[1])) { score++; break; }
                        if (score > candScore) { candScore = score; cand = a; }
                    }
                    if (cand == null) continue;
                    for (int[] cell : segCells(cand)) occ.add(cell[0] + "," + cell[1]);
                    placed.add(cand);
                }
                if (placed.size() < count) continue;
                ArrayList<Arrow> result = new ArrayList<>();
                for (int i = placed.size() - 1; i >= 0; i--) result.add(placed.get(i));
                int clear = 0; double avgBlock = 0;
                java.util.HashMap<Arrow, Integer> depthMemo = new java.util.HashMap<>();
                int maxDepth = 0;
                for (Arrow a : result) {
                    int nb = 0;
                    HashSet<String> path = new HashSet<>();
                    for (int[] cell : pathCells(a, sz)) path.add(cell[0] + "," + cell[1]);
                    for (Arrow b : result) {
                        if (b == a) continue;
                        for (int[] cell : segCells(b))
                            if (path.contains(cell[0] + "," + cell[1])) { nb++; break; }
                    }
                    if (nb == 0) clear++;
                    avgBlock += nb;
                    maxDepth = Math.max(maxDepth, depthOf(a, result, sz, depthMemo));
                }
                avgBlock /= Math.max(1, result.size());
                double score = maxDepth * 10 + avgBlock * 4 - (clear / (double) count) * 20;
                if (score > bestScore) { bestScore = score; best = result; }
                double maxClear = Math.max(0.16, 0.62 - (level - 1) * 0.0048);
                int minDepth = Math.min(9, 1 + (level - 1) / 11);
                if (clear >= 1 && clear <= Math.max(2, (int) Math.ceil(count * maxClear))
                        && maxDepth >= minDepth) return result;
            }
            if (best != null) return best;
            ArrayList<Arrow> fallback = new ArrayList<>();
            fallback.add(new Arrow(0, 2, 2, 2, COLORS[4]));
            return fallback;
        }

        int depthOf(Arrow a, ArrayList<Arrow> all, int sz,
                    java.util.HashMap<Arrow, Integer> memo) {
            Integer cached = memo.get(a);
            if (cached != null) return cached;
            memo.put(a, 0);
            HashSet<String> path = new HashSet<>();
            for (int[] cell : pathCells(a, sz)) path.add(cell[0] + "," + cell[1]);
            int d = 0;
            for (Arrow b : all) {
                if (b == a) continue;
                for (int[] cell : segCells(b))
                    if (path.contains(cell[0] + "," + cell[1])) {
                        d = Math.max(d, 1 + depthOf(b, all, sz, memo));
                        break;
                    }
            }
            memo.put(a, d);
            return d;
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
            c.save();
            c.translate(panX, panY);
            c.scale(zoom, zoom, getWidth() / 2f, getHeight() / 2f);
            p.setStyle(Paint.Style.FILL); p.setColor(0x4793a4bb);
            for (int x = 0; x < size; x++)
                for (int y = 0; y < size; y++)
                    c.drawCircle(x0 + x * u, y0 + y * u, dp(1.4f), p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            for (Arrow a : arrows) {
                if (a.out && a.alpha <= 0) continue;
                float dx = Integer.signum(a.x2 - a.x1), dy = Integer.signum(a.y2 - a.y1);
                float shakeOff = a.shake > 0 ? (float) Math.sin(System.currentTimeMillis() / 28.0) * dp(3) * a.shake : 0;
                float ox = dx * u * a.travel + (dy != 0 ? shakeOff : 0);
                float oy = dy * u * a.travel + (dx != 0 ? shakeOff : 0);
                p.setAlpha((int) (255 * Math.max(0, a.alpha)));
                p.setColor(a.flash > 0 ? 0xffffffff : a.color);
                float aw = Math.max(dp(5), Math.min(dp(9), u * 0.34f));
                p.setStrokeWidth(aw);
                p.setShadowLayer(dp(6), 0, 0, a.flash > 0 ? 0xffffffff : a.color);
                float X1 = x0 + a.x1 * u + ox, Y1 = y0 + a.y1 * u + oy;
                float X2 = x0 + a.x2 * u + ox, Y2 = y0 + a.y2 * u + oy;
                Path path = new Path();
                path.moveTo(X1, Y1); path.lineTo(X2, Y2);
                float h = aw * 1.55f, w = aw * 0.92f;
                path.moveTo(X2, Y2); path.lineTo(X2 - dx * h - dy * w, Y2 - dy * h + dx * w);
                path.moveTo(X2, Y2); path.lineTo(X2 - dx * h + dy * w, Y2 - dy * h - dx * w);
                c.drawPath(path, p);
                p.setShadowLayer(0, 0, 0, 0);
                p.setColor(0x8cffffff);
                p.setStrokeWidth(Math.max(dp(1.4f), aw * 0.22f));
                c.drawLine(X1, Y1, X2 - dx * h * 0.55f, Y2 - dy * h * 0.55f, p);
            }
            p.setAlpha(255);
            p.setStyle(Paint.Style.STROKE);
            for (float[] r : rings) {
                p.setColor((int) r[4]);
                p.setAlpha((int) (200 * Math.max(0, r[3])));
                p.setStrokeWidth(dp(1.6f));
                c.drawCircle(r[0], r[1], r[2], p);
            }
            p.setStyle(Paint.Style.FILL);
            for (float[] pt : particles) {
                p.setColor((int) pt[5]);
                p.setAlpha((int) (255 * Math.max(0, Math.min(1, pt[4]))));
                c.drawCircle(pt[0], pt[1], dp(2.2f), p);
            }
            p.setAlpha(255);
            c.restore();
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            scaleDetector.onTouchEvent(e);
            int action = e.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                lastX = e.getX(); lastY = e.getY(); dragged = false; multiTouch = false;
                return true;
            }
            if (action == MotionEvent.ACTION_POINTER_DOWN) {
                multiTouch = true; dragged = true; return true;
            }
            if (action == MotionEvent.ACTION_MOVE) {
                if (e.getPointerCount() == 1 && !scaleDetector.isInProgress() && zoom > 1.01f) {
                    float dx = e.getX() - lastX, dy = e.getY() - lastY;
                    if (Math.abs(dx) + Math.abs(dy) > dp(2)) {
                        dragged = true; panX += dx; panY += dy; invalidate();
                    }
                }
                lastX = e.getX(); lastY = e.getY();
                return true;
            }
            if (action == MotionEvent.ACTION_POINTER_UP) { multiTouch = true; return true; }
            if (action == MotionEvent.ACTION_UP) {
                if (!dragged && !multiTouch && !scaleDetector.isInProgress()) {
                    float cx = getWidth() / 2f, cy = getHeight() / 2f;
                    float tx = (e.getX() - panX - cx) / zoom + cx;
                    float ty = (e.getY() - panY - cy) / zoom + cy;
                    float u = unit();
                    float px = (tx - originX()) / u, py = (ty - originY()) / u;
                    Arrow hit = null; float best = 0.55f;
                    for (Arrow a : arrows) {
                        if (a.out) continue;
                        float d = dist(px, py, a);
                        if (d < best) { best = d; hit = a; }
                    }
                    if (hit != null) tap(hit);
                }
                return true;
            }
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
                combo = 0; hearts--;
                tone(300); buzz();
                if (hearts <= 0) {
                    msgLabel.setText("Sem corações — a fase recomeça.");
                    handler.postDelayed(() -> load(stage), 900);
                } else {
                    msgLabel.setText("Bloqueada — quem segura essa seta está piscando. −1 coração.");
                }
                animateValue(420, k -> {
                    a.shake = 1 - k; blocker.flash = 1 - k; invalidate();
                });
                hud();
                return;
            }
            animating = true;
            history.add(a);
            combo++; bestCombo = Math.max(bestCombo, combo);
            tone(700 + Math.min(9, combo) * 60);
            animateValue(520, k -> {
                float e = k * k * (0.4f + 0.6f * k);
                a.travel = e * (size + 2.5f);
                a.alpha = 1 - Math.max(0, k - 0.55f) / 0.45f;
                if (k < 0.9f) spawnTrail(a);
                stepFx();
                invalidate();
                if (k >= 1) {
                    a.out = true; a.alpha = 0; animating = false; gone++;
                    burst(a);
                    hud();
                    if (gone == arrows.size()) { solvedAll = true; solved(); }
                    else msgLabel.setText(combo >= 4
                            ? "Combo \u00d7" + combo + "! Continue na sequência."
                            : "Boa. Continue liberando.");
                }
            });
            hud();
        }

        void spawnTrail(Arrow a) {
            float u = unit();
            float dx = Integer.signum(a.x2 - a.x1), dy = Integer.signum(a.y2 - a.y1);
            float x = originX() + a.x2 * u + dx * u * a.travel;
            float y = originY() + a.y2 * u + dy * u * a.travel;
            particles.add(new float[]{x, y, -dx * dp(1) + (float) (Math.random() - .5) * dp(1),
                    -dy * dp(1) + (float) (Math.random() - .5) * dp(1), 0.9f, a.color});
            if (particles.size() > 260) particles.remove(0);
        }

        void burst(Arrow a) {
            float u = unit();
            float x = originX() + a.x2 * u, y = originY() + a.y2 * u;
            rings.add(new float[]{x, y, dp(4), 1f, a.color});
            for (int i = 0; i < 16; i++)
                particles.add(new float[]{x, y,
                        (float) (Math.random() - .5) * dp(5),
                        (float) (Math.random() - .5) * dp(5), 1f, a.color});
            animateValue(650, k -> { stepFx(); invalidate(); });
        }

        void stepFx() {
            for (int i = particles.size() - 1; i >= 0; i--) {
                float[] pt = particles.get(i);
                pt[0] += pt[2]; pt[1] += pt[3]; pt[3] += dp(0.06f); pt[4] -= 0.03f;
                if (pt[4] <= 0) particles.remove(i);
            }
            for (int i = rings.size() - 1; i >= 0; i--) {
                float[] r = rings.get(i);
                r[2] += dp(3); r[3] -= 0.05f;
                if (r[3] <= 0) rings.remove(i);
            }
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
            undos++; combo = 0;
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
