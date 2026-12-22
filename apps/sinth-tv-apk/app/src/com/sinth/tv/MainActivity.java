package com.sinth.tv;
import android.app.Activity; import android.content.*; import android.graphics.*; import android.os.Bundle;
import android.view.*; import android.webkit.*; import android.widget.*;
import org.json.*; import java.io.*; import java.util.*;

public class MainActivity extends Activity {
  static class Ch{int num;String slug,name,cat,lab,desc,kind,url,yt;}
  List<Ch> all=new ArrayList<>(); List<Ch> shown=new ArrayList<>();
  SharedPreferences prefs; LinearLayout root,listBox,chipBox; EditText search; TextView title,sub;
  WebView player; FrameLayout playerWrap; TextView overlay; Ch current; String filter="Todos"; boolean favOnly=false;
  int dp(float v){return (int)(v*getResources().getDisplayMetrics().density);}
  protected void onCreate(Bundle b){super.onCreate(b);prefs=getSharedPreferences("sinth",MODE_PRIVATE);load();
    root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(Color.BLACK);root.setPadding(dp(28),dp(20),dp(28),dp(16));
    LinearLayout head=new LinearLayout(this);head.setOrientation(LinearLayout.HORIZONTAL);head.setGravity(Gravity.CENTER_VERTICAL);
    ImageView logo=new ImageView(this);try{logo.setImageBitmap(BitmapFactory.decodeStream(getAssets().open("logo-symbol.png")));}catch(Exception e){}
    logo.setColorFilter(Color.WHITE);head.addView(logo,new LinearLayout.LayoutParams(dp(46),dp(46)));
    LinearLayout ht=new LinearLayout(this);ht.setOrientation(LinearLayout.VERTICAL);ht.setPadding(dp(14),0,0,0);
    title=tv("sinth tv",30,Color.WHITE,true);sub=tv("One Core. Infinite Directions.  ·  "+all.size()+" canais gratuitos",13,Color.rgb(170,170,170),false);
    ht.addView(title);ht.addView(sub);head.addView(ht);root.addView(head);
    search=new EditText(this);search.setHint("Buscar canal…");search.setTextColor(Color.WHITE);search.setHintTextColor(Color.GRAY);
    search.setBackgroundColor(Color.rgb(28,28,28));search.setPadding(dp(16),dp(10),dp(16),dp(10));search.setSingleLine(true);
    LinearLayout.LayoutParams sp=new LinearLayout.LayoutParams(-1,dp(48));sp.topMargin=dp(16);root.addView(search,sp);
    search.addTextChangedListener(new android.text.TextWatcher(){public void afterTextChanged(android.text.Editable e){render();}
      public void beforeTextChanged(CharSequence s,int a,int c,int d){}public void onTextChanged(CharSequence s,int a,int c,int d){}});
    HorizontalScrollView hsv=new HorizontalScrollView(this);chipBox=new LinearLayout(this);chipBox.setOrientation(LinearLayout.HORIZONTAL);
    hsv.addView(chipBox);LinearLayout.LayoutParams cp=new LinearLayout.LayoutParams(-1,dp(52));cp.topMargin=dp(10);root.addView(hsv,cp);
    buildChips();
    ScrollView sv=new ScrollView(this);listBox=new LinearLayout(this);listBox.setOrientation(LinearLayout.VERTICAL);sv.addView(listBox);
    root.addView(sv,new LinearLayout.LayoutParams(-1,0,1));
    setContentView(root);render();
  }
  TextView tv(String s,float size,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);
    if(bold)t.setTypeface(Typeface.DEFAULT_BOLD);return t;}
  void load(){try{InputStream in=getAssets().open("channels.json");byte[] buf=new byte[in.available()];in.read(buf);
    JSONArray a=new JSONArray(new String(buf,"UTF-8"));
    for(int i=0;i<a.length();i++){JSONObject o=a.getJSONObject(i);Ch c=new Ch();c.num=o.optInt("number");c.slug=o.optString("slug");
      c.name=o.optString("name");c.cat=o.optString("category");c.lab=o.optString("categoryLabel");c.desc=o.optString("description");
      c.kind=o.optString("kind");c.url=o.isNull("streamUrl")?null:o.optString("streamUrl");
      c.yt=o.isNull("youtubeVideoId")?null:o.optString("youtubeVideoId");all.add(c);}}catch(Exception e){}}
  void buildChips(){chipBox.removeAllViews();List<String> cats=new ArrayList<>();cats.add("Todos");cats.add("★ Favoritos");
    for(Ch c:all)if(!cats.contains(c.lab))cats.add(c.lab);
    for(final String cat:cats){Button btn=new Button(this);btn.setText(cat);btn.setAllCaps(false);
      boolean sel=cat.equals(filter)||(favOnly&&cat.startsWith("★"));
      btn.setTextColor(sel?Color.BLACK:Color.WHITE);btn.setBackgroundColor(sel?Color.WHITE:Color.rgb(34,34,34));
      btn.setOnClickListener(v->{if(cat.startsWith("★")){favOnly=true;filter="Todos";}else{favOnly=false;filter=cat;}buildChips();render();});
      LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-2,dp(44));p.rightMargin=dp(8);chipBox.addView(btn,p);}}
  boolean isFav(Ch c){return prefs.getBoolean("fav_"+c.slug,false);}
  void render(){listBox.removeAllViews();shown.clear();String q=search.getText().toString().toLowerCase().trim();
    String last=prefs.getString("last",null);
    if(last!=null&&q.isEmpty()&&filter.equals("Todos")&&!favOnly)for(Ch c:all)if(c.slug.equals(last)){section("Continuar assistindo");row(c);break;}
    String curCat="";
    for(Ch c:all){if(favOnly&&!isFav(c))continue;if(!filter.equals("Todos")&&!c.lab.equals(filter))continue;
      if(!q.isEmpty()&&!(c.name+" "+c.lab).toLowerCase().contains(q))continue;
      shown.add(c);if(!c.lab.equals(curCat)){curCat=c.lab;section(curCat);}row(c);}
    if(shown.isEmpty())listBox.addView(tv("Nenhum canal aqui ainda. Toque na estrela de um canal para favoritar.",15,Color.GRAY,false));}
  void section(String s){TextView t=tv(s,19,Color.WHITE,true);t.setPadding(0,dp(20),0,dp(8));listBox.addView(t);}
  void row(final Ch c){LinearLayout r=new LinearLayout(this);r.setOrientation(LinearLayout.HORIZONTAL);r.setGravity(Gravity.CENTER_VERTICAL);
    r.setBackgroundColor(Color.rgb(20,20,20));r.setPadding(dp(16),dp(12),dp(10),dp(12));r.setFocusable(true);r.setClickable(true);
    TextView n=tv(String.valueOf(c.num),22,Color.rgb(0,191,178),true);n.setWidth(dp(56));r.addView(n);
    LinearLayout mid=new LinearLayout(this);mid.setOrientation(LinearLayout.VERTICAL);
    mid.addView(tv(c.name+(c.kind.equals("youtube")?"  ·  YouTube ao vivo":""),17,Color.WHITE,true));
    mid.addView(tv(c.desc,13,Color.rgb(160,160,160),false));r.addView(mid,new LinearLayout.LayoutParams(0,-2,1));
    Button fav=new Button(this);fav.setText(isFav(c)?"★":"☆");fav.setTextSize(20);fav.setTextColor(Color.WHITE);
    fav.setBackgroundColor(Color.TRANSPARENT);
    fav.setOnClickListener(v->{prefs.edit().putBoolean("fav_"+c.slug,!isFav(c)).apply();render();});r.addView(fav);
    r.setOnClickListener(v->play(c));
    r.setOnFocusChangeListener((v,f)->r.setBackgroundColor(f?Color.rgb(48,48,48):Color.rgb(20,20,20)));
    LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.bottomMargin=dp(6);listBox.addView(r,p);}
  void play(Ch c){current=c;prefs.edit().putString("last",c.slug).apply();
    playerWrap=new FrameLayout(this);playerWrap.setBackgroundColor(Color.BLACK);
    player=new WebView(this);WebSettings ws=player.getSettings();ws.setJavaScriptEnabled(true);ws.setDomStorageEnabled(true);
    ws.setMediaPlaybackRequiresUserGesture(false);player.setWebChromeClient(new WebChromeClient());
    playerWrap.addView(player,new FrameLayout.LayoutParams(-1,-1));
    overlay=tv(c.num+"  "+c.name+"  ·  "+c.lab+"   (Voltar = grade · ↑↓ = canal)",15,Color.WHITE,true);
    overlay.setBackgroundColor(Color.argb(160,0,0,0));overlay.setPadding(dp(16),dp(10),dp(16),dp(10));
    FrameLayout.LayoutParams op=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.START);op.setMargins(dp(20),0,0,dp(20));
    playerWrap.addView(overlay,op);setContentView(playerWrap);
    if(c.kind.equals("youtube")){if(c.yt==null){overlay.setText(c.name+" — live de evento, fora do ar agora. Voltar = grade.");return;}
      player.loadUrl("https://www.youtube.com/embed/"+c.yt+"?autoplay=1&playsinline=1");}
    else{String html="<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'>"
      +"<style>body{margin:0;background:#000}video{width:100vw;height:100vh}</style><video id=v autoplay controls playsinline></video>"
      +"<script src='hls.min.js'></script><script>var v=document.getElementById('v'),u='"+c.url+"';"
      +"if(window.Hls&&Hls.isSupported()){var h=new Hls();h.loadSource(u);h.attachMedia(v);h.on(Hls.Events.MANIFEST_PARSED,function(){v.play()});}"
      +"else{v.src=u;v.play();}</script>";
      player.loadDataWithBaseURL("file:///android_asset/",html,"text/html","UTF-8",null);}
    overlay.postDelayed(()->{if(overlay!=null)overlay.setVisibility(View.GONE);},4500);}
  void closePlayer(){if(player!=null){player.destroy();player=null;}playerWrap=null;current=null;setContentView(root);render();}
  public boolean onKeyDown(int code,KeyEvent e){
    if(playerWrap!=null){if(code==KeyEvent.KEYCODE_BACK){closePlayer();return true;}
      if(code==KeyEvent.KEYCODE_DPAD_UP||code==KeyEvent.KEYCODE_CHANNEL_UP){zap(-1);return true;}
      if(code==KeyEvent.KEYCODE_DPAD_DOWN||code==KeyEvent.KEYCODE_CHANNEL_DOWN){zap(1);return true;}}
    return super.onKeyDown(code,e);}
  void zap(int d){List<Ch> pool=shown.isEmpty()?all:shown;int i=pool.indexOf(current);if(i<0)i=0;
    play(pool.get((i+d+pool.size())%pool.size()));}
  public void onBackPressed(){if(playerWrap!=null)closePlayer();else super.onBackPressed();}
}
