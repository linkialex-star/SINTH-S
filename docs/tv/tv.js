(function(){
"use strict";
var grid=document.getElementById("grid"),cats=document.getElementById("cats"),
search=document.getElementById("search"),player=document.getElementById("player"),
now=document.getElementById("now"),count=document.getElementById("count");
var channels=[],visible=[],current=-1,cat="todos",hls=null;
var favs={};try{favs=JSON.parse(localStorage.getItem("sinth-tv-favs")||"{}")}catch(e){}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function norm(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}
function stop(){if(hls){hls.destroy();hls=null}player.innerHTML=""}
function play(ch){
 current=channels.indexOf(ch);stop();
 now.textContent=ch.number+" · "+ch.name+" — "+(ch.categoryLabel||ch.category);
 try{localStorage.setItem("sinth-tv-last",ch.slug)}catch(e){}
 if(ch.kind==="youtube"&&ch.youtubeVideoId){
  var f=document.createElement("iframe");
  f.src="https://www.youtube.com/embed/"+encodeURIComponent(ch.youtubeVideoId)+"?autoplay=1&rel=0";
  f.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";f.allowFullscreen=true;
  f.title=ch.name;player.appendChild(f);return;
 }
 var v=document.createElement("video");v.controls=true;v.autoplay=true;v.playsInline=true;
 player.appendChild(v);
 if(v.canPlayType("application/vnd.apple.mpegurl")){v.src=ch.streamUrl}
 else if(window.Hls&&Hls.isSupported()){hls=new Hls();hls.loadSource(ch.streamUrl);hls.attachMedia(v);
  hls.on(Hls.Events.ERROR,function(_,d){if(d.fatal){now.textContent=ch.name+" — stream indisponível agora. Tente outro canal."}})}
 else{now.textContent="Este navegador não reproduz HLS. Tente um canal do YouTube da grade.";return}
 v.play().catch(function(){});
}
function render(){
 var q=norm(search.value);
 visible=channels.filter(function(ch){
  return (cat==="todos"||ch.category===cat||(cat==="favoritos"&&favs[ch.slug]))&&
   (!q||norm(ch.name+" "+ch.categoryLabel).indexOf(q)>-1)});
 count.textContent=visible.length+" de "+channels.length+" canais";
 grid.innerHTML=visible.map(function(ch){
  return '<div class="card" role="button" tabindex="0" data-slug="'+esc(ch.slug)+'">'+
  '<button class="fav'+(favs[ch.slug]?" on":"")+'" data-fav="'+esc(ch.slug)+'" aria-label="Favoritar '+esc(ch.name)+'">★</button>'+
  '<div class="meta">'+esc(ch.number)+" · "+esc(ch.categoryLabel||ch.category)+"</div>"+
  "<h3>"+esc(ch.name)+"</h3><p>"+esc(ch.description||"")+"</p></div>"}).join("");
 Array.prototype.forEach.call(grid.querySelectorAll(".card"),function(el){
  function open(){var ch=channels.filter(function(c){return c.slug===el.dataset.slug})[0];if(ch){play(ch);window.scrollTo({top:0,behavior:"smooth"})}}
  el.addEventListener("click",function(e){if(!e.target.dataset.fav)open()});
  el.addEventListener("keydown",function(e){if(e.key==="Enter")open()});
 });
 Array.prototype.forEach.call(grid.querySelectorAll("[data-fav]"),function(b){
  b.addEventListener("click",function(){var s=b.dataset.fav;favs[s]=!favs[s];
   try{localStorage.setItem("sinth-tv-favs",JSON.stringify(favs))}catch(e){}render()});
 });
}
function step(d){if(!channels.length)return;var i=current<0?0:(current+d+channels.length)%channels.length;play(channels[i])}
document.getElementById("prev").addEventListener("click",function(){step(-1)});
document.getElementById("next").addEventListener("click",function(){step(1)});
search.addEventListener("input",render);
fetch("../data/channels.json").then(function(r){return r.json()}).then(function(data){
 channels=Array.isArray(data)?data:(data.channels||[]);
 channels.sort(function(a,b){return a.number-b.number});
 var seen={},list=[["todos","Todos"],["favoritos","Favoritos"]];
 channels.forEach(function(ch){if(!seen[ch.category]){seen[ch.category]=1;list.push([ch.category,ch.categoryLabel||ch.category])}});
 cats.innerHTML=list.map(function(c){return '<button class="chip" type="button" data-cat="'+esc(c[0])+'" aria-pressed="'+(c[0]==="todos")+'">'+esc(c[1])+"</button>"}).join(" ");
 Array.prototype.forEach.call(cats.querySelectorAll("[data-cat]"),function(b){
  b.addEventListener("click",function(){cat=b.dataset.cat;
   Array.prototype.forEach.call(cats.querySelectorAll("[data-cat]"),function(x){x.setAttribute("aria-pressed",x===b)});render()});
 });
 render();
}).catch(function(){count.textContent="Não foi possível carregar a grade agora."});
})();
