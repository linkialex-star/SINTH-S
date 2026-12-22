import json,os
BASE=os.path.dirname(os.path.abspath(__file__))
data=open(os.path.join(BASE,"channels.json"),encoding="utf-8").read()
logo=open(os.path.join(BASE,"_logo_b64.txt")).read()
sym=open(os.path.join(BASE,"_sym_b64.txt")).read()
html=r"""<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sinth Cast — prévia Roku TV</title>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js"></script>
<style>
*{box-sizing:border-box;margin:0}body{background:#111;color:#fff;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;flex-direction:column;align-items:center;min-height:100vh;padding:18px}
.note{color:#999;font-size:13px;margin-bottom:12px;text-align:center}
.tv{position:relative;width:min(1280px,96vw);aspect-ratio:16/9;background:#000;border-radius:18px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.7)}
video{position:absolute;inset:0;width:100%;height:100%;background:#000;display:none}
.ui{position:absolute;inset:0;padding:4.5% 5%;display:flex;flex-direction:column;background:radial-gradient(120% 120% at 80% 0%,#1c1c1e 0%,#000 60%)}
header{display:flex;align-items:center;gap:18px}
header img{height:64px;background:#fff;border-radius:12px;padding:6px}
h1{font-size:clamp(24px,3.4vw,44px);font-weight:650;letter-spacing:-.02em}
.slogan{color:#aaa;font-size:clamp(11px,1.2vw,15px);margin-top:2px}
main{flex:1;display:grid;grid-template-columns:230px 1fr 300px;gap:36px;margin-top:4%;min-height:0}
.cats,.list{overflow-y:auto;scrollbar-width:none}.cats::-webkit-scrollbar,.list::-webkit-scrollbar{display:none}
.cat,.ch{padding:12px 16px;border-radius:12px;color:#ccc;cursor:pointer;font-size:clamp(14px,1.5vw,20px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cat.focus,.ch.focus{background:#fff;color:#000;font-weight:650}
.ch .num{color:#888;display:inline-block;width:44px}.ch.focus .num{color:#555}
.detail h2{font-size:clamp(20px,2.4vw,34px);letter-spacing:-.02em;line-height:1.15}
.detail .catlabel{color:#999;margin:10px 0;text-transform:uppercase;letter-spacing:.14em;font-size:12px}
.detail p{color:#bbb;line-height:1.55;font-size:clamp(13px,1.3vw,17px)}
footer{color:#777;font-size:13px;padding-top:14px}
.now{position:absolute;left:5%;bottom:5%;background:rgba(0,0,0,.65);backdrop-filter:blur(12px);padding:14px 20px;border-radius:14px;font-size:20px;display:none}
.err{position:absolute;inset:0;display:none;place-items:center;text-align:center;color:#ddd;padding:40px}
@media(max-width:760px){main{grid-template-columns:130px 1fr}.detail{display:none}}
</style></head><body>
<div class="note">Prévia do Sinth Cast (Roku TV) — use as setas do teclado, Enter para assistir, Esc/Voltar para a grade, F para favorito. Clique também funciona.</div>
<div class="tv" id="tv">
<video id="video" playsinline></video>
<div class="err" id="err"></div>
<div class="now" id="now"></div>
<div class="ui" id="ui">
<header><img src="data:image/png;base64,__LOGO__" alt="Sinth"><div><h1>sinth cast</h1><div class="slogan">One Core. Infinite Directions. · 89 canais gratuitos da Sinth TV</div></div></header>
<main><nav class="cats" id="cats"></nav><section class="list" id="list"></section>
<aside class="detail"><h2 id="dTitle"></h2><div class="catlabel" id="dCat"></div><p id="dDesc"></p></aside></main>
<footer>Setas navegar · Enter assistir · F favorito · Esc voltar</footer>
</div></div>
<script>
const CHANNELS=__DATA__;
const cats=['Favoritos',...new Set(CHANNELS.map(c=>c.categoryLabel)),'Todos'];
let favs=new Set(JSON.parse(localStorage.getItem('sinthcast-favs')||'[]'));
let catIdx=1,chIdx=0,focusCol=0,current=[],playing=-1,hls=null;
const $=id=>document.getElementById(id);
function filtered(){const c=cats[catIdx];return CHANNELS.filter(ch=>c==='Todos'||ch.categoryLabel===c||(c==='Favoritos'&&favs.has(ch.slug)))}
function render(){
 current=filtered(); if(chIdx>=current.length)chIdx=Math.max(0,current.length-1);
 $('cats').innerHTML=cats.map((c,i)=>`<div class="cat ${focusCol===0&&i===catIdx?'focus':''}" data-i="${i}">${c}</div>`).join('');
 $('list').innerHTML=current.length?current.map((ch,i)=>`<div class="ch ${focusCol===1&&i===chIdx?'focus':''}" data-i="${i}"><span class="num">${ch.number}</span>${ch.name}${favs.has(ch.slug)?' *':''}</div>`).join(''):'<div class="ch">Nenhum favorito — aperte F num canal</div>';
 const ch=current[chIdx];
 $('dTitle').textContent=ch?ch.number+'  '+ch.name:'';$('dCat').textContent=ch?ch.categoryLabel:'';
 $('dDesc').textContent=ch?ch.description+' Enter para assistir em tela cheia.':'';
 document.querySelectorAll('.cat').forEach(el=>el.onclick=()=>{catIdx=+el.dataset.i;chIdx=0;focusCol=1;render()});
 document.querySelectorAll('.ch[data-i]').forEach(el=>el.onclick=()=>{chIdx=+el.dataset.i;focusCol=1;render();play()});
 const f=document.querySelector('.focus'); if(f)f.scrollIntoView({block:'nearest'});
}
function play(){
 const ch=current[chIdx]; if(!ch)return; playing=chIdx;
 const v=$('video'); $('ui').style.display='none'; $('err').style.display='none';
 v.style.display='block'; $('now').style.display='block';
 $('now').textContent=ch.number+'  '+ch.name+'   ·   ↑↓ trocar de canal · Esc grade';
 if(hls){hls.destroy();hls=null}
 if(window.Hls&&Hls.isSupported()){hls=new Hls();hls.loadSource(ch.streamUrl);hls.attachMedia(v);
   hls.on(Hls.Events.MANIFEST_PARSED,()=>v.play().catch(()=>{}));
   hls.on(Hls.Events.ERROR,(e,d)=>{if(d.fatal)showErr(ch)});}
 else if(v.canPlayType('application/vnd.apple.mpegurl')){v.src=ch.streamUrl;v.play().catch(()=>{})}
 else showErr(ch);
}
function showErr(ch){$('err').style.display='grid';$('err').innerHTML='<div><h2>'+ch.name+'</h2><p style="color:#aaa;margin-top:10px">Este stream não tocou nesta prévia do navegador (pode tocar na Roku).<br>↑↓ trocar de canal · Esc voltar à grade</p></div>'}
function stop(){const v=$('video');v.pause();if(hls){hls.destroy();hls=null}v.removeAttribute('src');v.style.display='none';$('now').style.display='none';$('err').style.display='none';$('ui').style.display='flex';playing=-1;render()}
document.addEventListener('keydown',e=>{
 if(playing>=0){
   if(e.key==='Escape'||e.key==='Backspace'){stop()}
   else if(e.key==='ArrowDown'){chIdx=Math.min(current.length-1,chIdx+1);play()}
   else if(e.key==='ArrowUp'){chIdx=Math.max(0,chIdx-1);play()}
   else if(e.key===' '){const v=$('video');v.paused?v.play():v.pause()}
   e.preventDefault();return;
 }
 if(e.key==='ArrowDown'){if(focusCol===0){catIdx=Math.min(cats.length-1,catIdx+1);chIdx=0}else chIdx=Math.min(current.length-1,chIdx+1)}
 else if(e.key==='ArrowUp'){if(focusCol===0){catIdx=Math.max(0,catIdx-1);chIdx=0}else chIdx=Math.max(0,chIdx-1)}
 else if(e.key==='ArrowRight')focusCol=1;
 else if(e.key==='ArrowLeft')focusCol=0;
 else if(e.key==='Enter'){if(focusCol===0)focusCol=1;else play();e.preventDefault();return}
 else if(e.key.toLowerCase()==='f'){const ch=current[chIdx];if(ch){favs.has(ch.slug)?favs.delete(ch.slug):favs.add(ch.slug);localStorage.setItem('sinthcast-favs',JSON.stringify([...favs]))}}
 else return;
 e.preventDefault();render();
});
render();
</script></body></html>
"""
html=html.replace("__DATA__",data).replace("__LOGO__",logo)
open(os.path.join(BASE,"preview.html"),"w",encoding="utf-8").write(html)
print("preview",len(html))
