package com.sinth.tapaway;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Camera;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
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
import java.util.Locale;
import java.util.Random;

/**
 * Sinth TapAway — puzzle de setas em curva.
 * Cada peça é um caminho de células vizinhas (corpo em L/curva); a cabeça é a
 * última célula e a direção de saída é o último passo. Toque numa peça com o
 * raio da cabeça livre até a borda e ela sai deslizando como cobra pelo
 * próprio caminho. Se estiver bloqueada, ela avança, bate no bloqueador e
 * volta (bounce), custando um coração no impacto.
 * Fases geradas de trás para frente (construção reversa): toda fase tem
 * solução garantida. Progresso, recorde e som persistem. O módulo de
 * atualização consulta as releases tapaway-* no GitHub e só oferece versão
 * numericamente maior que a instalada. Ao concluir a fase N, o jogador
 * conquista o título acadêmico N, de Iniciante a Dr. PhD em Setas
 * (100 conquistas, sem repetir), revelado com raios e guardado na
 * galeria (botão CONQUISTAS), tudo persistido
 * em SharedPreferences. Abertura 3D de boas-vindas e pinch zoom (1x..3x)
 * com pan de um dedo no tabuleiro, portados do repositório.
 */
public class MainActivity extends Activity {
    static final int MAX_LEVEL = 100;
    static final int[] COLORS = {0xffef4444, 0xfff59e0b, 0xffeab308, 0xff22c55e,
            0xff06b6d4, 0xff3b82f6, 0xff8b5cf6, 0xffec4899};
    static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    /** 100 conquistas: fase N concede o título N (nome, subtítulo, símbolo).
     *  Espelho de conquistas.json. */
    static final String[][] TITLES = {
            {"Iniciante I", "Primeiros passos na grade", "arrow"}, // 1
            {"Iniciante II", "Primeiros passos na grade", "arrow"}, // 2
            {"Iniciante III", "Primeiros passos na grade", "arrow"}, // 3
            {"Iniciante IV", "Primeiros passos na grade", "arrow"}, // 4
            {"Iniciante V", "Primeiros passos na grade", "arrow"}, // 5
            {"Aprendiz I", "Aprendendo os caminhos", "book"}, // 6
            {"Aprendiz II", "Aprendendo os caminhos", "book"}, // 7
            {"Aprendiz III", "Aprendendo os caminhos", "book"}, // 8
            {"Aprendiz IV", "Aprendendo os caminhos", "book"}, // 9
            {"Aprendiz V", "Aprendendo os caminhos", "book"}, // 10
            {"Estudante I", "Estudos de trajetória", "book"}, // 11
            {"Estudante II", "Estudos de trajetória", "book"}, // 12
            {"Estudante III", "Estudos de trajetória", "book"}, // 13
            {"Estudante IV", "Estudos de trajetória", "book"}, // 14
            {"Estudante V", "Estudos de trajetória", "book"}, // 15
            {"Calouro I", "Entrada na universidade das setas", "cap"}, // 16
            {"Calouro II", "Entrada na universidade das setas", "cap"}, // 17
            {"Calouro III", "Entrada na universidade das setas", "cap"}, // 18
            {"Calouro IV", "Entrada na universidade das setas", "cap"}, // 19
            {"Calouro V", "Entrada na universidade das setas", "cap"}, // 20
            {"Graduando I", "Curvas em formação", "cap"}, // 21
            {"Graduando II", "Curvas em formação", "cap"}, // 22
            {"Graduando III", "Curvas em formação", "cap"}, // 23
            {"Graduando IV", "Curvas em formação", "cap"}, // 24
            {"Graduando V", "Curvas em formação", "cap"}, // 25
            {"Bacharel I", "Diploma de setas", "diploma"}, // 26
            {"Bacharel II", "Diploma de setas", "diploma"}, // 27
            {"Bacharel III", "Diploma de setas", "diploma"}, // 28
            {"Bacharel IV", "Diploma de setas", "diploma"}, // 29
            {"Bacharel V", "Diploma de setas", "diploma"}, // 30
            {"Licenciado I", "Licença para deslizar", "diploma"}, // 31
            {"Licenciado II", "Licença para deslizar", "diploma"}, // 32
            {"Licenciado III", "Licença para deslizar", "diploma"}, // 33
            {"Licenciado IV", "Licença para deslizar", "diploma"}, // 34
            {"Licenciado V", "Licença para deslizar", "diploma"}, // 35
            {"Especialista I", "Especialidade em bloqueios", "medal"}, // 36
            {"Especialista II", "Especialidade em bloqueios", "medal"}, // 37
            {"Especialista III", "Especialidade em bloqueios", "medal"}, // 38
            {"Especialista IV", "Especialidade em bloqueios", "medal"}, // 39
            {"Especialista V", "Especialidade em bloqueios", "medal"}, // 40
            {"Pós-graduando I", "Pesquisa de saídas", "star"}, // 41
            {"Pós-graduando II", "Pesquisa de saídas", "star"}, // 42
            {"Pós-graduando III", "Pesquisa de saídas", "star"}, // 43
            {"Pós-graduando IV", "Pesquisa de saídas", "star"}, // 44
            {"Pós-graduando V", "Pesquisa de saídas", "star"}, // 45
            {"Mestrando I", "Dissertação de curvas", "book"}, // 46
            {"Mestrando II", "Dissertação de curvas", "book"}, // 47
            {"Mestrando III", "Dissertação de curvas", "book"}, // 48
            {"Mestrando IV", "Dissertação de curvas", "book"}, // 49
            {"Mestrando V", "Dissertação de curvas", "book"}, // 50
            {"Mestre I", "Mestria da grade", "laurel"}, // 51
            {"Mestre II", "Mestria da grade", "laurel"}, // 52
            {"Mestre III", "Mestria da grade", "laurel"}, // 53
            {"Mestre IV", "Mestria da grade", "laurel"}, // 54
            {"Mestre V", "Mestria da grade", "laurel"}, // 55
            {"Doutorando I", "Tese em andamento", "flame"}, // 56
            {"Doutorando II", "Tese em andamento", "flame"}, // 57
            {"Doutorando III", "Tese em andamento", "flame"}, // 58
            {"Doutorando IV", "Tese em andamento", "flame"}, // 59
            {"Doutorando V", "Tese em andamento", "flame"}, // 60
            {"Doutor I", "Doutorado em setas", "cap"}, // 61
            {"Doutor II", "Doutorado em setas", "cap"}, // 62
            {"Doutor III", "Doutorado em setas", "cap"}, // 63
            {"Doutor IV", "Doutorado em setas", "cap"}, // 64
            {"Doutor V", "Doutorado em setas", "cap"}, // 65
            {"Pós-doutor I", "Além do doutorado", "sun"}, // 66
            {"Pós-doutor II", "Além do doutorado", "sun"}, // 67
            {"Pós-doutor III", "Além do doutorado", "sun"}, // 68
            {"Pós-doutor IV", "Além do doutorado", "sun"}, // 69
            {"Pós-doutor V", "Além do doutorado", "sun"}, // 70
            {"Professor I", "Ensina o caminho", "rays"}, // 71
            {"Professor II", "Ensina o caminho", "rays"}, // 72
            {"Professor III", "Ensina o caminho", "rays"}, // 73
            {"Professor IV", "Ensina o caminho", "rays"}, // 74
            {"Professor V", "Ensina o caminho", "rays"}, // 75
            {"Catedrático I", "Cátedra das setas", "tower"}, // 76
            {"Catedrático II", "Cátedra das setas", "tower"}, // 77
            {"Catedrático III", "Cátedra das setas", "tower"}, // 78
            {"Catedrático IV", "Cátedra das setas", "tower"}, // 79
            {"Catedrático V", "Cátedra das setas", "tower"}, // 80
            {"Decano I", "Veterano da faculdade", "key"}, // 81
            {"Decano II", "Veterano da faculdade", "key"}, // 82
            {"Decano III", "Veterano da faculdade", "key"}, // 83
            {"Decano IV", "Veterano da faculdade", "key"}, // 84
            {"Decano V", "Veterano da faculdade", "key"}, // 85
            {"Reitor I", "Comanda a universidade", "crown"}, // 86
            {"Reitor II", "Comanda a universidade", "crown"}, // 87
            {"Reitor III", "Comanda a universidade", "crown"}, // 88
            {"Reitor IV", "Comanda a universidade", "crown"}, // 89
            {"Reitor V", "Comanda a universidade", "crown"}, // 90
            {"Emérito I", "Honra máxima da casa", "laurel"}, // 91
            {"Emérito II", "Honra máxima da casa", "laurel"}, // 92
            {"Emérito III", "Honra máxima da casa", "laurel"}, // 93
            {"Emérito IV", "Honra máxima da casa", "laurel"}, // 94
            {"Emérito V", "Honra máxima da casa", "laurel"}, // 95
            {"Candidato a PhD I", "Reta final do doutorado", "crown"}, // 96
            {"Candidato a PhD II", "Reta final do doutorado", "crown"}, // 97
            {"Candidato a PhD III", "Reta final do doutorado", "crown"}, // 98
            {"Candidato a PhD IV", "Reta final do doutorado", "crown"}, // 99
            {"Dr. PhD em Setas", "Grau máximo · lenda da grade", "crown"}, // 100
    };

    final Handler handler = new Handler();
    SharedPreferences prefs;
    FrameLayout root;
    Board board;
    TextView levelLabel, movesLabel, progressLabel, timeLabel, msgLabel, nextBtn, soundBtn;
    int stage = 1, moveCount = 0, hints = 0, undos = 0, hearts = 3, combo = 0, bestCombo = 0;
    TextView heartsLabel, comboLabel;
    long startAt;
    boolean soundOn = true;
    int loadToken = 0;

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

    boolean reducedMotion() {
        try {
            return Settings.Global.getFloat(getContentResolver(),
                    Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f;
        } catch (Exception e) { return false; }
    }

    void intro() {
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff070b12);
        setContentView(root);
        root.addView(new Intro(this));
        handler.postDelayed(this::game, reducedMotion() ? 900 : 2200);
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
        t.setPadding(dp(10), 0, dp(10), 0);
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
        TextView album = chip("🎓 CONQUISTAS"); row1.addView(album, chipParams());
        album.setOnClickListener(v -> showAlbum());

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
            if (soundOn) synth(880, 880, 110, 0, 0.35);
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
        loadToken++;
        prefs.edit().putInt("level", stage).apply();
        if (nextBtn != null) nextBtn.setAlpha(0.35f);
        if (msgLabel != null) msgLabel.setText("Toque em uma seta com o caminho livre até a borda.");
        if (board != null) { board.setStage(stage); hud(); }
    }

    void hud() {
        levelLabel.setText(String.format(Locale.US, "FASE %02d", stage));
        progressLabel.setText(board.gone + "/" + board.pieces.size());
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
        final int wonStage = stage;
        final boolean newCard = grantCard(wonStage);
        nextBtn.setAlpha(stage < MAX_LEVEL ? 1f : 0.35f);
        StringBuilder starText = new StringBuilder();
        for (int i = 0; i < 3; i++) starText.append(i < stars ? "★" : "☆");
        msgLabel.setText("Fase concluída! " + starText + " " + score + " pontos"
                + (newCard ? " · nova conquista: " + TITLES[wonStage - 1][0] + "!"
                           : " · título: " + TITLES[wonStage - 1][0])
                + (score > prev ? " · novo recorde!" : ""));
        final int token = loadToken;
        handler.postDelayed(() -> {
            if (token != loadToken || board == null || !board.solvedAll) return;
            showReveal(wonStage, newCard, score, starText, sec, prev);
        }, reducedMotion() ? 200 : 1150);
    }

    // ---------- som sintetizado: punch = ruído + tom com queda ----------
    void synth(double f0, double f1, int ms, double noise, double vol) {
        if (!soundOn) return;
        try {
            int sr = 44100, n = sr * ms / 1000;
            short[] buf = new short[n];
            double phase = 0;
            Random r = new Random();
            for (int i = 0; i < n; i++) {
                double t = i / (double) n;
                double f = f0 + (f1 - f0) * t;
                phase += 2 * Math.PI * f / sr;
                double env = Math.exp(-3.0 * t);
                double s = Math.sin(phase) * (1 - noise)
                        + (r.nextDouble() * 2 - 1) * noise * Math.exp(-5.0 * t);
                double v = Math.max(-1, Math.min(1, s * env * vol));
                buf[i] = (short) (v * 32767);
            }
            @SuppressWarnings("deprecation")
            AudioTrack track = new AudioTrack(AudioManager.STREAM_MUSIC, sr,
                    AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT,
                    buf.length * 2, AudioTrack.MODE_STATIC);
            track.write(buf, 0, buf.length);
            track.play();
            handler.postDelayed(() -> {
                try { track.stop(); track.release(); } catch (Exception ignored) { }
            }, ms + 150);
        } catch (Exception ignored) { }
    }

    void soundExit(int comboNow) {
        double base = 480 + Math.min(10, comboNow) * 55;
        synth(base, base * 1.9, 150, 0.28, 0.75);
    }

    void soundBump() { synth(165, 52, 190, 0.55, 1.0); }
    void soundHint() { synth(1180, 1180, 130, 0.0, 0.4); }

    void soundWin() {
        int[] notes = {660, 880, 1180, 1560};
        for (int i = 0; i < notes.length; i++) {
            final int f = notes[i];
            handler.postDelayed(() -> synth(f, f, 230, 0.08, 0.55), i * 130L);
        }
    }

    void buzz(long ms) {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= 26)
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            else v.vibrate(ms);
        } catch (Exception ignored) { }
    }

    void buzzPattern(long[] pattern) {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= 26)
                v.vibrate(VibrationEffect.createWaveform(pattern, -1));
            else v.vibrate(pattern, -1);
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

    /**
     * Abertura 3D de boas-vindas (portada do repositório): tabuleiro inclinado
     * em perspectiva (Camera rotateX/rotateZ) que assenta durante a animação.
     * Adaptada à mecânica nova: em vez das setas retas, peças em curva (corpo
     * em L com ponta de seta, como no Board) sobre o painel/grade do jogo.
     */
    class Intro extends View {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float progress;
        android.animation.ValueAnimator animator;
        // mini-tabuleiro 5x5: cauda -> cabeça de cada peça (células), cor
        static final int[][][] INTRO_PIECES = {
                {{0, 4}, {1, 4}, {1, 3}, {2, 3}}, // vermelha, sai p/ leste
                {{0, 1}, {0, 2}, {1, 2}, {1, 1}}, // âmbar, sai p/ norte
                {{4, 4}, {4, 3}, {3, 3}, {3, 2}}, // verde, sai p/ norte
                {{2, 0}, {3, 0}, {3, 1}, {4, 1}}, // azul, sai p/ leste
                {{3, 4}, {2, 4}},                 // violeta, sai p/ oeste
        };
        static final int[] INTRO_COLORS = {0, 1, 3, 5, 6};
        Intro(Activity a) {
            super(a);
            if (reducedMotion()) { progress = 1f; return; }
            animator = android.animation.ValueAnimator.ofFloat(0f, 1f);
            animator.setDuration(2000);
            animator.addUpdateListener(x -> {
                progress = (float) x.getAnimatedValue();
                invalidate();
            });
            animator.start();
        }
        @Override protected void onDetachedFromWindow() {
            if (animator != null) animator.cancel();
            super.onDetachedFromWindow();
        }
        @Override protected void onDraw(Canvas c) {
            float x = getWidth() / 2f, y = getHeight() / 2f;
            float cy = y - dp(48);
            float board = Math.min(dp(150), getWidth() * 0.62f);
            float cell = board / 4f;
            float x0 = x - board / 2f, y0 = cy - board / 2f;
            Camera camera = new Camera();
            Matrix perspective = new Matrix();
            camera.save();
            camera.rotateX(58f - progress * 8f);
            camera.rotateZ(-18f + progress * 8f);
            camera.getMatrix(perspective);
            camera.restore();
            perspective.preTranslate(-x, -cy);
            perspective.postTranslate(x, cy);
            c.save(); c.concat(perspective);
            // painel + grade nos moldes do Board
            float pad = cell * 0.72f;
            RectF panel = new RectF(x0 - pad, y0 - pad,
                    x0 + board + pad, y0 + board + pad);
            p.setStyle(Paint.Style.FILL); p.setColor(0xff0a1424); p.setAlpha(255);
            c.drawRoundRect(panel, dp(18), dp(18), p);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(dp(1));
            p.setColor(0xff22344f);
            c.drawRoundRect(panel, dp(18), dp(18), p);
            p.setColor(0x5538c6d9);
            for (int i = 0; i <= 4; i++) {
                c.drawLine(x0 + i * cell, y0, x0 + i * cell, y0 + board, p);
                c.drawLine(x0, y0 + i * cell, x0 + board, y0 + i * cell, p);
            }
            p.setStyle(Paint.Style.FILL);
            p.setColor(0xffa9c2dc); p.setAlpha(140);
            for (int gx = 0; gx <= 4; gx++)
                for (int gy = 0; gy <= 4; gy++)
                    c.drawCircle(x0 + gx * cell, y0 + gy * cell,
                            Math.max(dp(1.9f), cell * 0.062f), p);
            p.setAlpha(255);
            // peças em curva: brilho, corpo, núcleo claro e ponta de seta
            float w = cell * 0.30f;
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            for (int i = 0; i < INTRO_PIECES.length; i++) {
                int[][] cells = INTRO_PIECES[i];
                int color = COLORS[INTRO_COLORS[i]];
                Path body = new Path();
                for (int j = 0; j < cells.length; j++) {
                    float px = x0 + cells[j][0] * cell;
                    float py = y0 + cells[j][1] * cell;
                    if (j == 0) body.moveTo(px, py); else body.lineTo(px, py);
                }
                p.setStyle(Paint.Style.STROKE);
                p.setColor(color); p.setAlpha(52); p.setStrokeWidth(w * 2.0f);
                c.drawPath(body, p);
                p.setAlpha(255); p.setStrokeWidth(w);
                c.drawPath(body, p);
                p.setColor(0xffffffff); p.setAlpha(135);
                p.setStrokeWidth(Math.max(dp(1.2f), w * 0.32f));
                c.drawPath(body, p);
                int[] head = cells[cells.length - 1];
                int[] prev = cells[cells.length - 2];
                float dx = head[0] - prev[0], dy = head[1] - prev[1];
                float hx = x0 + head[0] * cell, hy = y0 + head[1] * cell;
                float tipX = hx + dx * cell * 0.21f, tipY = hy + dy * cell * 0.21f;
                float baseX = hx - dx * cell * 0.11f, baseY = hy - dy * cell * 0.11f;
                float half = cell * 0.215f;
                Path arrow = new Path();
                arrow.moveTo(tipX, tipY);
                arrow.lineTo(baseX - dy * half, baseY + dx * half);
                arrow.lineTo(baseX + dy * half, baseY - dx * half);
                arrow.close();
                p.setStyle(Paint.Style.FILL);
                p.setColor(color); p.setAlpha(255);
                c.drawPath(arrow, p);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(w * 0.42f);
                c.drawPath(arrow, p);
            }
            c.restore();
            p.setAlpha(255);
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

    // ================= modelo =================

    /** Peça: caminho de células vizinhas; cabeça = última célula. */
    static class Piece {
        final ArrayList<int[]> cells = new ArrayList<>(); // cauda -> cabeça
        final ArrayList<int[]> rayCells = new ArrayList<>(); // cabeça -> borda
        int dirX, dirY, color, curves, rayLen;
        ArrayList<float[]> traj; // cache da trajetória cobra
        boolean out;
        float travel, alpha = 1, shake, flash, guide;
        int headX() { return cells.get(cells.size() - 1)[0]; }
        int headY() { return cells.get(cells.size() - 1)[1]; }
    }

    static class Particle {
        float x, y, vx, vy, life, decay, size, grav, drag, angle, va;
        int color, shape; // 0 círculo, 1 faísca, 2 confete
    }

    static class Ring {
        float x, y, r, vr, life, decay, width;
        int color;
    }

    static class FloatText {
        float x, y, vy, life, decay, textSize;
        int color;
        String text;
    }

    /** RNG LCG idêntico ao da web: mesmos seeds, mesmas fases. */
    static class Rng {
        long s;
        Rng(long seed) { s = seed & 0xffffffffL; }
        double next() {
            s = (s * 1664525L + 1013904223L) & 0xffffffffL;
            return s / 4294967296.0;
        }
        int nextInt(int n) { return (int) (next() * n); }
    }

    static class GenResult {
        int size;
        ArrayList<Piece> pieces;
        int clear, maxDepth;
        double coverage;
    }

    // ================= gerador (construção reversa) =================

    static GenResult generateLevel(int level) {
        int size = Math.min(13, 7 + (level - 1) / 9);
        double cover = Math.min(0.74, 0.50 + (level - 1) * 0.0026);
        int maxLen = Math.min(7, 3 + level / 18);
        int minDepth = Math.min(10, 1 + (level - 1) / 10);
        double maxClear = Math.max(0.14, 0.55 - (level - 1) * 0.004);

        GenResult best = null;
        double bestScore = -1e18;
        for (int attempt = 0; attempt < 20; attempt++) {
            Rng rand = new Rng(987654321L + level * 7919L + attempt * 104729L);
            ArrayList<Piece> placed = new ArrayList<>();
            boolean[] occ = new boolean[size * size];
            int occCount = 0, guard = 0, failStreak = 0;
            double target = cover * size * size;
            while (occCount < target && guard++ < 2000 && failStreak <= 200) {
                boolean[] rowUsed = new boolean[size], colUsed = new boolean[size];
                for (int y = 0; y < size; y++)
                    for (int x = 0; x < size; x++)
                        if (occ[y * size + x]) { rowUsed[y] = true; colUsed[x] = true; }
                Piece cand = null;
                double candScore = -1e18;
                for (int s = 0; s < 14; s++) {
                    Piece c = candidate(rand, size, occ, maxLen);
                    if (c == null) continue;
                    double score = rand.next() * 0.8;
                    boolean[] mark = new boolean[size * size];
                    for (int[] cell : c.cells) mark[cell[1] * size + cell[0]] = true;
                    for (Piece b : placed) {
                        for (int[] rc : b.rayCells)
                            if (mark[rc[1] * size + rc[0]]) { score += 1.2; break; }
                    }
                    score += 0.5 * c.curves + 0.35 * Math.min(c.rayLen, 6);
                    for (int[] cell : c.cells) {
                        if (!rowUsed[cell[1]]) score += 0.45;
                        if (!colUsed[cell[0]]) score += 0.45;
                    }
                    if (score > candScore) { candScore = score; cand = c; }
                }
                if (cand == null) { failStreak++; continue; }
                failStreak = 0;
                for (int[] cell : cand.cells) {
                    occ[cell[1] * size + cell[0]] = true;
                    occCount++;
                }
                placed.add(cand);
            }
            if (placed.size() < 2) continue;

            // Ordem de saída = reverso da colocação (garante solução).
            ArrayList<Piece> pieces = new ArrayList<>();
            for (int i = placed.size() - 1; i >= 0; i--) pieces.add(placed.get(i));
            for (int i = 0; i < pieces.size(); i++) pieces.get(i).color = COLORS[i % 8];

            // Métricas: bloqueadores = peças com célula no raio da cabeça.
            int[] owner = new int[size * size];
            java.util.Arrays.fill(owner, -1);
            for (int i = 0; i < pieces.size(); i++)
                for (int[] cell : pieces.get(i).cells) owner[cell[1] * size + cell[0]] = i;
            ArrayList<ArrayList<Integer>> blockers = new ArrayList<>();
            int clear = 0;
            double avgBlock = 0;
            for (int i = 0; i < pieces.size(); i++) {
                ArrayList<Integer> bl = new ArrayList<>();
                for (int[] rc : pieces.get(i).rayCells) {
                    int o = owner[rc[1] * size + rc[0]];
                    if (o >= 0 && o != i && !bl.contains(o)) bl.add(o);
                }
                blockers.add(bl);
                if (bl.isEmpty()) clear++;
                avgBlock += bl.size();
            }
            avgBlock /= pieces.size();
            int[] memo = new int[pieces.size()];
            java.util.Arrays.fill(memo, -1);
            int maxDepth = 0;
            for (int i = 0; i < pieces.size(); i++)
                maxDepth = Math.max(maxDepth, depthOf(i, blockers, memo, new boolean[pieces.size()]));
            double coverage = occCount / (double) (size * size);
            double score = maxDepth * 10 + avgBlock * 4
                    - (clear / (double) pieces.size()) * 40 + coverage * 6;

            GenResult result = new GenResult();
            result.size = size; result.pieces = pieces;
            result.clear = clear; result.maxDepth = maxDepth; result.coverage = coverage;
            if (score > bestScore) { bestScore = score; best = result; }
            if (clear >= 1 && clear <= Math.max(2, (int) Math.ceil(pieces.size() * maxClear))
                    && maxDepth >= minDepth) return result;
        }
        if (best != null) return best;
        GenResult fallback = new GenResult();
        fallback.size = size;
        fallback.pieces = new ArrayList<>();
        Piece p = new Piece();
        p.cells.add(new int[]{1, size / 2});
        p.cells.add(new int[]{2, size / 2});
        p.cells.add(new int[]{3, size / 2});
        p.dirX = 1; p.dirY = 0; p.color = COLORS[4];
        for (int x = 4; x < size; x++) p.rayCells.add(new int[]{x, size / 2});
        p.rayLen = p.rayCells.size();
        fallback.pieces.add(p);
        return fallback;
    }

    static int depthOf(int i, ArrayList<ArrayList<Integer>> blockers, int[] memo, boolean[] visiting) {
        if (memo[i] >= 0) return memo[i];
        if (visiting[i]) return 0;
        visiting[i] = true;
        int d = 0;
        for (int b : blockers.get(i)) d = Math.max(d, 1 + depthOf(b, blockers, memo, visiting));
        visiting[i] = false;
        memo[i] = d;
        return d;
    }

    /** Caminhada autoevitante com viés reto de 45%; válido se corpo e raio livres. */
    static Piece candidate(Rng rand, int size, boolean[] occ, int maxLen) {
        int x = rand.nextInt(size), y = rand.nextInt(size);
        int len = 2 + (int) (Math.pow(rand.next(), 0.8) * (maxLen - 1));
        int dir = rand.nextInt(4);
        Piece p = new Piece();
        boolean[] seen = new boolean[size * size];
        p.cells.add(new int[]{x, y});
        seen[y * size + x] = true;
        int prevDir = -1, curves = 0;
        while (p.cells.size() < len) {
            int[] last = p.cells.get(p.cells.size() - 1);
            int[] opts = new int[4];
            int optCount = 0;
            boolean straightAvail = false;
            for (int d = 0; d < 4; d++) {
                int nx = last[0] + DIRS[d][0], ny = last[1] + DIRS[d][1];
                if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
                if (seen[ny * size + nx] || occ[ny * size + nx]) continue;
                opts[optCount++] = d;
                if (d == dir) straightAvail = true;
            }
            if (optCount == 0) break;
            int nd;
            if (prevDir >= 0 && rand.next() < 0.45 && straightAvail) nd = dir;
            else nd = opts[rand.nextInt(optCount)];
            if (prevDir >= 0 && nd != prevDir) curves++;
            prevDir = nd;
            dir = nd;
            int nx = last[0] + DIRS[dir][0], ny = last[1] + DIRS[dir][1];
            p.cells.add(new int[]{nx, ny});
            seen[ny * size + nx] = true;
        }
        if (p.cells.size() < 2) return null;
        for (int[] cell : p.cells) if (occ[cell[1] * size + cell[0]]) return null;
        p.dirX = DIRS[dir][0];
        p.dirY = DIRS[dir][1];
        p.curves = curves;
        int rx = p.headX() + p.dirX, ry = p.headY() + p.dirY;
        while (rx >= 0 && ry >= 0 && rx < size && ry < size) {
            if (occ[ry * size + rx]) return null;
            p.rayCells.add(new int[]{rx, ry});
            rx += p.dirX; ry += p.dirY;
        }
        p.rayLen = p.rayCells.size();
        return p;
    }

    // ================= conquistas acadêmicas / galeria =================

    View overlay;
    android.animation.ValueAnimator overlayAnim;

    boolean hasCard(int phase) { return prefs.getBoolean("card." + phase, false); }

    int cardCount() {
        int n = 0;
        for (int i = 1; i <= MAX_LEVEL; i++) if (hasCard(i)) n++;
        return n;
    }

    /** Concede o título da fase; true se for inédita (rejogar não duplica). */
    boolean grantCard(int phase) {
        if (hasCard(phase)) return false;
        prefs.edit().putBoolean("card." + phase, true).apply();
        return true;
    }

    static int tierOf(int phase) { // 0 bronze, 1 prata, 2 ouro, 3 ametista, 4 lendária
        if (phase >= 100) return 4;
        if (phase > 75) return 3;
        if (phase > 50) return 2;
        if (phase > 25) return 1;
        return 0;
    }

    static final String[] TIER_NAMES = {"BRONZE", "PRATA", "OURO", "AMETISTA", "LENDÁRIA"};
    static final int[] TIER_COLORS = {0xffc07a3e, 0xffc7d2e0, 0xfff2c94c, 0xffb388ff, 0xffffe9a8};
    /** Cor do capelo por capítulo (10 fases cada), tons profundos. */
    static final int[] CHAPTER_COLORS = {0xff7c2d3e, 0xff1d4e5f, 0xff274472, 0xff3d2c6e,
            0xff14532d, 0xff713f12, 0xff581c4d, 0xff134e4a, 0xff4a2c14, 0xff312e81};
    static final String[] ROMAN = {"I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"};

    void closeOverlay() {
        if (overlayAnim != null) { overlayAnim.cancel(); overlayAnim = null; }
        if (overlay != null && root != null) root.removeView(overlay);
        overlay = null;
    }

    @Override public void onBackPressed() {
        if (overlay != null) closeOverlay();
        else super.onBackPressed();
    }

    FrameLayout overlayBase() {
        closeOverlay();
        FrameLayout o = new FrameLayout(this);
        o.setBackgroundColor(0xe6050810);
        o.setClickable(true);
        root.addView(o, new FrameLayout.LayoutParams(-1, -1));
        overlay = o;
        return o;
    }

    TextView overlayBtn(String s, boolean primary) {
        TextView t = label(s, 13, primary ? 0xff1a1206 : 0xfff4f7fb);
        t.setTypeface(null, Typeface.BOLD);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(12), 0, dp(12), 0);
        android.graphics.drawable.GradientDrawable d =
                new android.graphics.drawable.GradientDrawable();
        d.setColor(primary ? 0xfff2c94c : 0xff0e1a2e);
        d.setStroke(dp(1), primary ? 0xffffe9a8 : 0xff2b3d57);
        d.setCornerRadius(dp(24));
        t.setBackground(d);
        return t;
    }

    void soundCard() {
        int[] notes = {880, 1174, 1568, 2093};
        for (int i = 0; i < notes.length; i++) {
            final int f = notes[i];
            handler.postDelayed(() -> synth(f, f, 340, 0.03, 0.42), i * 140L);
        }
    }

    /** Revelação cinematográfica da conquista ao concluir a fase. */
    void showReveal(final int phase, final boolean isNew, int score, StringBuilder starText,
                    long sec, int prev) {
        FrameLayout o = overlayBase();
        RaysView rays = new RaysView(this, TIER_COLORS[tierOf(phase)]);
        o.addView(rays, new FrameLayout.LayoutParams(-1, -1));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(24), dp(18), dp(24), dp(18));
        o.addView(col, new FrameLayout.LayoutParams(-1, -1));

        TextView head = label(isNew ? "🎓 Nova conquista! 🎓" : "Conquista da fase", 26, 0xffffe9a8);
        head.setTypeface(Typeface.create("serif", Typeface.BOLD));
        head.setGravity(Gravity.CENTER);
        col.addView(head, new LinearLayout.LayoutParams(-1, -2));
        TextView sub = label("Fase " + phase + " concluída " + starText + " · " + score
                + " pontos · " + moveCount + " mov. · " + sec + "s"
                + (score > prev ? " · novo recorde!" : " · recorde: " + prev)
                + "\nConquistas: " + cardCount() + "/100 títulos", 13, 0xffc7d2e0);
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, -2);
        sp.topMargin = dp(4); sp.bottomMargin = dp(10);
        col.addView(sub, sp);

        TitleCardView card = new TitleCardView(this, phase, true, false);
        int cardW = Math.min(dp(272), getResources().getDisplayMetrics().widthPixels - dp(72));
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(cardW, (int) (cardW * 1.40f));
        col.addView(card, cp);

        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-1, dp(54));
        rp.topMargin = dp(14);
        col.addView(row, rp);
        TextView album = overlayBtn("CONQUISTAS", false);
        row.addView(album, chipParams());
        album.setOnClickListener(v -> showAlbum());
        TextView repeat = overlayBtn("REPETIR", false);
        row.addView(repeat, chipParams());
        repeat.setOnClickListener(v -> { closeOverlay(); load(phase); });
        TextView next = overlayBtn(phase >= MAX_LEVEL ? "RECOMEÇAR" : "PRÓXIMA →", true);
        row.addView(next, chipParams());
        next.setOnClickListener(v -> {
            closeOverlay();
            load(phase >= MAX_LEVEL ? 1 : phase + 1);
        });

        if (isNew) { soundCard(); buzzPattern(new long[]{0, 45, 70, 45, 70, 160}); }
        if (!reducedMotion()) {
            card.setScaleX(0.55f); card.setScaleY(0.55f);
            card.setAlpha(0f); card.setRotation(-5f);
            head.setAlpha(0f);
            android.animation.ValueAnimator v =
                    android.animation.ValueAnimator.ofFloat(0f, 1f);
            v.setDuration(950);
            v.addUpdateListener(x -> {
                float k = (float) x.getAnimatedValue();
                float back = 1f + 2.2f * (float) Math.pow(k - 1, 3)
                        + 1.2f * (float) Math.pow(k - 1, 2); // overshoot suave
                float s = 0.55f + 0.45f * back;
                card.setScaleX(s); card.setScaleY(s);
                card.setAlpha(Math.min(1f, k * 1.8f));
                card.setRotation(-5f * (1 - k));
                head.setAlpha(Math.min(1f, Math.max(0f, (k - 0.35f) * 2f)));
                rays.progress = k;
                rays.invalidate();
            });
            overlayAnim = v;
            v.start();
            handler.postDelayed(() -> {
                if (overlay == o) rays.startSpin();
            }, 980);
        } else {
            rays.progress = 1f;
            rays.invalidate();
        }
    }

    /** Galeria de conquistas do jogador: grade 4 colunas, conquistadas e silhuetas "?". */
    void showAlbum() {
        FrameLayout o = overlayBase();
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(18), dp(16), dp(18), dp(12));
        o.addView(col, new FrameLayout.LayoutParams(-1, -1));

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        col.addView(top, new LinearLayout.LayoutParams(-1, dp(48)));
        TextView title = label("Conquistas", 22, 0xffffe9a8);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        top.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        TextView count = label(cardCount() + "/100", 16, 0xfff4f7fb);
        count.setTypeface(null, Typeface.BOLD);
        top.addView(count);
        TextView close = overlayBtn("FECHAR", false);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(-2, dp(40));
        clp.leftMargin = dp(12);
        top.addView(close, clp);
        close.setOnClickListener(v -> closeOverlay());

        TextView hint = label("Um título por fase, de Iniciante a Dr. PhD em Setas. Toque numa conquista para vê-la grande.",
                12, 0xff93a4bb);
        col.addView(hint, new LinearLayout.LayoutParams(-1, dp(26)));

        ScrollView scroll = new ScrollView(this);
        col.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        LinearLayout grid = new LinearLayout(this);
        grid.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(grid);
        for (int r = 0; r < MAX_LEVEL / 4; r++) {
            LinearLayout row = new LinearLayout(this);
            grid.addView(row, new LinearLayout.LayoutParams(-1, -2));
            for (int c = 0; c < 4; c++) {
                final int phase = r * 4 + c + 1;
                TitleCardView mini = new TitleCardView(this, phase, hasCard(phase), true);
                LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(118), 1);
                p.setMargins(dp(4), dp(4), dp(4), dp(4));
                row.addView(mini, p);
                mini.setOnClickListener(v -> showCardDetail(phase));
            }
        }
    }

    void showCardDetail(final int phase) {
        boolean owned = hasCard(phase);
        FrameLayout o = overlayBase();
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(24), dp(20), dp(24), dp(20));
        o.addView(col, new FrameLayout.LayoutParams(-1, -1));
        TitleCardView card = new TitleCardView(this, phase, owned, false);
        int cardW = Math.min(dp(292), getResources().getDisplayMetrics().widthPixels - dp(64));
        col.addView(card, new LinearLayout.LayoutParams(cardW, (int) (cardW * 1.40f)));
        TextView msg = label(owned
                ? TITLES[phase - 1][0] + " — " + TITLES[phase - 1][1]
                        + "\nConquista " + phase + "/100 · obtida na fase " + phase
                : "Complete a fase " + phase + " para conquistar este título.",
                14, 0xffc7d2e0);
        msg.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(-1, -2);
        mp.topMargin = dp(14); mp.bottomMargin = dp(14);
        col.addView(msg, mp);
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER);
        col.addView(row, new LinearLayout.LayoutParams(-1, dp(52)));
        TextView back = overlayBtn("← CONQUISTAS", false);
        row.addView(back, chipParams());
        back.setOnClickListener(v -> showAlbum());
        TextView close = overlayBtn("FECHAR", true);
        row.addView(close, chipParams());
        close.setOnClickListener(v -> closeOverlay());
    }

    /** Raios dourados girando atrás da carta revelada. */
    class RaysView extends View {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        final int color;
        float progress = 0, angle = 0;
        android.animation.ValueAnimator spin;
        RaysView(Activity a, int color) { super(a); this.color = color; }
        void startSpin() {
            if (spin != null || reducedMotion()) return;
            spin = android.animation.ValueAnimator.ofFloat(0f, 360f);
            spin.setDuration(60000);
            spin.setRepeatCount(android.animation.ValueAnimator.INFINITE);
            spin.setInterpolator(new android.view.animation.LinearInterpolator());
            spin.addUpdateListener(x -> { angle = (float) x.getAnimatedValue(); invalidate(); });
            spin.start();
        }
        @Override protected void onDetachedFromWindow() {
            if (spin != null) spin.cancel();
            super.onDetachedFromWindow();
        }
        @Override protected void onDraw(Canvas c) {
            float cx = getWidth() / 2f, cy = getHeight() * 0.52f;
            float maxR = Math.max(getWidth(), getHeight()) * 0.75f * Math.min(1f, progress * 1.2f);
            // brilho central
            p.setStyle(Paint.Style.FILL);
            p.setShader(new RadialGradient(cx, cy, maxR * 0.62f,
                    new int[]{(color & 0x00ffffff) | 0x59000000, 0x00000000},
                    new float[]{0f, 1f}, Shader.TileMode.CLAMP));
            c.drawCircle(cx, cy, maxR * 0.62f, p);
            p.setShader(null);
            // raios
            p.setColor(color);
            for (int i = 0; i < 24; i++) {
                double a = Math.toRadians(angle + i * 15.0);
                float inner = maxR * 0.20f;
                float outer = maxR * (i % 2 == 0 ? 0.92f : 0.62f);
                p.setAlpha((int) ((i % 2 == 0 ? 46 : 28) * Math.min(1f, progress)));
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeCap(Paint.Cap.ROUND);
                p.setStrokeWidth(dp(i % 2 == 0 ? 5 : 3));
                c.drawLine(cx + (float) Math.cos(a) * inner, cy + (float) Math.sin(a) * inner,
                        cx + (float) Math.cos(a) * outer, cy + (float) Math.sin(a) * outer, p);
            }
            p.setAlpha(255);
        }
    }

    /**
     * Diploma desenhado: moldura por raridade, capelo de formatura com
     * borla dourada, símbolo acadêmico em medalhão, nome do título e
     * subtítulo.
     */
    class TitleCardView extends View {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        final int phase;
        final boolean owned, mini;
        TitleCardView(Activity a, int phase, boolean owned, boolean mini) {
            super(a);
            this.phase = phase; this.owned = owned; this.mini = mini;
            setContentDescription(owned
                    ? "Conquista " + phase + ": " + TITLES[phase - 1][0]
                    : "Conquista " + phase + " ainda não obtida");
        }

        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight();
            if (w <= 0 || h <= 0) return;
            int tier = tierOf(phase);
            int frame = owned ? TIER_COLORS[tier] : 0xff3a465c;
            float rad = Math.min(w, h) * 0.07f;
            RectF outer = new RectF(1, 1, w - 1, h - 1);
            // moldura
            p.setStyle(Paint.Style.FILL);
            p.setShader(new LinearGradient(0, 0, w, h,
                    new int[]{frame, owned ? 0xff8a6a1f : 0xff232c3d, frame},
                    null, Shader.TileMode.CLAMP));
            c.drawRoundRect(outer, rad, rad, p);
            p.setShader(null);
            float inset = Math.max(3f, w * 0.022f);
            RectF panel = new RectF(inset, inset, w - inset, h - inset);
            p.setShader(new LinearGradient(0, 0, 0, h,
                    owned ? new int[]{0xff16233d, 0xff0a1220}
                          : new int[]{0xff111826, 0xff090e18},
                    null, Shader.TileMode.CLAMP));
            c.drawRoundRect(panel, rad * 0.85f, rad * 0.85f, p);
            p.setShader(null);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1f, w * 0.004f));
            p.setColor(frame);
            p.setAlpha(owned ? 170 : 90);
            float li = inset * 2.1f;
            c.drawRoundRect(new RectF(li, li, w - li, h - li), rad * 0.7f, rad * 0.7f, p);
            p.setAlpha(255);
            if (mini) drawMini(c, w, h, frame);
            else drawBig(c, w, h, frame, tier);
        }

        void text(Canvas c, String s, float cx, float y, float maxW, float size,
                  int color, boolean serif, boolean bold) {
            p.setStyle(Paint.Style.FILL);
            p.setTextAlign(Paint.Align.CENTER);
            p.setTypeface(Typeface.create(serif ? "serif" : "sans-serif",
                    bold ? Typeface.BOLD : Typeface.NORMAL));
            p.setColor(color);
            float sz = size;
            p.setTextSize(sz);
            while (p.measureText(s) > maxW && sz > size * 0.45f) {
                sz *= 0.94f;
                p.setTextSize(sz);
            }
            c.drawText(s, cx, y, p);
        }

        /** Nome em até 2 linhas centradas; devolve o y após a última. */
        float wrappedName(Canvas c, String name, float cx, float y, float maxW,
                          float size, int color) {
            p.setTypeface(Typeface.create("serif", Typeface.BOLD));
            p.setTextSize(size);
            if (p.measureText(name) <= maxW) {
                text(c, name, cx, y, maxW, size, color, true, true);
                return y;
            }
            String[] words = name.split(" ");
            String l1 = "", l2 = "";
            for (String word : words) {
                String cand = l1.isEmpty() ? word : l1 + " " + word;
                if (l2.isEmpty() && p.measureText(cand) <= maxW) l1 = cand;
                else l2 = l2.isEmpty() ? word : l2 + " " + word;
            }
            if (l1.isEmpty()) { l1 = name; }
            text(c, l1, cx, y, maxW, size, color, true, true);
            if (!l2.isEmpty()) {
                text(c, l2, cx, y + size * 1.12f, maxW, size, color, true, true);
                return y + size * 1.12f;
            }
            return y;
        }

        void drawBig(Canvas c, float w, float h, int frame, int tier) {
            String[] title = TITLES[phase - 1];
            float cx = w / 2f;
            // topo: número e raridade
            p.setStyle(Paint.Style.FILL);
            p.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
            p.setTextSize(w * 0.042f);
            p.setColor(owned ? 0xffc7d2e0 : 0xff5b6b82);
            p.setTextAlign(Paint.Align.LEFT);
            c.drawText("CONQUISTA " + phase + "/100", w * 0.09f, h * 0.065f, p);
            p.setTextAlign(Paint.Align.RIGHT);
            p.setColor(frame);
            c.drawText(owned ? TIER_NAMES[tier] : "?", w * 0.91f, h * 0.065f, p);

            drawFigure(c, cx, h * 0.115f, w * 0.72f, h * 0.50f, owned);
            // medalhão com o símbolo (ou "?")
            float medY = h * 0.575f, medR = w * 0.115f;
            p.setStyle(Paint.Style.FILL);
            p.setColor(0xff0a1220);
            c.drawCircle(cx, medY, medR, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1.5f, w * 0.008f));
            p.setColor(frame);
            c.drawCircle(cx, medY, medR, p);
            c.drawCircle(cx, medY, medR * 0.86f, p);
            if (owned) drawSymbol(c, title[2], cx, medY, medR * 0.62f, 0xfff2c94c);
            else text(c, "?", cx, medY + medR * 0.42f, medR * 2, medR * 1.15f,
                    0xff8fa3bd, true, true);

            if (owned) {
                float nameY = wrappedName(c, title[0], cx, h * 0.755f, w * 0.84f,
                        w * 0.082f, 0xfff7ecd2);
                text(c, title[1], cx, nameY + h * 0.052f, w * 0.84f, w * 0.052f,
                        0xffc7d2e0, true, false);
            } else {
                text(c, "?", cx, h * 0.79f, w * 0.5f, w * 0.11f, 0xff8fa3bd, true, true);
                text(c, "Complete a fase " + phase, cx, h * 0.845f, w * 0.84f,
                        w * 0.052f, 0xff93a4bb, false, false);
            }
            // divisor com losango + rodapé
            float divY = h * 0.905f;
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1f, w * 0.004f));
            p.setColor(frame);
            p.setAlpha(160);
            c.drawLine(w * 0.18f, divY, cx - w * 0.045f, divY, p);
            c.drawLine(cx + w * 0.045f, divY, w * 0.82f, divY, p);
            p.setAlpha(255);
            p.setStyle(Paint.Style.FILL);
            Path dia = new Path();
            float dr = w * 0.018f;
            dia.moveTo(cx, divY - dr); dia.lineTo(cx + dr, divY);
            dia.lineTo(cx, divY + dr); dia.lineTo(cx - dr, divY); dia.close();
            c.drawPath(dia, p);
            text(c, "FASE " + phase + " · CAPÍTULO " + ROMAN[(phase - 1) / 10],
                    cx, h * 0.955f, w * 0.84f, w * 0.040f,
                    owned ? 0xff93a4bb : 0xff5b6b82, false, true);
        }

        void drawMini(Canvas c, float w, float h, int frame) {
            String[] title = TITLES[phase - 1];
            float cx = w / 2f;
            p.setStyle(Paint.Style.FILL);
            p.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
            p.setTextSize(Math.max(8f, w * 0.11f));
            p.setTextAlign(Paint.Align.LEFT);
            p.setColor(owned ? 0xffc7d2e0 : 0xff5b6b82);
            c.drawText(String.valueOf(phase), w * 0.10f, h * 0.13f, p);
            float medY = h * 0.40f, medR = w * 0.30f;
            // anel mini atrás do medalhão
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1.2f, w * 0.03f));
            p.setColor(frame);
            p.setAlpha(owned ? 200 : 80);
            c.drawCircle(cx, medY, medR * 1.22f, p);
            p.setAlpha(255);
            p.setStyle(Paint.Style.FILL);
            p.setColor(0xff0a1220);
            c.drawCircle(cx, medY, medR, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1.2f, w * 0.025f));
            p.setColor(frame);
            c.drawCircle(cx, medY, medR, p);
            if (owned) {
                drawSymbol(c, title[2], cx, medY, medR * 0.62f, 0xfff2c94c);
                wrappedName(c, title[0], cx, h * 0.80f, w * 0.88f,
                        Math.max(9f, w * 0.135f), 0xfff7ecd2);
            } else {
                text(c, "?", cx, medY + medR * 0.42f, medR * 2, medR * 1.15f,
                        0xff8fa3bd, true, true);
                text(c, "FASE " + phase, cx, h * 0.85f, w * 0.88f,
                        Math.max(8f, w * 0.11f), 0xff5b6b82, false, true);
            }
        }

        /** Capelo de formatura com borla dourada sobre medalhão de luz. */
        void drawFigure(Canvas c, float cx, float top, float fw, float fh, boolean lit) {
            int mantle = lit ? CHAPTER_COLORS[(phase - 1) / 10] : 0xff1c2637;
            float cy = top + fh * 0.42f;
            if (lit) {
                p.setStyle(Paint.Style.FILL);
                p.setShader(new RadialGradient(cx, cy, fw * 0.52f,
                        new int[]{0x4df2c94c, 0x00000000},
                        new float[]{0f, 1f}, Shader.TileMode.CLAMP));
                c.drawCircle(cx, cy, fw * 0.52f, p);
                p.setShader(null);
            }
            // anéis do medalhão
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(2f, fw * 0.014f));
            p.setColor(lit ? 0xfff2c94c : 0xff3a465c);
            c.drawCircle(cx, cy, fw * 0.46f, p);
            p.setAlpha(120);
            c.drawCircle(cx, cy, fw * 0.52f, p);
            p.setAlpha(255);
            // base do capelo
            float capY = cy - fh * 0.10f;
            p.setStyle(Paint.Style.FILL);
            p.setColor(lit ? 0xff16233d : 0xff141d2c);
            Path base = new Path();
            base.moveTo(cx - fw * 0.25f, capY + fh * 0.06f);
            base.lineTo(cx - fw * 0.25f, capY + fh * 0.24f);
            base.cubicTo(cx - fw * 0.25f, capY + fh * 0.36f, cx + fw * 0.25f,
                    capY + fh * 0.36f, cx + fw * 0.25f, capY + fh * 0.24f);
            base.lineTo(cx + fw * 0.25f, capY + fh * 0.06f);
            base.lineTo(cx, capY + fh * 0.16f);
            base.close();
            c.drawPath(base, p);
            // tábua do capelo (losango)
            p.setShader(new LinearGradient(cx - fw / 2, capY - fh * 0.2f,
                    cx + fw / 2, capY + fh * 0.2f,
                    new int[]{mantle, lit ? 0xff0d1526 : 0xff101827}, null,
                    Shader.TileMode.CLAMP));
            Path board = new Path();
            board.moveTo(cx - fw * 0.50f, capY);
            board.lineTo(cx, capY - fh * 0.22f);
            board.lineTo(cx + fw * 0.50f, capY);
            board.lineTo(cx, capY + fh * 0.16f);
            board.close();
            c.drawPath(board, p);
            p.setShader(null);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1.2f, fw * 0.008f));
            p.setColor(lit ? 0xfff2c94c : 0xff3a465c);
            p.setAlpha(lit ? 190 : 110);
            c.drawPath(board, p);
            p.setAlpha(255);
            // borla dourada
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeWidth(Math.max(2f, fw * 0.016f));
            p.setColor(lit ? 0xfff2c94c : 0xff3a465c);
            c.drawLine(cx + fw * 0.50f, capY, cx + fw * 0.50f, capY + fh * 0.30f, p);
            p.setStyle(Paint.Style.FILL);
            c.drawCircle(cx + fw * 0.50f, capY + fh * 0.34f, fw * 0.045f, p);
            c.drawCircle(cx, capY, fw * 0.035f, p);
        }

        /** Símbolo acadêmico simples, traço dourado dentro do medalhão. */
        void drawSymbol(Canvas c, String sym, float cx, float cy, float r, int color) {
            p.setShader(null);
            p.setAlpha(255);
            p.setColor(color);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            float sw = Math.max(1.6f, r * 0.15f);
            p.setStrokeWidth(sw);
            Path path = new Path();
            switch (sym) {
                case "cap":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - r, cy - r * 0.25f);
                    path.lineTo(cx, cy - r * 0.85f);
                    path.lineTo(cx + r, cy - r * 0.25f);
                    path.lineTo(cx, cy + r * 0.30f);
                    path.close();
                    c.drawPath(path, p);
                    path.reset();
                    path.moveTo(cx - r * 0.55f, cy + r * 0.05f);
                    path.lineTo(cx - r * 0.55f, cy + r * 0.55f);
                    path.cubicTo(cx - r * 0.55f, cy + r * 0.95f, cx + r * 0.55f,
                            cy + r * 0.95f, cx + r * 0.55f, cy + r * 0.55f);
                    path.lineTo(cx + r * 0.55f, cy + r * 0.05f);
                    c.drawPath(path, p);
                    c.drawLine(cx + r, cy - r * 0.25f, cx + r, cy + r * 0.45f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx + r, cy + r * 0.58f, r * 0.13f, p);
                    break;
                case "diploma":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawRect(new RectF(cx - r * 0.65f, cy - r, cx + r * 0.65f, cy + r), p);
                    c.drawLine(cx - r * 0.38f, cy - r * 0.55f, cx + r * 0.38f, cy - r * 0.55f, p);
                    c.drawLine(cx - r * 0.38f, cy - r * 0.15f, cx + r * 0.38f, cy - r * 0.15f, p);
                    c.drawCircle(cx, cy + r * 0.48f, r * 0.30f, p);
                    break;
                case "laurel":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), 55, 250, false, p);
                    c.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), -125, 250, false, p);
                    for (int i = 0; i < 5; i++) {
                        double a1 = Math.toRadians(120 + i * 38);
                        double a2 = Math.toRadians(60 - i * 38);
                        c.drawLine(cx + (float) Math.cos(a1) * r * 0.82f,
                                cy + (float) Math.sin(a1) * r * 0.82f,
                                cx + (float) Math.cos(a1) * r * 1.05f,
                                cy + (float) Math.sin(a1) * r * 1.05f, p);
                        c.drawLine(cx + (float) Math.cos(a2) * r * 0.82f,
                                cy + (float) Math.sin(a2) * r * 0.82f,
                                cx + (float) Math.cos(a2) * r * 1.05f,
                                cy + (float) Math.sin(a2) * r * 1.05f, p);
                    }
                    break;
                case "cross":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx, cy - r, cx, cy + r, p);
                    c.drawLine(cx - r * 0.62f, cy - r * 0.38f, cx + r * 0.62f, cy - r * 0.38f, p);
                    break;
                case "key":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx - r * 0.45f, cy - r * 0.45f, r * 0.42f, p);
                    c.drawLine(cx - r * 0.15f, cy - r * 0.15f, cx + r * 0.85f, cy + r * 0.85f, p);
                    c.drawLine(cx + r * 0.45f, cy + r * 0.45f, cx + r * 0.85f, cy + r * 0.45f, p);
                    c.drawLine(cx + r * 0.72f, cy + r * 0.72f, cx + r * 0.72f, cy + r * 0.30f, p);
                    break;
                case "sword":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx, cy - r, cx, cy + r * 0.45f, p);
                    path.moveTo(cx - r * 0.22f, cy - r * 0.72f);
                    path.lineTo(cx, cy - r); path.lineTo(cx + r * 0.22f, cy - r * 0.72f);
                    c.drawPath(path, p);
                    c.drawLine(cx - r * 0.55f, cy + r * 0.45f, cx + r * 0.55f, cy + r * 0.45f, p);
                    c.drawLine(cx, cy + r * 0.45f, cx, cy + r * 0.82f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx, cy + r * 0.92f, r * 0.14f, p);
                    break;
                case "spear":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx - r * 0.55f, cy + r, cx + r * 0.45f, cy - r * 0.45f, p);
                    path.moveTo(cx + r * 0.30f, cy - r * 0.95f);
                    path.lineTo(cx + r * 0.85f, cy - r * 0.85f);
                    path.lineTo(cx + r * 0.45f, cy - r * 0.40f);
                    path.close();
                    p.setStyle(Paint.Style.FILL);
                    c.drawPath(path, p);
                    break;
                case "arrow":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx - r * 0.8f, cy + r * 0.8f, cx + r * 0.65f, cy - r * 0.65f, p);
                    c.drawLine(cx + r * 0.65f, cy - r * 0.65f, cx + r * 0.15f, cy - r * 0.68f, p);
                    c.drawLine(cx + r * 0.65f, cy - r * 0.65f, cx + r * 0.68f, cy - r * 0.15f, p);
                    c.drawLine(cx - r * 0.8f, cy + r * 0.8f, cx - r * 0.85f, cy + r * 0.30f, p);
                    c.drawLine(cx - r * 0.8f, cy + r * 0.8f, cx - r * 0.30f, cy + r * 0.85f, p);
                    break;
                case "axe":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx - r * 0.35f, cy + r, cx + r * 0.35f, cy - r * 0.85f, p);
                    path.moveTo(cx + r * 0.15f, cy - r);
                    path.cubicTo(cx + r * 0.95f, cy - r * 0.85f, cx + r * 0.95f, cy - r * 0.05f,
                            cx + r * 0.28f, cy + r * 0.12f);
                    path.close();
                    p.setStyle(Paint.Style.FILL);
                    c.drawPath(path, p);
                    break;
                case "saw":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - r, cy + r * 0.35f);
                    for (int i = 0; i < 6; i++) {
                        path.lineTo(cx - r + (i * 2 + 1) * r / 6f, cy + r * 0.75f);
                        path.lineTo(cx - r + (i * 2 + 2) * r / 6f, cy + r * 0.35f);
                    }
                    c.drawPath(path, p);
                    c.drawLine(cx - r, cy - r * 0.45f, cx + r, cy - r * 0.45f, p);
                    c.drawLine(cx - r, cy - r * 0.45f, cx - r, cy + r * 0.35f, p);
                    c.drawLine(cx + r, cy - r * 0.45f, cx + r, cy + r * 0.35f, p);
                    break;
                case "shell":
                    p.setStyle(Paint.Style.STROKE);
                    for (int i = -2; i <= 2; i++) {
                        double a = Math.toRadians(-90 + i * 32);
                        c.drawLine(cx, cy + r * 0.75f,
                                cx + (float) Math.cos(a) * r, cy + r * 0.75f + (float) Math.sin(a) * r * 1.5f, p);
                    }
                    c.drawArc(new RectF(cx - r, cy - r * 0.85f, cx + r, cy + r * 0.75f),
                            180, 180, false, p);
                    break;
                case "book":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx, cy - r * 0.75f);
                    path.cubicTo(cx - r * 0.45f, cy - r, cx - r * 0.85f, cy - r * 0.85f,
                            cx - r * 0.85f, cy - r * 0.85f);
                    path.lineTo(cx - r * 0.85f, cy + r * 0.80f);
                    path.cubicTo(cx - r * 0.45f, cy + r * 0.55f, cx - r * 0.15f, cy + r * 0.65f, cx, cy + r * 0.85f);
                    path.cubicTo(cx + r * 0.15f, cy + r * 0.65f, cx + r * 0.45f, cy + r * 0.55f,
                            cx + r * 0.85f, cy + r * 0.80f);
                    path.lineTo(cx + r * 0.85f, cy - r * 0.85f);
                    path.cubicTo(cx + r * 0.85f, cy - r * 0.85f, cx + r * 0.45f, cy - r, cx, cy - r * 0.75f);
                    c.drawPath(path, p);
                    c.drawLine(cx, cy - r * 0.75f, cx, cy + r * 0.85f, p);
                    break;
                case "hand":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawArc(new RectF(cx - r * 0.55f, cy - r * 0.1f, cx + r * 0.55f, cy + r),
                            0, 180, false, p);
                    for (int i = 0; i < 4; i++) {
                        float fx = cx - r * 0.42f + i * r * 0.28f;
                        c.drawLine(fx, cy + r * 0.05f, fx, cy - r * (i == 1 || i == 2 ? 0.95f : 0.72f), p);
                    }
                    c.drawLine(cx - r * 0.55f, cy + r * 0.45f, cx - r * 0.92f, cy - r * 0.05f, p);
                    break;
                case "flame":
                    p.setStyle(Paint.Style.FILL);
                    path.moveTo(cx, cy - r);
                    path.cubicTo(cx + r * 0.75f, cy - r * 0.25f, cx + r * 0.62f, cy + r * 0.55f,
                            cx, cy + r * 0.92f);
                    path.cubicTo(cx - r * 0.62f, cy + r * 0.55f, cx - r * 0.75f, cy - r * 0.25f, cx, cy - r);
                    c.drawPath(path, p);
                    p.setColor(0xff0a1220);
                    Path innerF = new Path();
                    innerF.moveTo(cx, cy - r * 0.15f);
                    innerF.cubicTo(cx + r * 0.34f, cy + r * 0.25f, cx + r * 0.28f, cy + r * 0.62f,
                            cx, cy + r * 0.80f);
                    innerF.cubicTo(cx - r * 0.28f, cy + r * 0.62f, cx - r * 0.34f, cy + r * 0.25f,
                            cx, cy - r * 0.15f);
                    c.drawPath(innerF, p);
                    break;
                case "crown":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - r * 0.9f, cy + r * 0.65f);
                    path.lineTo(cx - r * 0.9f, cy - r * 0.45f);
                    path.lineTo(cx - r * 0.38f, cy + r * 0.05f);
                    path.lineTo(cx, cy - r * 0.75f);
                    path.lineTo(cx + r * 0.38f, cy + r * 0.05f);
                    path.lineTo(cx + r * 0.9f, cy - r * 0.45f);
                    path.lineTo(cx + r * 0.9f, cy + r * 0.65f);
                    path.close();
                    c.drawPath(path, p);
                    c.drawLine(cx - r * 0.9f, cy + r * 0.92f, cx + r * 0.9f, cy + r * 0.92f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx, cy - r * 0.92f, r * 0.13f, p);
                    c.drawCircle(cx - r * 0.9f, cy - r * 0.62f, r * 0.11f, p);
                    c.drawCircle(cx + r * 0.9f, cy - r * 0.62f, r * 0.11f, p);
                    break;
                case "lily":
                    p.setStyle(Paint.Style.STROKE);
                    for (int i = -1; i <= 1; i++) {
                        Path petal = new Path();
                        float tipX = cx + i * r * 0.62f;
                        petal.moveTo(cx, cy + r * 0.55f);
                        petal.cubicTo(cx + i * r * 0.25f, cy - r * 0.1f,
                                tipX - r * 0.16f, cy - r * 0.55f, tipX, cy - r * (i == 0 ? 1f : 0.78f));
                        petal.cubicTo(tipX + r * 0.16f, cy - r * 0.55f,
                                cx + i * r * 0.45f, cy, cx, cy + r * 0.55f);
                        c.drawPath(petal, p);
                    }
                    c.drawLine(cx, cy + r * 0.55f, cx, cy + r, p);
                    break;
                case "rose":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx, cy - r * 0.30f, r * 0.52f, p);
                    c.drawCircle(cx, cy - r * 0.30f, r * 0.28f, p);
                    c.drawArc(new RectF(cx - r * 0.16f, cy - r * 0.46f, cx + r * 0.16f, cy - r * 0.14f),
                            30, 270, false, p);
                    c.drawLine(cx, cy + r * 0.22f, cx, cy + r, p);
                    path.moveTo(cx, cy + r * 0.62f);
                    path.cubicTo(cx - r * 0.55f, cy + r * 0.35f, cx - r * 0.62f, cy + r * 0.78f,
                            cx, cy + r * 0.85f);
                    c.drawPath(path, p);
                    break;
                case "heart":
                    p.setStyle(Paint.Style.FILL);
                    path.moveTo(cx, cy + r * 0.95f);
                    path.cubicTo(cx - r * 1.15f, cy + r * 0.15f, cx - r * 0.78f, cy - r * 0.85f,
                            cx - r * 0.34f, cy - r * 0.85f);
                    path.cubicTo(cx - r * 0.12f, cy - r * 0.85f, cx, cy - r * 0.62f, cx, cy - r * 0.45f);
                    path.cubicTo(cx, cy - r * 0.62f, cx + r * 0.12f, cy - r * 0.85f,
                            cx + r * 0.34f, cy - r * 0.85f);
                    path.cubicTo(cx + r * 0.78f, cy - r * 0.85f, cx + r * 1.15f, cy + r * 0.15f,
                            cx, cy + r * 0.95f);
                    c.drawPath(path, p);
                    break;
                case "dove":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - r * 0.85f, cy + r * 0.45f);
                    path.cubicTo(cx - r * 0.25f, cy - r * 0.15f, cx + r * 0.15f, cy - r * 0.25f,
                            cx + r * 0.55f, cy - r * 0.55f);
                    path.cubicTo(cx + r * 0.75f, cy - r * 0.25f, cx + r * 0.55f, cy + r * 0.15f,
                            cx + r * 0.30f, cy + r * 0.45f);
                    path.cubicTo(cx - r * 0.05f, cy + r * 0.80f, cx - r * 0.55f, cy + r * 0.75f,
                            cx - r * 0.85f, cy + r * 0.45f);
                    c.drawPath(path, p);
                    Path wing = new Path();
                    wing.moveTo(cx - r * 0.15f, cy + r * 0.35f);
                    wing.cubicTo(cx - r * 0.55f, cy - r * 0.55f, cx - r * 0.05f, cy - r * 0.95f,
                            cx + r * 0.30f, cy - r * 0.55f);
                    wing.cubicTo(cx + r * 0.05f, cy - r * 0.15f, cx - r * 0.02f, cy + r * 0.10f,
                            cx - r * 0.15f, cy + r * 0.35f);
                    c.drawPath(wing, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx + r * 0.48f, cy - r * 0.42f, r * 0.09f, p);
                    break;
                case "lamb":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx - r * 0.18f, cy - r * 0.05f, r * 0.58f, p);
                    c.drawCircle(cx + r * 0.58f, cy - r * 0.42f, r * 0.30f, p);
                    c.drawLine(cx - r * 0.45f, cy + r * 0.48f, cx - r * 0.45f, cy + r * 0.92f, p);
                    c.drawLine(cx + r * 0.12f, cy + r * 0.48f, cx + r * 0.12f, cy + r * 0.92f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx + r * 0.66f, cy - r * 0.48f, r * 0.08f, p);
                    break;
                case "lion":
                    p.setStyle(Paint.Style.STROKE);
                    for (int i = 0; i < 12; i++) {
                        double a = i * Math.PI / 6;
                        c.drawLine(cx + (float) Math.cos(a) * r * 0.62f,
                                cy + (float) Math.sin(a) * r * 0.62f,
                                cx + (float) Math.cos(a) * r * 0.95f,
                                cy + (float) Math.sin(a) * r * 0.95f, p);
                    }
                    c.drawCircle(cx, cy, r * 0.58f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx - r * 0.20f, cy - r * 0.12f, r * 0.08f, p);
                    c.drawCircle(cx + r * 0.20f, cy - r * 0.12f, r * 0.08f, p);
                    path.moveTo(cx - r * 0.14f, cy + r * 0.16f);
                    path.lineTo(cx + r * 0.14f, cy + r * 0.16f);
                    path.lineTo(cx, cy + r * 0.34f); path.close();
                    c.drawPath(path, p);
                    break;
                case "staff":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx, cy - r * 0.35f, cx, cy + r, p);
                    c.drawArc(new RectF(cx - r * 0.42f, cy - r, cx + r * 0.42f, cy - r * 0.16f),
                            90, 300, false, p);
                    break;
                case "stone":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - r * 0.85f, cy + r * 0.55f);
                    path.lineTo(cx - r * 0.55f, cy - r * 0.45f);
                    path.lineTo(cx + r * 0.15f, cy - r * 0.80f);
                    path.lineTo(cx + r * 0.85f, cy - r * 0.15f);
                    path.lineTo(cx + r * 0.60f, cy + r * 0.65f);
                    path.close();
                    c.drawPath(path, p);
                    c.drawLine(cx - r * 0.55f, cy - r * 0.45f, cx + r * 0.10f, cy + r * 0.10f, p);
                    c.drawLine(cx + r * 0.85f, cy - r * 0.15f, cx + r * 0.10f, cy + r * 0.10f, p);
                    break;
                case "music":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx + r * 0.45f, cy - r * 0.85f, cx + r * 0.45f, cy + r * 0.55f, p);
                    c.drawLine(cx - r * 0.35f, cy - r * 0.60f, cx - r * 0.35f, cy + r * 0.80f, p);
                    c.drawLine(cx - r * 0.35f, cy - r * 0.60f, cx + r * 0.45f, cy - r * 0.85f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawOval(new RectF(cx - r * 0.78f, cy + r * 0.55f, cx - r * 0.08f, cy + r * 0.98f), p);
                    c.drawOval(new RectF(cx + r * 0.02f, cy + r * 0.30f, cx + r * 0.72f, cy + r * 0.73f), p);
                    break;
                case "eye":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - r, cy);
                    path.cubicTo(cx - r * 0.4f, cy - r * 0.75f, cx + r * 0.4f, cy - r * 0.75f, cx + r, cy);
                    path.cubicTo(cx + r * 0.4f, cy + r * 0.75f, cx - r * 0.4f, cy + r * 0.75f, cx - r, cy);
                    c.drawPath(path, p);
                    c.drawCircle(cx, cy, r * 0.34f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx, cy, r * 0.15f, p);
                    break;
                case "tower":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawRect(cx - r * 0.55f, cy - r * 0.55f, cx + r * 0.55f, cy + r, p);
                    for (int i = 0; i < 3; i++)
                        c.drawRect(cx - r * 0.55f + i * r * 0.42f, cy - r,
                                cx - r * 0.28f + i * r * 0.42f, cy - r * 0.55f, p);
                    c.drawArc(new RectF(cx - r * 0.22f, cy + r * 0.25f, cx + r * 0.22f, cy + r),
                            180, 180, false, p);
                    c.drawLine(cx - r * 0.22f, cy + r * 0.62f, cx - r * 0.22f, cy + r, p);
                    c.drawLine(cx + r * 0.22f, cy + r * 0.62f, cx + r * 0.22f, cy + r, p);
                    break;
                case "church":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawRect(cx - r * 0.70f, cy - r * 0.05f, cx + r * 0.70f, cy + r, p);
                    path.moveTo(cx - r * 0.85f, cy - r * 0.05f);
                    path.lineTo(cx, cy - r * 0.70f); path.lineTo(cx + r * 0.85f, cy - r * 0.05f);
                    c.drawPath(path, p);
                    c.drawLine(cx, cy - r * 0.70f, cx, cy - r * 0.98f, p);
                    c.drawLine(cx - r * 0.20f, cy - r * 0.88f, cx + r * 0.20f, cy - r * 0.88f, p);
                    c.drawArc(new RectF(cx - r * 0.22f, cy + r * 0.30f, cx + r * 0.22f, cy + r),
                            180, 180, false, p);
                    c.drawLine(cx - r * 0.22f, cy + r * 0.65f, cx - r * 0.22f, cy + r, p);
                    c.drawLine(cx + r * 0.22f, cy + r * 0.65f, cx + r * 0.22f, cy + r, p);
                    break;
                case "gift":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawRect(cx - r * 0.75f, cy - r * 0.15f, cx + r * 0.75f, cy + r * 0.92f, p);
                    c.drawRect(cx - r * 0.88f, cy - r * 0.48f, cx + r * 0.88f, cy - r * 0.15f, p);
                    c.drawLine(cx, cy - r * 0.48f, cx, cy + r * 0.92f, p);
                    c.drawCircle(cx - r * 0.28f, cy - r * 0.72f, r * 0.24f, p);
                    c.drawCircle(cx + r * 0.28f, cy - r * 0.72f, r * 0.24f, p);
                    break;
                case "wheel":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx, cy, r * 0.92f, p);
                    c.drawCircle(cx, cy, r * 0.20f, p);
                    for (int i = 0; i < 8; i++) {
                        double a = i * Math.PI / 4;
                        c.drawLine(cx + (float) Math.cos(a) * r * 0.20f,
                                cy + (float) Math.sin(a) * r * 0.20f,
                                cx + (float) Math.cos(a) * r * 0.92f,
                                cy + (float) Math.sin(a) * r * 0.92f, p);
                    }
                    break;
                case "sun": case "star": case "stars":
                    p.setStyle(Paint.Style.STROKE);
                    if (sym.equals("sun")) c.drawCircle(cx, cy, r * 0.48f, p);
                    int raysN = sym.equals("sun") ? 8 : 5;
                    for (int i = 0; i < raysN; i++) {
                        double a = -Math.PI / 2 + i * 2 * Math.PI / raysN;
                        float in = sym.equals("sun") ? r * 0.62f : 0f;
                        if (sym.equals("sun"))
                            c.drawLine(cx + (float) Math.cos(a) * in, cy + (float) Math.sin(a) * in,
                                    cx + (float) Math.cos(a) * r, cy + (float) Math.sin(a) * r, p);
                    }
                    if (!sym.equals("sun")) {
                        Path star = new Path();
                        for (int i = 0; i < 10; i++) {
                            double a = -Math.PI / 2 + i * Math.PI / 5;
                            float rr = i % 2 == 0 ? r : r * 0.45f;
                            float x = cx + (float) Math.cos(a) * rr;
                            float y = cy + (float) Math.sin(a) * rr;
                            if (i == 0) star.moveTo(x, y); else star.lineTo(x, y);
                        }
                        star.close();
                        p.setStyle(Paint.Style.FILL);
                        c.drawPath(star, p);
                        if (sym.equals("stars")) {
                            c.drawCircle(cx - r * 0.95f, cy - r * 0.75f, r * 0.10f, p);
                            c.drawCircle(cx + r * 0.95f, cy - r * 0.75f, r * 0.10f, p);
                            c.drawCircle(cx + r * 0.90f, cy + r * 0.80f, r * 0.10f, p);
                        }
                    }
                    break;
                case "tear":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx, cy - r);
                    path.cubicTo(cx + r * 0.70f, cy - r * 0.05f, cx + r * 0.62f, cy + r * 0.55f,
                            cx, cy + r * 0.92f);
                    path.cubicTo(cx - r * 0.62f, cy + r * 0.55f, cx - r * 0.70f, cy - r * 0.05f, cx, cy - r);
                    c.drawPath(path, p);
                    break;
                case "rays":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx, cy - r * 0.55f, r * 0.30f, p);
                    c.drawLine(cx - r * 0.55f, cy - r * 0.10f, cx - r * 0.92f, cy + r * 0.92f, p);
                    c.drawLine(cx - r * 0.18f, cy + r * 0.02f, cx - r * 0.32f, cy + r * 0.98f, p);
                    c.drawLine(cx + r * 0.18f, cy + r * 0.02f, cx + r * 0.32f, cy + r * 0.98f, p);
                    c.drawLine(cx + r * 0.55f, cy - r * 0.10f, cx + r * 0.92f, cy + r * 0.92f, p);
                    break;
                case "anchor":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx, cy - r * 0.72f, r * 0.24f, p);
                    c.drawLine(cx, cy - r * 0.48f, cx, cy + r * 0.85f, p);
                    c.drawLine(cx - r * 0.55f, cy - r * 0.18f, cx + r * 0.55f, cy - r * 0.18f, p);
                    c.drawArc(new RectF(cx - r * 0.85f, cy - r * 0.10f, cx + r * 0.85f, cy + r * 0.95f),
                            25, 130, false, p);
                    c.drawLine(cx - r * 0.85f, cy + r * 0.42f, cx - r * 0.52f, cy + r * 0.38f, p);
                    c.drawLine(cx + r * 0.85f, cy + r * 0.42f, cx + r * 0.52f, cy + r * 0.38f, p);
                    break;
                case "palm":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx - r * 0.45f, cy + r, cx + r * 0.15f, cy - r * 0.85f, p);
                    for (int i = 0; i < 5; i++) {
                        float t = i / 4f;
                        float bx = cx - r * 0.45f + t * r * 0.60f;
                        float by = cy + r - t * r * 1.85f;
                        Path leaf = new Path();
                        leaf.moveTo(bx, by);
                        leaf.cubicTo(bx + r * 0.45f, by - r * 0.28f,
                                bx + r * 0.72f, by - r * 0.10f, bx + r * 0.82f, by + r * 0.18f);
                        c.drawPath(leaf, p);
                        Path leaf2 = new Path();
                        leaf2.moveTo(bx, by);
                        leaf2.cubicTo(bx - r * 0.40f, by - r * 0.30f,
                                bx - r * 0.62f, by - r * 0.12f, bx - r * 0.68f, by + r * 0.16f);
                        c.drawPath(leaf2, p);
                    }
                    break;
                case "pill":
                    p.setStyle(Paint.Style.STROKE);
                    c.save();
                    c.translate(cx, cy);
                    c.rotate(-38);
                    c.drawRoundRect(new RectF(-r * 0.95f, -r * 0.38f, r * 0.95f, r * 0.38f),
                            r * 0.38f, r * 0.38f, p);
                    c.drawLine(0, -r * 0.38f, 0, r * 0.38f, p);
                    c.restore();
                    break;
                case "host":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx, cy - r * 0.30f, r * 0.58f, p);
                    c.drawLine(cx, cy - r * 0.62f, cx, cy + r * 0.02f, p);
                    c.drawLine(cx - r * 0.24f, cy - r * 0.42f, cx + r * 0.24f, cy - r * 0.42f, p);
                    path.moveTo(cx - r * 0.75f, cy + r * 0.55f);
                    path.cubicTo(cx - r * 0.35f, cy + r * 0.95f, cx + r * 0.35f, cy + r * 0.95f,
                            cx + r * 0.75f, cy + r * 0.55f);
                    c.drawPath(path, p);
                    c.drawLine(cx, cy + r * 0.55f, cx, cy + r * 0.92f, p);
                    break;
                case "spring":
                    p.setStyle(Paint.Style.STROKE);
                    for (int i = 0; i < 3; i++) {
                        float wy = cy - r * 0.35f + i * r * 0.48f;
                        Path wave = new Path();
                        wave.moveTo(cx - r * 0.95f, wy);
                        wave.cubicTo(cx - r * 0.55f, wy - r * 0.34f, cx - r * 0.20f, wy + r * 0.34f,
                                cx + r * 0.15f, wy);
                        wave.cubicTo(cx + r * 0.45f, wy - r * 0.30f, cx + r * 0.70f, wy + r * 0.22f,
                                cx + r * 0.95f, wy);
                        c.drawPath(wave, p);
                    }
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx, cy - r * 0.82f, r * 0.13f, p);
                    break;
                case "rosary":
                    p.setStyle(Paint.Style.FILL);
                    for (int i = 0; i < 14; i++) {
                        double a = i * 2 * Math.PI / 14;
                        c.drawCircle(cx + (float) Math.cos(a) * r * 0.72f,
                                cy - r * 0.18f + (float) Math.sin(a) * r * 0.72f, r * 0.10f, p);
                    }
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx, cy + r * 0.54f, cx, cy + r, p);
                    c.drawLine(cx - r * 0.24f, cy + r * 0.72f, cx + r * 0.24f, cy + r * 0.72f, p);
                    break;
                case "scapular": case "tilma":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - r * 0.55f, cy - r * 0.85f);
                    path.lineTo(cx + r * 0.55f, cy - r * 0.85f);
                    path.lineTo(cx + r * 0.72f, cy + r * 0.85f);
                    path.cubicTo(cx + r * 0.30f, cy + r * 0.62f, cx - r * 0.30f, cy + r * 0.62f,
                            cx - r * 0.72f, cy + r * 0.85f);
                    path.close();
                    c.drawPath(path, p);
                    if (sym.equals("scapular")) {
                        c.drawLine(cx, cy - r * 0.35f, cx, cy + r * 0.35f, p);
                        c.drawLine(cx - r * 0.26f, cy - r * 0.12f, cx + r * 0.26f, cy - r * 0.12f, p);
                    } else {
                        p.setStyle(Paint.Style.FILL);
                        c.drawCircle(cx, cy - r * 0.05f, r * 0.13f, p);
                        c.drawCircle(cx - r * 0.38f, cy + r * 0.30f, r * 0.09f, p);
                        c.drawCircle(cx + r * 0.38f, cy + r * 0.30f, r * 0.09f, p);
                    }
                    break;
                case "medal":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawOval(new RectF(cx - r * 0.62f, cy - r * 0.95f, cx + r * 0.62f, cy + r * 0.95f), p);
                    c.drawOval(new RectF(cx - r * 0.46f, cy - r * 0.78f, cx + r * 0.46f, cy + r * 0.78f), p);
                    c.drawLine(cx, cy - r * 0.45f, cx, cy + r * 0.45f, p);
                    c.drawLine(cx - r * 0.28f, cy - r * 0.18f, cx + r * 0.28f, cy - r * 0.18f, p);
                    break;
                case "hive":
                    p.setStyle(Paint.Style.STROKE);
                    for (int i = 0; i < 4; i++) {
                        float wy = cy - r * 0.72f + i * r * 0.44f;
                        float half = r * (0.42f + i * 0.16f);
                        if (i == 3) half = r * 0.72f;
                        c.drawArc(new RectF(cx - half, wy - r * 0.24f, cx + half, wy + r * 0.24f),
                                0, 180, false, p);
                        c.drawLine(cx - half, wy, cx + half, wy, p);
                    }
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx + r * 0.78f, cy - r * 0.72f, r * 0.11f, p);
                    break;
                case "cloak":
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - r * 0.15f, cy - r * 0.90f);
                    path.cubicTo(cx - r * 0.95f, cy - r * 0.45f, cx - r * 0.85f, cy + r * 0.55f,
                            cx - r * 0.95f, cy + r * 0.90f);
                    path.cubicTo(cx - r * 0.35f, cy + r * 0.62f, cx + r * 0.10f, cy + r * 0.78f,
                            cx + r * 0.45f, cy + r * 0.90f);
                    path.cubicTo(cx + r * 0.30f, cy + r * 0.10f, cx + r * 0.45f, cy - r * 0.55f,
                            cx + r * 0.55f, cy - r * 0.90f);
                    path.close();
                    c.drawPath(path, p);
                    c.drawLine(cx - r * 0.15f, cy - r * 0.90f, cx + r * 0.55f, cy - r * 0.90f, p);
                    break;
                case "clover":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx, cy - r * 0.48f, r * 0.40f, p);
                    c.drawCircle(cx - r * 0.44f, cy + r * 0.12f, r * 0.40f, p);
                    c.drawCircle(cx + r * 0.44f, cy + r * 0.12f, r * 0.40f, p);
                    c.drawLine(cx, cy + r * 0.30f, cx - r * 0.18f, cy + r, p);
                    break;
                case "chain":
                    p.setStyle(Paint.Style.STROKE);
                    c.save();
                    c.translate(cx - r * 0.42f, cy - r * 0.30f); c.rotate(38);
                    c.drawRoundRect(new RectF(-r * 0.55f, -r * 0.30f, r * 0.55f, r * 0.30f),
                            r * 0.30f, r * 0.30f, p);
                    c.restore();
                    c.save();
                    c.translate(cx + r * 0.42f, cy + r * 0.34f); c.rotate(38);
                    c.drawRoundRect(new RectF(-r * 0.55f, -r * 0.30f, r * 0.55f, r * 0.30f),
                            r * 0.30f, r * 0.30f, p);
                    c.restore();
                    break;
                case "broom":
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx + r * 0.55f, cy - r, cx - r * 0.05f, cy + r * 0.25f, p);
                    for (int i = -2; i <= 2; i++)
                        c.drawLine(cx - r * 0.05f, cy + r * 0.25f,
                                cx - r * 0.05f + i * r * 0.30f, cy + r * 0.95f, p);
                    c.drawLine(cx - r * 0.42f, cy + r * 0.62f, cx + r * 0.34f, cy + r * 0.62f, p);
                    break;
                default: // estrela genérica
                    drawSymbol(c, "star", cx, cy, r, color);
                    break;
            }
            p.setStyle(Paint.Style.FILL);
            p.setAlpha(255);
        }
    }

    // ================= tabuleiro =================

    class Board extends View {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        ArrayList<Piece> pieces = new ArrayList<>();
        final ArrayList<Piece> history = new ArrayList<>();
        final ArrayList<Particle> particles = new ArrayList<>();
        final ArrayList<Ring> rings = new ArrayList<>();
        final ArrayList<FloatText> texts = new ArrayList<>();
        int gone = 0, size = 7;
        boolean solvedAll = false, animating = false;
        float shakeMag = 0, flashAlpha = 0, fadeIn = 1;
        int flashColor = 0xffffffff;
        boolean fxRunning = false;
        long lastFx = 0;
        android.animation.ValueAnimator currentAnim;
        Shader vignette;
        final Path bodyPath = new Path(), corePath = new Path(), arrowPath = new Path();
        final float[] tmpPt = new float[2];
        int vignetteW, vignetteH, vignetteColor;
        // pinch zoom + pan (portado do repositório): 1x..3x, âncora no foco
        float zoom = 1f, panX = 0f, panY = 0f, lastX, lastY, downX, downY;
        boolean dragged = false, multiTouch = false;
        final ScaleGestureDetector scaleDetector;

        Board(Activity a) {
            super(a);
            scaleDetector = new ScaleGestureDetector(a,
                    new ScaleGestureDetector.SimpleOnScaleGestureListener() {
                @Override public boolean onScale(ScaleGestureDetector detector) {
                    float old = zoom;
                    float next = Math.max(1f, Math.min(3f,
                            zoom * detector.getScaleFactor()));
                    float cx = getWidth() / 2f, cy = getHeight() / 2f;
                    float fx = detector.getFocusX(), fy = detector.getFocusY();
                    panX = fx - cx - (fx - cx - panX) * next / old;
                    panY = fy - cy - (fy - cy - panY) * next / old;
                    zoom = next;
                    clampPan();
                    invalidate();
                    return true;
                }
                @Override public void onScaleEnd(ScaleGestureDetector detector) {
                    // fechar a pinça até ~1x volta à vista inteira, sem pan preso
                    if (zoom <= 1.02f) { zoom = 1f; panX = 0f; panY = 0f; }
                    clampPan();
                    invalidate();
                }
            });
        }

        /** Pan limitado ao excesso do zoom: em 1x é sempre zero. */
        void clampPan() {
            float maxX = (zoom - 1f) * getWidth() / 2f;
            float maxY = (zoom - 1f) * getHeight() / 2f;
            panX = Math.max(-maxX, Math.min(maxX, panX));
            panY = Math.max(-maxY, Math.min(maxY, panY));
        }

        void setStage(int level) {
            if (currentAnim != null) currentAnim.cancel();
            GenResult g = generateLevel(level);
            size = g.size;
            pieces = g.pieces;
            gone = 0; solvedAll = false; animating = false;
            zoom = 1f; panX = 0f; panY = 0f;
            dragged = false; multiTouch = false;
            history.clear();
            particles.clear(); rings.clear(); texts.clear();
            shakeMag = 0; flashAlpha = 0;
            fadeIn = reducedMotion() ? 1 : 0;
            invalidate();
            ensureFx();
        }

        float unit() { return Math.min(getWidth(), getHeight()) / (size + 0.9f); }
        float originX() { return (getWidth() - unit() * (size - 1)) / 2f; }
        float originY() { return (getHeight() - unit() * (size - 1)) / 2f; }
        float px(float cellX) { return originX() + cellX * unit(); }
        float py(float cellY) { return originY() + cellY * unit(); }

        // ---------- trajetória cobra: cauda -> cabeça -> raio de saída ----------
        ArrayList<float[]> trajectory(Piece piece) {
            if (piece.traj != null) return piece.traj;
            ArrayList<float[]> pts = new ArrayList<>();
            for (int[] cell : piece.cells) pts.add(new float[]{cell[0], cell[1]});
            int steps = size + piece.cells.size() + 3;
            for (int i = 1; i <= steps; i++)
                pts.add(new float[]{piece.headX() + piece.dirX * i, piece.headY() + piece.dirY * i});
            piece.traj = pts;
            return pts;
        }

        /** Ponto da trajetória a uma distância de arco (segmentos unitários). */
        float[] pointAt(ArrayList<float[]> pts, float arc) {
            if (arc <= 0) {
                float[] a = pts.get(0), b = pts.get(1);
                return new float[]{a[0] + (a[0] - b[0]) * -arc, a[1] + (a[1] - b[1]) * -arc};
            }
            int last = pts.size() - 1;
            if (arc >= last) {
                float[] a = pts.get(last), b = pts.get(last - 1);
                float over = arc - last;
                return new float[]{a[0] + (a[0] - b[0]) * over, a[1] + (a[1] - b[1]) * over};
            }
            int i = (int) arc;
            float f = arc - i;
            float[] a = pts.get(i), b = pts.get(i + 1);
            return new float[]{a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f};
        }

        float[] tangentAt(ArrayList<float[]> pts, float arc) {
            int i = Math.max(0, Math.min(pts.size() - 2, (int) Math.floor(arc)));
            float[] a = pts.get(i), b = pts.get(i + 1);
            return new float[]{b[0] - a[0], b[1] - a[1]};
        }

        // ---------- desenho ----------
        @Override protected void onDraw(Canvas c) {
            super.onDraw(c);
            float u = unit(), x0 = originX(), y0 = originY();
            c.save();
            // tremida em coordenadas de tela (não amplifica com o zoom);
            // painel, grade, peças e efeitos vivem no mundo do tabuleiro,
            // sob pan + zoom. Flash/vinheta ficam fora, em tela cheia.
            if (shakeMag > 0.1f)
                c.translate((float) (Math.random() * 2 - 1) * shakeMag,
                        (float) (Math.random() * 2 - 1) * shakeMag);
            c.translate(panX, panY);
            c.scale(zoom, zoom, getWidth() / 2f, getHeight() / 2f);

            // painel
            float pad = u * 0.72f;
            RectF panel = new RectF(x0 - pad, y0 - pad,
                    x0 + (size - 1) * u + pad, y0 + (size - 1) * u + pad);
            p.setStyle(Paint.Style.FILL);
            p.setColor(0xff0a1424);
            p.setAlpha((int) (255 * fadeIn));
            c.drawRoundRect(panel, dp(18), dp(18), p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(dp(1));
            p.setColor(0xff22344f);
            c.drawRoundRect(panel, dp(18), dp(18), p);

            // grade: linhas fracas + pontos bem visíveis
            p.setColor(0xff93a4bb);
            p.setAlpha((int) (34 * fadeIn));
            p.setStrokeWidth(Math.max(1f, dp(0.7f)));
            for (int i = 0; i < size; i++) {
                c.drawLine(x0 + i * u, y0, x0 + i * u, y0 + (size - 1) * u, p);
                c.drawLine(x0, y0 + i * u, x0 + (size - 1) * u, y0 + i * u, p);
            }
            p.setStyle(Paint.Style.FILL);
            float dotR = Math.max(dp(1.9f), u * 0.062f);
            for (int x = 0; x < size; x++)
                for (int y = 0; y < size; y++) {
                    p.setColor(0xffa9c2dc);
                    p.setAlpha((int) (140 * fadeIn));
                    c.drawCircle(x0 + x * u, y0 + y * u, dotR, p);
                    p.setColor(0xffe6f0fa);
                    p.setAlpha((int) (170 * fadeIn));
                    c.drawCircle(x0 + x * u, y0 + y * u, dotR * 0.42f, p);
                }
            p.setAlpha(255);

            for (Piece piece : pieces) {
                if (piece.out && piece.alpha <= 0) continue;
                drawPiece(c, piece, u);
            }

            // anéis de choque
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.ROUND);
            for (Ring r : rings) {
                p.setColor(r.color);
                p.setAlpha((int) (210 * Math.max(0, Math.min(1, r.life))));
                p.setStrokeWidth(r.width);
                c.drawCircle(r.x, r.y, r.r, p);
            }
            // partículas
            for (Particle pt : particles) {
                p.setColor(pt.color);
                p.setAlpha((int) (255 * Math.max(0, Math.min(1, pt.life))));
                if (pt.shape == 1) {
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(pt.size * 0.55f);
                    c.drawLine(pt.x, pt.y, pt.x - pt.vx * 2.4f, pt.y - pt.vy * 2.4f, p);
                } else if (pt.shape == 2) {
                    p.setStyle(Paint.Style.FILL);
                    c.save();
                    c.translate(pt.x, pt.y);
                    c.rotate(pt.angle);
                    c.drawRect(-pt.size, -pt.size * 0.55f, pt.size, pt.size * 0.55f, p);
                    c.restore();
                } else {
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(pt.x, pt.y, pt.size, p);
                }
            }
            // textos flutuantes
            p.setStyle(Paint.Style.FILL);
            p.setTextAlign(Paint.Align.CENTER);
            p.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
            for (FloatText t : texts) {
                p.setColor(t.color);
                p.setAlpha((int) (255 * Math.max(0, Math.min(1, t.life))));
                p.setTextSize(t.textSize);
                p.setShadowLayer(dp(5), 0, dp(1), 0xcc000000);
                c.drawText(t.text, t.x, t.y, p);
            }
            p.setShadowLayer(0, 0, 0, 0);
            p.setAlpha(255);
            c.restore();

            // flash de impacto + vinheta
            if (flashAlpha > 0.01f) {
                p.setStyle(Paint.Style.FILL);
                p.setColor(flashColor);
                p.setAlpha((int) (90 * flashAlpha));
                c.drawRect(0, 0, getWidth(), getHeight(), p);
                if (vignette == null || vignetteW != getWidth() || vignetteH != getHeight()
                        || vignetteColor != flashColor) {
                    vignetteW = getWidth(); vignetteH = getHeight(); vignetteColor = flashColor;
                    vignette = new RadialGradient(getWidth() / 2f, getHeight() / 2f,
                            Math.max(getWidth(), getHeight()) * 0.72f,
                            new int[]{0x00000000, flashColor},
                            new float[]{0.55f, 1f}, Shader.TileMode.CLAMP);
                }
                p.setShader(vignette);
                p.setAlpha((int) (200 * flashAlpha));
                c.drawRect(0, 0, getWidth(), getHeight(), p);
                p.setShader(null);
                p.setAlpha(255);
            }
        }

        int mixWhite(int color, float f) {
            int r = (color >> 16) & 0xff, g = (color >> 8) & 0xff, b = color & 0xff;
            r += (int) ((255 - r) * f); g += (int) ((255 - g) * f); b += (int) ((255 - b) * f);
            return 0xff000000 | (r << 16) | (g << 8) | b;
        }

        void pointAtInto(ArrayList<float[]> pts, float arc, float[] out) {
            if (arc <= 0) {
                float[] a = pts.get(0), b = pts.get(1);
                out[0] = a[0] + (a[0] - b[0]) * -arc;
                out[1] = a[1] + (a[1] - b[1]) * -arc;
                return;
            }
            int last = pts.size() - 1;
            if (arc >= last) {
                float[] a = pts.get(last), b = pts.get(last - 1);
                float over = arc - last;
                out[0] = a[0] + (a[0] - b[0]) * over;
                out[1] = a[1] + (a[1] - b[1]) * over;
                return;
            }
            int i = (int) arc;
            float f = arc - i;
            float[] a = pts.get(i), b = pts.get(i + 1);
            out[0] = a[0] + (b[0] - a[0]) * f;
            out[1] = a[1] + (b[1] - a[1]) * f;
        }

        /** Amostra a trajetória a cada ~0.2 célula: curva suave na saída/batida. */
        void sampledPath(Path path, ArrayList<float[]> pts, float from, float to,
                         float shakeOffX, float shakeOffY) {
            path.reset();
            boolean first = true;
            for (float arc = from; arc <= to + 0.001f; arc += 0.2f) {
                pointAtInto(pts, Math.min(arc, to), tmpPt);
                float X = px(tmpPt[0]) + shakeOffX, Y = py(tmpPt[1]) + shakeOffY;
                if (first) { path.moveTo(X, Y); first = false; }
                else path.lineTo(X, Y);
            }
            pointAtInto(pts, to, tmpPt);
            path.lineTo(px(tmpPt[0]) + shakeOffX, py(tmpPt[1]) + shakeOffY);
        }

        void drawPiece(Canvas c, Piece piece, float u) {
            ArrayList<float[]> pts = trajectory(piece);
            int n = piece.cells.size();
            float from = piece.travel, to = piece.travel + n - 1;
            float shakeOff = piece.shake > 0
                    ? (float) Math.sin(System.currentTimeMillis() / 22.0) * dp(2.6f) * piece.shake : 0;
            float sox = piece.dirY != 0 ? shakeOff : 0;
            float soy = piece.dirX != 0 ? shakeOff : 0;
            float alpha = Math.max(0, Math.min(1, piece.alpha)) * fadeIn;
            int bodyColor = piece.flash > 0 ? mixWhite(piece.color, piece.flash * 0.85f) : piece.color;
            float w = u * 0.30f;

            // guia da dica: linha tracejada da cabeça até a borda
            if (piece.guide > 0) {
                float[] head = pointAt(pts, to);
                p.setStyle(Paint.Style.STROKE);
                p.setColor(0xffffffff);
                p.setAlpha((int) (170 * piece.guide));
                p.setStrokeWidth(dp(1.8f));
                p.setPathEffect(new DashPathEffect(new float[]{dp(6), dp(7)}, 0));
                c.drawLine(px(head[0]), py(head[1]),
                        px(head[0] + piece.dirX * size), py(head[1] + piece.dirY * size), p);
                p.setPathEffect(null);
            }

            sampledPath(bodyPath, pts, from, to, sox, soy);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            // brilho
            p.setColor(bodyColor);
            p.setAlpha((int) (52 * alpha));
            p.setStrokeWidth(w * 2.0f);
            c.drawPath(bodyPath, p);
            // corpo
            p.setAlpha((int) (255 * alpha));
            p.setStrokeWidth(w);
            if (piece.flash > 0.05f) p.setShadowLayer(dp(9), 0, 0, bodyColor);
            c.drawPath(bodyPath, p);
            p.setShadowLayer(0, 0, 0, 0);
            // núcleo claro fino
            if (to - from > 0.3f) {
                sampledPath(corePath, pts, from, to - 0.20f, sox, soy);
                p.setColor(0xffffffff);
                p.setAlpha((int) (135 * alpha));
                p.setStrokeWidth(Math.max(dp(1.2f), w * 0.32f));
                c.drawPath(corePath, p);
            }
            // ponta de seta proporcional
            float[] head = pointAt(pts, to);
            float[] tan = tangentAt(pts, to);
            float hx = px(head[0]) + sox, hy = py(head[1]) + soy;
            float tipX = hx + tan[0] * u * 0.21f, tipY = hy + tan[1] * u * 0.21f;
            float baseX = hx - tan[0] * u * 0.11f, baseY = hy - tan[1] * u * 0.11f;
            float half = u * 0.215f;
            Path arrow = arrowPath;
            arrow.reset();
            arrow.moveTo(tipX, tipY);
            arrow.lineTo(baseX - tan[1] * half, baseY + tan[0] * half);
            arrow.lineTo(baseX + tan[1] * half, baseY - tan[0] * half);
            arrow.close();
            p.setStyle(Paint.Style.FILL);
            p.setColor(bodyColor);
            p.setAlpha((int) (255 * alpha));
            c.drawPath(arrow, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(w * 0.42f);
            c.drawPath(arrow, p);
            p.setAlpha(255);
        }

        // ---------- toque: tap, pan (1 dedo, com zoom) e pinch zoom ----------
        @Override public boolean onTouchEvent(MotionEvent e) {
            scaleDetector.onTouchEvent(e);
            int action = e.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                downX = lastX = e.getX(); downY = lastY = e.getY();
                dragged = false; multiTouch = false;
                return true;
            }
            if (action == MotionEvent.ACTION_POINTER_DOWN) {
                multiTouch = true; dragged = true;
                return true;
            }
            if (action == MotionEvent.ACTION_MOVE) {
                if (e.getPointerCount() == 1 && !scaleDetector.isInProgress()) {
                    if (!dragged
                            && Math.hypot(e.getX() - downX, e.getY() - downY) > dp(8)) {
                        dragged = true;
                        if (zoom > 1.01f) {
                            panX += e.getX() - downX;
                            panY += e.getY() - downY;
                            clampPan();
                            invalidate();
                        }
                    } else if (dragged && zoom > 1.01f) {
                        panX += e.getX() - lastX;
                        panY += e.getY() - lastY;
                        clampPan();
                        invalidate();
                    }
                }
                lastX = e.getX(); lastY = e.getY();
                return true;
            }
            if (action == MotionEvent.ACTION_POINTER_UP) {
                multiTouch = true; dragged = true;
                // o dedo que fica continua o pan sem salto: reancora nele
                int up = e.getActionIndex();
                for (int i = 0; i < e.getPointerCount(); i++) {
                    if (i == up) continue;
                    downX = lastX = e.getX(i);
                    downY = lastY = e.getY(i);
                    break;
                }
                return true;
            }
            if (action == MotionEvent.ACTION_CANCEL) {
                dragged = false; multiTouch = false;
                return true;
            }
            if (action == MotionEvent.ACTION_UP) {
                if (!dragged && !multiTouch && !scaleDetector.isInProgress()
                        && !animating) {
                    // desfaz pan+zoom para achar a célula tocada
                    float cx = getWidth() / 2f, cy = getHeight() / 2f;
                    float tx = (e.getX() - panX - cx) / zoom + cx;
                    float ty = (e.getY() - panY - cy) / zoom + cy;
                    float u = unit();
                    float px = (tx - originX()) / u, py = (ty - originY()) / u;
                    Piece hit = null;
                    float best = 0.52f;
                    for (Piece piece : pieces) {
                        if (piece.out) continue;
                        float d = distToPiece(px, py, piece);
                        if (d < best) { best = d; hit = piece; }
                    }
                    if (hit != null) tap(hit);
                }
                dragged = false; multiTouch = false;
                return true;
            }
            return true;
        }

        float distToPiece(float x, float y, Piece piece) {
            float best = 1e9f;
            for (int i = 0; i + 1 < piece.cells.size(); i++) {
                int[] a = piece.cells.get(i), b = piece.cells.get(i + 1);
                float dx = b[0] - a[0], dy = b[1] - a[1];
                float t = Math.max(0, Math.min(1,
                        ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
                best = Math.min(best, (float) Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
            }
            return best;
        }

        /** Bloqueador mais próximo no raio: {índice, distância em células} ou null. */
        int[] nearestBlocker(Piece piece) {
            int[] owner = new int[size * size];
            java.util.Arrays.fill(owner, -1);
            for (int i = 0; i < pieces.size(); i++) {
                Piece q = pieces.get(i);
                if (q.out) continue;
                for (int[] cell : q.cells) owner[cell[1] * size + cell[0]] = i;
            }
            int self = pieces.indexOf(piece);
            int x = piece.headX(), y = piece.headY(), d = 0;
            while (true) {
                x += piece.dirX; y += piece.dirY; d++;
                if (x < 0 || y < 0 || x >= size || y >= size) return null;
                int o = owner[y * size + x];
                if (o >= 0 && o != self) return new int[]{o, d};
            }
        }

        void tap(Piece piece) {
            if (animating || piece.out) return;
            int[] blocker = nearestBlocker(piece);
            moveCount++;
            if (blocker != null) bump(piece, pieces.get(blocker[0]), blocker[1]);
            else exit(piece);
            hud();
        }

        // ---------- saída deslizando como cobra ----------
        void exit(final Piece piece) {
            animating = true;
            history.add(piece);
            combo++;
            bestCombo = Math.max(bestCombo, combo);
            final boolean reduced = reducedMotion();
            final ArrayList<float[]> pts = trajectory(piece);
            final int n = piece.cells.size();
            final float smax = (n - 1) + piece.rayLen + 1.6f; // até a cauda sair da grade
            soundExit(combo);
            if (combo >= 5) buzzPattern(new long[]{0, 30, 35, 55});
            else buzz(18);
            spawnRing(px(piece.headX()), py(piece.headY()), piece.color, dp(2.6f));
            if (combo >= 2)
                spawnText(px(piece.headX()), py(piece.headY()) - unit() * 0.55f,
                        "COMBO \u00d7" + combo, mixWhite(piece.color, 0.35f),
                        dp(Math.min(30, 19 + combo * 1.6f)));
            if (!reduced) {
                shakeMag = Math.max(shakeMag, dp(Math.min(5, 1.4f + combo * 0.35f)));
                if (combo >= 5) triggerFlash(piece.color, 0.30f);
            }
            long duration = reduced ? 90
                    : Math.max(400, Math.min(820, (long) (smax * 58)));
            animateValue(duration, k -> {
                float e = (float) Math.pow(k, 1.45);
                piece.travel = smax * e;
                piece.alpha = 1 - Math.max(0, k - 0.60f) / 0.40f;
                if (!reduced && k < 0.85f) {
                    float[] head = pointAt(pts, piece.travel + n - 1);
                    float[] tan = tangentAt(pts, piece.travel + n - 1);
                    if (head[0] > -1 && head[0] < size && head[1] > -1 && head[1] < size)
                    spawnSparks(px(head[0]), py(head[1]), piece.color, 2,
                            -tan[0] * dp(1.6f), -tan[1] * dp(1.6f), dp(2.2f));
                }
                invalidate();
                if (k >= 1) {
                    piece.out = true;
                    piece.alpha = 0;
                    piece.travel = 0;
                    animating = false;
                    gone++;
                    burst(px(piece.headX()), py(piece.headY()), piece.color,
                            reduced ? 6 : 22);
                    hud();
                    if (gone == pieces.size()) {
                        solvedAll = true;
                        celebrate();
                        solved();
                    } else {
                        msgLabel.setText(combo >= 4
                                ? "Combo \u00d7" + combo + "! Continue na sequência."
                                : "Boa. Continue liberando.");
                    }
                }
            });
        }

        // ---------- batida: avança, bate no bloqueador e volta ----------
        void bump(final Piece piece, final Piece blocker, int distCells) {
            animating = true;
            final boolean reduced = reducedMotion();
            final float smax = Math.max(0.18f, distCells - 0.35f);
            final boolean[] impacted = {false};
            final int token = loadToken;
            long duration = reduced ? 200 : 660;
            animateValue(duration, k -> {
                if (token != loadToken) return;
                if (k < 0.42f) {
                    float t = k / 0.42f;
                    piece.travel = smax * t * t * (0.55f + 0.45f * t);
                } else {
                    if (!impacted[0]) {
                        impacted[0] = true;
                        combo = 0;
                        hearts--;
                        blocker.flash = 1;
                        piece.shake = 1;
                        float ix = px(piece.headX() + piece.dirX * (smax + 0.22f));
                        float iy = py(piece.headY() + piece.dirY * (smax + 0.22f));
                        burst(ix, iy, 0xffffd166, reduced ? 4 : 26);
                        spawnSparks(ix, iy, piece.color, reduced ? 0 : 14,
                                -piece.dirX * dp(2.5f), -piece.dirY * dp(2.5f), dp(4.5f));
                        spawnRing(ix, iy, 0xffffffff, dp(4.2f));
                        spawnText(ix, iy - unit() * 0.6f, "-1 \u2665", 0xfffb7185, dp(22));
                        if (!reduced) {
                            shakeMag = Math.max(shakeMag, dp(7));
                            triggerFlash(0xfff43f5e, 0.42f);
                        }
                        soundBump();
                        buzzPattern(new long[]{0, 75, 45, 95});
                        msgLabel.setText(hearts > 0
                                ? "Bateu! Quem segura essa seta está piscando. \u22121 coração."
                                : "Sem corações — a fase recomeça.");
                        hud();
                    }
                    float t = (k - 0.42f) / 0.58f;
                    float c1 = 1.70158f, c3 = c1 + 1;
                    float u = t - 1;
                    float easeOutBack = 1 + c3 * u * u * u + c1 * u * u;
                    piece.travel = Math.max(-0.35f, smax * (1 - easeOutBack));
                    piece.shake = Math.max(0, 1 - t * 1.6f);
                    blocker.flash = Math.max(0, 1 - t * 1.25f);
                }
                invalidate();
                if (k >= 1) {
                    piece.travel = 0;
                    piece.shake = 0;
                    blocker.flash = 0;
                    if (hearts <= 0) {
                        // trava toques até o reinício
                        handler.postDelayed(() -> { if (token == loadToken) load(stage); }, 800);
                    } else {
                        animating = false;
                    }
                    invalidate();
                    hud();
                }
            });
        }

        // ---------- efeitos ----------
        void triggerFlash(int color, float alpha) {
            flashColor = color;
            flashAlpha = Math.max(flashAlpha, alpha);
            ensureFx();
        }

        void spawnRing(float x, float y, int color, float vr) {
            Ring r = new Ring();
            r.x = x; r.y = y; r.r = dp(4); r.vr = vr;
            r.life = 1; r.decay = 0.045f; r.width = dp(2); r.color = color;
            rings.add(r);
            ensureFx();
        }

        void spawnText(float x, float y, String text, int color, float textSize) {
            FloatText t = new FloatText();
            t.x = x; t.y = y; t.vy = -dp(1.15f);
            t.life = 1; t.decay = 0.016f;
            t.text = text; t.color = color; t.textSize = textSize;
            texts.add(t);
            ensureFx();
        }

        void spawnSparks(float x, float y, int color, int count,
                         float baseVx, float baseVy, float spread) {
            for (int i = 0; i < count; i++) {
                Particle pt = new Particle();
                pt.x = x; pt.y = y;
                pt.vx = baseVx + (float) (Math.random() - .5) * spread;
                pt.vy = baseVy + (float) (Math.random() - .5) * spread;
                pt.life = 0.75f + (float) Math.random() * 0.35f;
                pt.decay = 0.045f;
                pt.size = dp(1.6f) + (float) Math.random() * dp(1.6f);
                pt.grav = dp(0.05f); pt.drag = 0.94f;
                pt.color = Math.random() < 0.3 ? 0xffffffff : color;
                pt.shape = 1;
                particles.add(pt);
            }
            trimParticles();
            ensureFx();
        }

        void burst(float x, float y, int color, int count) {
            spawnRing(x, y, color, dp(3.4f));
            for (int i = 0; i < count; i++) {
                double ang = Math.random() * Math.PI * 2;
                float speed = dp(1.2f) + (float) Math.random() * dp(4.6f);
                Particle pt = new Particle();
                pt.x = x; pt.y = y;
                pt.vx = (float) Math.cos(ang) * speed;
                pt.vy = (float) Math.sin(ang) * speed - dp(0.8f);
                pt.life = 0.8f + (float) Math.random() * 0.4f;
                pt.decay = 0.026f;
                pt.size = dp(1.8f) + (float) Math.random() * dp(2.4f);
                pt.grav = dp(0.11f); pt.drag = 0.965f;
                pt.color = Math.random() < 0.25 ? 0xffffffff : color;
                pt.shape = Math.random() < 0.45 ? 1 : 0;
                particles.add(pt);
            }
            trimParticles();
            ensureFx();
        }

        void trimParticles() {
            while (particles.size() > 420) particles.remove(0);
        }

        void celebrate() {
            final boolean reduced = reducedMotion();
            final int token = loadToken;
            // volta à vista inteira: confete, texto e carta nascem em
            // coordenadas de tela e não podem ficar sob pan/zoom
            if (zoom != 1f || panX != 0f || panY != 0f) {
                if (reduced) {
                    zoom = 1f; panX = 0f; panY = 0f;
                } else {
                    final float z0 = zoom, px0 = panX, py0 = panY;
                    animateValue(450, k -> {
                        float e = 1f - (1f - k) * (1f - k);
                        zoom = z0 + (1f - z0) * e;
                        panX = px0 * (1f - e);
                        panY = py0 * (1f - e);
                        invalidate();
                    });
                }
            }
            soundWin();
            buzzPattern(new long[]{0, 55, 60, 55, 60, 150});
            spawnText(getWidth() / 2f, getHeight() * 0.42f, "FASE LIMPA!",
                    0xfff4f7fb, dp(34));
            spawnRing(getWidth() / 2f, getHeight() / 2f, 0xffffffff, dp(7));
            if (reduced) { triggerFlash(0xffffffff, 0.15f); return; }
            triggerFlash(0xffffffff, 0.55f);
            shakeMag = Math.max(shakeMag, dp(6));
            for (int i = 0; i < 140; i++) {
                Particle pt = new Particle();
                pt.x = (float) Math.random() * getWidth();
                pt.y = -dp(10) - (float) Math.random() * getHeight() * 0.35f;
                pt.vx = (float) (Math.random() - .5) * dp(1.6f);
                pt.vy = dp(2.2f) + (float) Math.random() * dp(3);
                pt.life = 1.5f; pt.decay = 0.008f;
                pt.size = dp(2.6f) + (float) Math.random() * dp(2.6f);
                pt.grav = dp(0.035f); pt.drag = 0.995f;
                pt.angle = (float) (Math.random() * 360);
                pt.va = (float) (Math.random() - .5) * 14;
                pt.color = COLORS[i % 8];
                pt.shape = 2;
                particles.add(pt);
            }
            trimParticles();
            ensureFx();
            for (int wave = 0; wave < 3; wave++) {
                handler.postDelayed(() -> {
                    if (token != loadToken || pieces.isEmpty()) return;
                    for (int i = 0; i < 4; i++) {
                        Piece q = pieces.get((int) (Math.random() * pieces.size()));
                        burst(px(q.headX()), py(q.headY()), q.color, 16);
                    }
                }, 160L + wave * 220L);
            }
        }

        void ensureFx() {
            if (fxRunning) return;
            fxRunning = true;
            lastFx = System.currentTimeMillis();
            handler.post(fxTick);
        }

        final Runnable fxTick = new Runnable() {
            public void run() {
                long now = System.currentTimeMillis();
                float dt = Math.min(3f, Math.max(0.2f, (now - lastFx) / 16.666f));
                lastFx = now;
                for (int i = particles.size() - 1; i >= 0; i--) {
                    Particle pt = particles.get(i);
                    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
                    pt.vy += pt.grav * dt;
                    float drag = (float) Math.pow(pt.drag, dt);
                    pt.vx *= drag; pt.vy *= drag;
                    pt.angle += pt.va * dt;
                    pt.life -= pt.decay * dt;
                    if (pt.life <= 0) particles.remove(i);
                }
                for (int i = rings.size() - 1; i >= 0; i--) {
                    Ring r = rings.get(i);
                    r.r += r.vr * dt;
                    r.life -= r.decay * dt;
                    if (r.life <= 0) rings.remove(i);
                }
                for (int i = texts.size() - 1; i >= 0; i--) {
                    FloatText t = texts.get(i);
                    t.y += t.vy * dt;
                    t.vy *= (float) Math.pow(0.96, dt);
                    t.life -= t.decay * dt;
                    if (t.life <= 0) texts.remove(i);
                }
                shakeMag *= (float) Math.pow(0.80, dt);
                if (shakeMag < 0.15f) shakeMag = 0;
                flashAlpha *= (float) Math.pow(0.86, dt);
                if (flashAlpha < 0.01f) flashAlpha = 0;
                if (fadeIn < 1) fadeIn = Math.min(1, fadeIn + 0.055f * dt);
                invalidate();
                if (!particles.isEmpty() || !rings.isEmpty() || !texts.isEmpty()
                        || shakeMag > 0 || flashAlpha > 0 || fadeIn < 1) {
                    handler.postDelayed(this, 16);
                } else {
                    fxRunning = false;
                }
            }
        };

        // ---------- dica / desfazer ----------
        void hint() {
            if (animating) return;
            for (final Piece piece : pieces) {
                if (!piece.out && nearestBlocker(piece) == null) {
                    hints++;
                    piece.flash = 1;
                    piece.guide = 1;
                    soundHint();
                    spawnRing(px(piece.headX()), py(piece.headY()), 0xffffffff, dp(2.2f));
                    msgLabel.setText("Dica: a seta acesa tem a linha de saída livre. (−90 pts)");
                    animateValue(1150, k -> {
                        piece.flash = Math.max(0, 1 - k);
                        piece.guide = Math.max(0, 1 - k);
                        invalidate();
                    });
                    return;
                }
            }
            msgLabel.setText("Nenhuma seta livre agora — desfaça um movimento.");
        }

        void undo() {
            if (animating) return;
            if (history.isEmpty()) { msgLabel.setText("Nada para desfazer."); return; }
            Piece piece = history.remove(history.size() - 1);
            undos++; combo = 0;
            piece.out = false; piece.travel = 0; piece.alpha = 1;
            piece.flash = 0; piece.guide = 0; piece.shake = 0;
            if (gone > 0) gone--;
            solvedAll = false;
            nextBtn.setAlpha(0.35f);
            msgLabel.setText("Movimento desfeito. (−50 pts)");
            invalidate(); hud();
        }

        interface AnimStep { void step(float k); }

        void animateValue(long duration, final AnimStep step) {
            final int token = loadToken;
            android.animation.ValueAnimator v = android.animation.ValueAnimator.ofFloat(0f, 1f);
            v.setDuration(duration);
            v.setInterpolator(new android.view.animation.LinearInterpolator());
            v.addUpdateListener(x -> {
                if (token != loadToken) return;
                step.step((float) x.getAnimatedValue());
            });
            currentAnim = v;
            v.start();
        }
    }
}
