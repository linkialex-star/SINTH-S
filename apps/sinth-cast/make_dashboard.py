#!/usr/bin/env python3
"""Gera preview.html (dashboard Sinth Cast), sinth-cast.m3u e o zip Roku a partir de channels.json."""
import base64, io, json, zipfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).parent
channels = json.loads((ROOT / "channels.json").read_text(encoding="utf-8"))
assert len(channels) == 89, len(channels)

# --- M3U (mesma grade, só HLS https) ---
lines = ["#EXTM3U"]
for ch in channels:
    assert ch["streamUrl"].startswith("https://")
    lines.append(f'#EXTINF:-1 tvg-id="{ch["slug"]}" tvg-chno="{ch["number"]}" group-title="{ch["categoryLabel"]}",{ch["name"]}')
    lines.append(ch["streamUrl"])
m3u = "\n".join(lines) + "\n"
(ROOT / "sinth-cast.m3u").write_text(m3u, encoding="utf-8")
(ROOT / "roku/data/sinth-cast.m3u").write_text(m3u, encoding="utf-8")
(ROOT / "roku/data/channels.json").write_text(json.dumps(channels, ensure_ascii=False, indent=1), encoding="utf-8")

# --- Logomarca oficial: recorte fiel, sem redesenhar/deformar ---
logo_src = Path.home() / "workspace/user/files/108376_10_1zwu.png"
im = Image.open(logo_src).convert("RGB")
gray = im.convert("L")
bbox = gray.point(lambda p: 255 if p < 180 else 0).getbbox()
pad = 24
box = (max(0, bbox[0]-pad), max(0, bbox[1]-pad), min(im.width, bbox[2]+pad), min(im.height, bbox[3]+pad))
lockup = im.crop(box)
lockup.save(ROOT / "roku/images/logo_lockup.png", "PNG", optimize=True)
buf = io.BytesIO(); lockup.save(buf, "PNG", optimize=True)
logo_b64 = base64.b64encode(buf.getvalue()).decode()

html = r"""<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sinth Cast — prévia Roku TV</title>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js"></script>
<style>
*{box-sizing:border-box;margin:0}body{background:#0a0a0a;color:#fff;font-family:-apple-system,'SF Pro Display','Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;flex-direction:column;align-items:center;min-height:100vh;padding:16px}
.note{color:#8e8e93;font-size:13px;margin-bottom:12px;text-align:center;max-width:1100px}
.tv{position:relative;width:min(1360px,97vw);aspect-ratio:16/9;background:#000;border-radius:20px;overflow:hidden;box-shadow:0 40px 100px rgba(0,0,0,.8)}
video{position:absolute;inset:0;width:100%;height:100%;background:#000;display:none}
.app{position:absolute;inset:0;display:grid;grid-template-columns:19% 1fr;background:radial-gradient(110% 130% at 85% -10%,#232326 0%,#000 58%)}
rail{display:flex;flex-direction:column;padding:5.5% 12%;border-right:1px solid rgba(255,255,255,.08);min-height:0}
.logo{background:#fff;border-radius:14px;padding:10px 12px 6px;text-align:center}
.logo img{width:62%;height:auto;display:block;margin:0 auto}
nav{margin-top:9%;display:flex;flex-direction:column;gap:2px;overflow-y:auto;scrollbar-width:none}nav::-webkit-scrollbar{display:none}
.nav{padding:9px 12px;border-radius:10px;color:#c7c7cc;cursor:pointer;font-size:clamp(12px,1.25vw,17px);white-space:nowrap}
.nav small{color:#636366;float:right}
.nav.focus{background:#fff;color:#000;font-weight:650}.nav.focus small{color:#555}
.nav.sec{margin-top:14px;color:#636366;font-size:11px;letter-spacing:.16em;text-transform:uppercase;cursor:default;padding-bottom:2px}
.railfoot{margin-top:auto;color:#636366;font-size:11.5px;line-height:1.5;padding-top:12px}
main{padding:3.2% 3.6%;overflow-y:auto;scrollbar-width:none;scroll-behavior:smooth}main::-webkit-scrollbar{display:none}
.top{display:flex;justify-content:space-between;align-items:baseline;color:#8e8e93;font-size:clamp(11px,1.1vw,14px)}
.top b{color:#fff;font-weight:600}
.hero{margin-top:2.2%;border-radius:22px;padding:4.5% 5%;background:linear-gradient(115deg,#2c2c2e,#101012 65%);border:1px solid rgba(255,255,255,.09);position:relative;overflow:hidden}
.hero .ghost{position:absolute;right:2%;top:50%;transform:translateY(-50%);font-size:clamp(90px,13vw,190px);font-weight:800;color:transparent;-webkit-text-stroke:1.5px rgba(255,255,255,.16);letter-spacing:-.04em}
.kicker{color:#aeaeb2;font-size:12px;letter-spacing:.18em;text-transform:uppercase}
.hero h1{font-size:clamp(30px,4.2vw,58px);letter-spacing:-.025em;line-height:1.02;margin:8px 0;max-width:70%}
.hero p{color:#c7c7cc;font-size:clamp(13px,1.35vw,18px);line-height:1.5;max-width:58%}
.actions{display:flex;gap:12px;margin-top:22px;position:relative;z-index:1}
.btn{border:0;cursor:pointer;border-radius:999px;padding:12px 26px;font-size:clamp(13px,1.3vw,17px);font-weight:650;background:rgba(255,255,255,.14);color:#fff}
.btn.focus{background:#fff;color:#000}
.row{margin-top:3.4%}
.row h2{font-size:clamp(16px,1.8vw,24px);letter-spacing:-.015em;margin-bottom:12px}
.row h2 span{color:#636366;font-weight:500;font-size:.72em;margin-left:8px}
.cards{display:flex;gap:14px;overflow-x:auto;padding:4px 2px 10px;scrollbar-width:none;scroll-behavior:smooth}.cards::-webkit-scrollbar{display:none}
.card{flex:0 0 21.5%;min-width:150px;border-radius:16px;padding:16px;background:#1c1c1e;border:1px solid rgba(255,255,255,.07);cursor:pointer;transition:transform .18s,background .18s}
.card .num{font-size:clamp(20px,2.2vw,32px);font-weight:750;letter-spacing:-.03em;color:#48484a}
.card h3{font-size:clamp(14px,1.45vw,19px);margin:26px 0 4px;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card p{color:#8e8e93;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card .star{color:#fff}
.card.focus{background:#fff;transform:scale(1.045)}
.card.focus .num{color:#aeaeb2}.card.focus h3{color:#000}.card.focus p{color:#555}.card.focus .star{color:#000}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:16px}
.grid .card{flex:none;min-width:0}
h1.page{font-size:clamp(28px,3.6vw,48px);letter-spacing:-.025em;margin-top:2%}
.sub{color:#8e8e93;margin-top:6px;font-size:clamp(13px,1.3vw,17px)}
.searchbox{margin-top:22px;display:flex;gap:12px;align-items:center}
.searchbox input{flex:1;background:#1c1c1e;border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:999px;padding:15px 24px;font-size:clamp(15px,1.6vw,21px);outline:none}
.searchbox input.focus{border-color:#fff;background:#fff;color:#000}
.empty{color:#8e8e93;padding:34px 0;font-size:16px;line-height:1.6}
.overlay{position:absolute;left:4%;right:4%;bottom:4.5%;display:none;align-items:center;gap:22px;background:rgba(18,18,20,.72);backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:20px 28px;transition:opacity .4s}
.overlay .n{font-size:clamp(30px,4vw,54px);font-weight:800;letter-spacing:-.03em}
.overlay h3{font-size:clamp(18px,2.2vw,30px);letter-spacing:-.02em}
.overlay p{color:#aeaeb2;font-size:clamp(12px,1.25vw,16px);margin-top:3px}
.overlay .hint{margin-left:auto;color:#8e8e93;font-size:12.5px;text-align:right;line-height:1.7;white-space:nowrap}
.err{position:absolute;inset:0;display:none;place-items:center;text-align:center;color:#ddd;padding:40px;background:#000;z-index:5}
@media(max-width:820px){.app{grid-template-columns:27% 1fr}.card{flex-basis:44%}.grid{grid-template-columns:repeat(2,1fr)}.hero p{max-width:90%}}
</style></head><body>
<div class="note">Prévia do <b>Sinth Cast</b> (Roku TV) — setas navegam · Enter assiste · ↑/↓ no canal zapeia · F favorito · Esc volta · digite o número do canal para sintonizar. Clique também funciona.</div>
<div class="tv" id="tv">
<video id="video" playsinline></video>
<div class="err" id="err"></div>
<div class="app" id="app">
<rail>
  <div class="logo"><img alt="Sinth — One Core. Infinite Directions." src="data:image/png;base64,__LOGO__"></div>
  <nav id="nav"></nav>
  <div class="railfoot">89 canais ao vivo<br>grade da Sinth TV</div>
</rail>
<main id="main"></main>
</div>
<div class="overlay" id="overlay"></div>
</div>
<script>
const CHANNELS=__CHANNELS__;
const FEATURED=["sbt","record","redetv","cultura-fast","red-bull-tv","cindie-tv","trace-brazuca","loading-tv"];
const bySlug=Object.fromEntries(CHANNELS.map(c=>[c.slug,c]));
const cats=[...new Map(CHANNELS.map(c=>[c.categoryLabel,0])).keys()];
cats.forEach(k=>{}); const catCount={}; CHANNELS.forEach(c=>catCount[c.categoryLabel]=(catCount[c.categoryLabel]||0)+1);
let favs=new Set(JSON.parse(localStorage.getItem("sc_favs")||"[]"));
let last=localStorage.getItem("sc_last")||"";
let recents=JSON.parse(localStorage.getItem("sc_recents")||"[]");
let view="home", playing=null, hls=null, overlayTimer=null, digitBuf="", digitTimer=null;
const $=id=>document.getElementById(id);
const esc=s=>s.replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

function navItems(){
  let h=`<div class="nav focusable" data-view="home">Início</div>
  <div class="nav focusable" data-view="search">Buscar</div>
  <div class="nav focusable" data-view="favs">Favoritos <small>${favs.size||""}</small></div>
  <div class="nav focusable" data-view="guide">Guia completo <small>89</small></div>
  <div class="nav sec">Categorias</div>`;
  for(const c of cats) h+=`<div class="nav focusable" data-view="cat:${esc(c)}">${esc(c)} <small>${catCount[c]}</small></div>`;
  $("nav").innerHTML=h;
  document.querySelectorAll(".nav.focusable").forEach(el=>el.onclick=()=>{setFocus(el);go(el.dataset.view)});
}
function card(ch){
  return `<article class="card focusable" data-slug="${ch.slug}" tabindex="-1">
    <div class="num">${ch.number}</div><h3>${esc(ch.name)} ${favs.has(ch.slug)?'<span class="star">★</span>':""}</h3>
    <p>${esc(ch.categoryLabel)}</p></article>`;
}
function row(title,list,note=""){
  if(!list.length) return "";
  return `<section class="row"><h2>${esc(title)}<span>${esc(note)}</span></h2><div class="cards">${list.map(card).join("")}</div></section>`;
}
function heroCh(){ return bySlug[last] || bySlug[FEATURED[0]]; }
function render(){
  navItems();
  const main=$("main"); const now=new Date();
  const clock=now.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  if(view==="home"){
    const h=heroCh(); const cont=last&&bySlug[last];
    let rows="";
    if(recents.length) rows+=row("Vistos recentemente",recents.map(s=>bySlug[s]).filter(Boolean).slice(0,10));
    rows+=row("Destaques",FEATURED.map(s=>bySlug[s]).filter(Boolean),"seleção da casa");
    if(favs.size) rows+=row("Favoritos",CHANNELS.filter(c=>favs.has(c.slug)));
    for(const c of cats) rows+=row(c,CHANNELS.filter(x=>x.categoryLabel===c),catCount[c]+" canais");
    main.innerHTML=`<div class="top"><span><b>Sinth Cast</b> · ao vivo agora</span><span>${clock}</span></div>
    <section class="hero"><div class="ghost">${h.number}</div>
      <div class="kicker">${cont?"Continuar assistindo":"Destaque"} · ${esc(h.categoryLabel)} · canal ${h.number}</div>
      <h1>${esc(h.name)}</h1><p>${esc(h.description)}</p>
      <div class="actions"><button class="btn focusable" data-play="${h.slug}">▶ Assistir</button>
      <button class="btn focusable" data-fav="${h.slug}">${favs.has(h.slug)?"★ Favorito":"☆ Favoritar"}</button></div>
    </section>${rows}`;
  } else if(view==="guide"){
    main.innerHTML=`<h1 class="page">Guia completo</h1><p class="sub">89 canais · agrupados por categoria · ★ favorito com F</p>`+
      cats.map(c=>row(c,CHANNELS.filter(x=>x.categoryLabel===c),catCount[c]+" canais")).join("");
  } else if(view==="favs"){
    const list=CHANNELS.filter(c=>favs.has(c.slug));
    main.innerHTML=`<h1 class="page">Favoritos</h1><p class="sub">${list.length} ${list.length===1?"canal":"canais"}</p>`+
      (list.length?`<div class="grid">${list.map(card).join("")}</div>`:`<p class="empty">Nenhum favorito ainda.<br>Num canal, aperte F (no controle da Roku, a tecla *) para guardar aqui.</p>`);
  } else if(view.startsWith("cat:")){
    const c=view.slice(4), list=CHANNELS.filter(x=>x.categoryLabel===c);
    main.innerHTML=`<h1 class="page">${esc(c)}</h1><p class="sub">${list.length} canais ao vivo</p><div class="grid">${list.map(card).join("")}</div>`;
  } else if(view==="search"){
    main.innerHTML=`<h1 class="page">Buscar</h1><p class="sub">Nome do canal ou categoria — ex.: sbt, filmes, cultura</p>
      <div class="searchbox"><input id="q" class="focusable" placeholder="Buscar canal…" autocomplete="off"></div><div id="results"></div>`;
    const q=$("q");
    const draw=()=>{const t=norm(q.value.trim());
      const list=t?CHANNELS.filter(c=>norm(c.name+" "+c.categoryLabel).includes(t)):[];
      $("results").innerHTML=t?(list.length?`<div class="grid">${list.map(card).join("")}</div>`:`<p class="empty">Nada para “${esc(q.value)}”.</p>`):"";
      bindCards();};
    q.oninput=draw; setTimeout(()=>{setFocus(q);q.focus()},30);
  }
  bindCards();
  document.querySelectorAll("[data-play]").forEach(b=>b.onclick=()=>play(bySlug[b.dataset.play]));
  document.querySelectorAll("[data-fav]").forEach(b=>b.onclick=()=>{toggleFav(b.dataset.fav);render();focusFirst()});
  main.scrollTop=0;
}
function bindCards(){document.querySelectorAll(".card").forEach(el=>el.onclick=()=>{setFocus(el);play(bySlug[el.dataset.slug])})}
function go(v){view=v;render();focusFirst()}
function focusables(){return [...document.querySelectorAll(".focusable")].filter(el=>el.offsetParent!==null)}
function setFocus(el){document.querySelectorAll(".focus").forEach(e=>e.classList.remove("focus"));if(el){el.classList.add("focus");el.scrollIntoView({block:"nearest",inline:"nearest",behavior:"smooth"})}}
function focused(){return document.querySelector(".focus")}
function focusFirst(){const f=focusables().find(e=>e.dataset.play)||focusables().find(e=>e.classList.contains("card"))||focusables()[0];setFocus(f)}
function move(dir){
  const cur=focused(); if(!cur){focusFirst();return}
  const r=cur.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
  let best=null,bestScore=1e18;
  for(const el of focusables()){ if(el===cur) continue;
    const b=el.getBoundingClientRect(), x=b.left+b.width/2, y=b.top+b.height/2, dx=x-cx, dy=y-cy;
    if(dir==="left"&&dx>=-8)continue; if(dir==="right"&&dx<=8)continue;
    if(dir==="up"&&dy>=-8)continue; if(dir==="down"&&dy<=8)continue;
    const primary=(dir==="left"||dir==="right")?Math.abs(dx):Math.abs(dy);
    const secondary=(dir==="left"||dir==="right")?Math.abs(dy):Math.abs(dx);
    const score=primary+secondary*2.2;
    if(score<bestScore){bestScore=score;best=el}
  }
  if(best) setFocus(best);
}
function toggleFav(slug){favs.has(slug)?favs.delete(slug):favs.add(slug);localStorage.setItem("sc_favs",JSON.stringify([...favs]))}
function showOverlay(ch){
  const o=$("overlay");
  o.innerHTML=`<div class="n">${ch.number}</div><div><h3>${esc(ch.name)} ${favs.has(ch.slug)?"★":""}</h3>
    <p>${esc(ch.categoryLabel)} · ${esc(ch.description)}</p></div>
    <div class="hint">↑ ↓ zapear · F favorito<br>Esc voltar à grade</div>`;
  o.style.display="flex";o.style.opacity="1";
  clearTimeout(overlayTimer);overlayTimer=setTimeout(()=>{o.style.opacity="0";setTimeout(()=>o.style.display="none",450)},3600);
}
function play(ch){
  if(!ch) return; playing=ch; last=ch.slug; localStorage.setItem("sc_last",last);
  recents=[ch.slug,...recents.filter(s=>s!==ch.slug)].slice(0,10);
  localStorage.setItem("sc_recents",JSON.stringify(recents));
  const v=$("video"); $("app").style.display="none"; $("err").style.display="none"; v.style.display="block";
  if(hls){hls.destroy();hls=null}
  const fail=()=>{const e=$("err");e.style.display="grid";e.innerHTML=`<div><h2>${esc(ch.name)} não respondeu agora</h2><p style="margin-top:10px;color:#999">Stream gratuito pode sair do ar. ↑/↓ tenta outro canal · Esc volta.</p></div>`};
  if(window.Hls&&Hls.isSupported()){hls=new Hls({enableWorker:true});hls.loadSource(ch.streamUrl);hls.attachMedia(v);
    hls.on(Hls.Events.MANIFEST_PARSED,()=>v.play().catch(()=>{}));
    hls.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal)fail()});}
  else if(v.canPlayType("application/vnd.apple.mpegurl")){v.src=ch.streamUrl;v.play().catch(fail)}
  else fail();
  showOverlay(ch);
}
function stop(){const v=$("video");v.pause();v.removeAttribute("src");if(hls){hls.destroy();hls=null}
  v.style.display="none";$("err").style.display="none";$("overlay").style.display="none";
  playing=null;$("app").style.display="grid";render();focusFirst()}
function zap(step){if(!playing)return;const i=CHANNELS.findIndex(c=>c.slug===playing.slug);
  play(CHANNELS[(i+step+CHANNELS.length)%CHANNELS.length])}
document.addEventListener("keydown",e=>{
  const typing=document.activeElement&&document.activeElement.id==="q";
  if(playing){
    if(e.key==="Escape"||e.key==="Backspace"){e.preventDefault();stop()}
    else if(e.key==="ArrowUp"||e.key==="PageUp"){e.preventDefault();zap(1)}
    else if(e.key==="ArrowDown"||e.key==="PageDown"){e.preventDefault();zap(-1)}
    else if(e.key==="f"||e.key==="F"||e.key==="*"){toggleFav(playing.slug);showOverlay(playing)}
    else if(e.key===" "){e.preventDefault();const v=$("video");v.paused?v.play():v.pause();showOverlay(playing)}
    else if(/^[0-9]$/.test(e.key)){digitBuf+=e.key;clearTimeout(digitTimer);
      digitTimer=setTimeout(()=>{const ch=CHANNELS.find(c=>c.number===+digitBuf);digitBuf="";if(ch)play(ch)},700)}
    return;
  }
  if(typing&&!["ArrowDown","Escape","Enter"].includes(e.key))return;
  if(e.key.startsWith("Arrow")){e.preventDefault();if(typing)document.activeElement.blur();move(e.key.slice(5).toLowerCase())}
  else if(e.key==="Enter"){const f=focused();if(!f)return;
    if(f.dataset.slug)play(bySlug[f.dataset.slug]);
    else if(f.dataset.play)play(bySlug[f.dataset.play]);
    else if(f.dataset.fav){toggleFav(f.dataset.fav);render();focusFirst()}
    else if(f.dataset.view)go(f.dataset.view)}
  else if(e.key==="f"||e.key==="F"||e.key==="*"){const f=focused();
    if(f&&f.dataset.slug){toggleFav(f.dataset.slug);const slug=f.dataset.slug;render();
      setFocus(document.querySelector(`.card[data-slug="${slug}"]`))}}
  else if(e.key==="Escape"&&view!=="home")go("home");
  else if(/^[0-9]$/.test(e.key)&&!typing){digitBuf+=e.key;clearTimeout(digitTimer);
    digitTimer=setTimeout(()=>{const ch=CHANNELS.find(c=>c.number===+digitBuf);digitBuf="";if(ch)play(ch)},700)}
});
render();focusFirst();
</script></body></html>
"""
html = html.replace("__LOGO__", logo_b64).replace("__CHANNELS__", json.dumps(channels, ensure_ascii=False))
(ROOT / "preview.html").write_text(html, encoding="utf-8")

# --- Zip Roku ---
zip_path = ROOT / "sinth-cast-roku.zip"
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
    for p in sorted((ROOT / "roku").rglob("*")):
        if p.is_file():
            z.write(p, p.relative_to(ROOT / "roku"))
print("preview", (ROOT/'preview.html').stat().st_size, "m3u canais", len(channels), "zip", zip_path.stat().st_size)
