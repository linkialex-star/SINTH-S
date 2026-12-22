(function(){
"use strict";
// Seleção estática das câmeras verificadas na Sinth Cam (varredura de 2026-12-22).
var CAMS=[
["Rampa CSMVL — bandeiras no topo","São Sebastião da Bela Vista · MG · Brasil","perto","hls","https://csmvl.mywire.org/hls/cam2/live.m3u8","121 km de Nepomuceno"],
["Rampa CSMVL — vale","São Sebastião da Bela Vista · MG · Brasil","perto","hls","https://csmvl.mywire.org/hls/cam3/live.m3u8","121 km de Nepomuceno"],
["Rádio D2 FM 95,3 — estúdio","Santa Rita do Sapucaí · MG · Brasil","perto","hls","https://s1.tvr.ovh/ibraim3622/ibraim3622/playlist.m3u8","122 km de Nepomuceno"],
["Pico do Gavião — decolagem","Andradas · MG · Brasil","perto","hls","https://6836041ea1117.streamlock.net/picodogaviao2/picodogaviao2.stream/playlist.m3u8","164 km de Nepomuceno"],
["SP-123 km 46 — rodovia","Campos do Jordão · SP · Brasil","perto","hls","https://34.104.32.249.nip.io/SP123-KM046/stream.m3u8","169 km de Nepomuceno"],
["Santuário Nacional — altar","Aparecida · SP · Brasil","brasil","youtube","juUt-rN5CVo",""],
["Aeroporto de Guarulhos (GRU)","Guarulhos · Brasil","brasil","youtube","i71zF1K60pg",""],
["Copacabana — Posto 6","Rio de Janeiro · Brasil","brasil","youtube","A9Ztonz1Lgs",""],
["Orla de Santos","Santos · Brasil","brasil","youtube","CkHrJQGVukI",""],
["Praia do Forte","Cabo Frio · Brasil","brasil","youtube","JcQoKSXE2lw",""],
["Avenida Atlântica","Balneário Camboriú · Brasil","brasil","youtube","XQ9MBlM0kCU",""],
["Lago Guaíba","Porto Alegre · Brasil","brasil","youtube","Q7VS4S-fNFI",""],
["Praia de Porto de Galinhas","Ipojuca · Brasil","brasil","youtube","Nf2l84pYsCw",""],
["Centro de Buenos Aires","Buenos Aires · Argentina","mundo","youtube","xoyKM6BQceM",""],
["Skyline de Santiago","Santiago · Chile","mundo","youtube","_Nrt155MExU",""],
["Times Square — 1560 Broadway","Nova York · Estados Unidos","mundo","youtube","VXo0VqVcbK4",""],
["NYC Live Cam — Brooklyn Bridge","Nova York · Estados Unidos","mundo","youtube","FQqYpwSm3N8",""],
["Bourbon Street","Nova Orleans · Estados Unidos","mundo","youtube","QxFFjXu_zqs",""],
["Golden Gate","São Francisco · Estados Unidos","mundo","youtube","46UxBBAzSaY",""],
["Hollywood","Los Angeles · Estados Unidos","mundo","youtube","YHWJd_DNgKY",""],
["Cataratas do Niágara","Niagara Falls · Estados Unidos","mundo","youtube","qx7gry390YA",""],
["Lisboa ao vivo","Lisboa · Portugal","mundo","youtube","tKIgNtEgLN0",""],
["Nazaré — ondas gigantes","Nazaré · Portugal","mundo","youtube","_Gi8UC_HPKM",""],
["Paris — Torre Eiffel","Paris · França","mundo","youtube","QI-PPEW2Bgc",""],
["London Bridge e Tâmisa","Londres · Reino Unido","mundo","youtube","P-NlDyi02LM",""],
["Canais de Veneza — giro","Veneza · Itália","mundo","youtube","a1mcaV3Sf9U",""],
["Praça Dam","Amsterdã · Países Baixos","mundo","youtube","Gd9d4q6WvUY",""],
["Marienplatz","Munique · Alemanha","mundo","youtube","VAS9A0LRGHA",""],
["Praga — vista da cidade","Praga · Tchéquia","mundo","youtube","kvYMIaXclIE",""],
["Deserto do Namibe — bebedouro","Namibe · Namíbia","natureza","youtube","ydYDqZQpim8",""],
["Etosha — bebedouro de Okaukuejo","Etosha · Namíbia","natureza","youtube","JMMoRwYo5kE",""],
["Safári no Maasai Mara","Maasai Mara · Quênia","natureza","youtube","xXZqU5vnEug",""],
["Table Mountain e praia","Cidade do Cabo · África do Sul","natureza","youtube","vOLCjL4kv-w",""],
["Vulcão Kilauea","Havaí · Estados Unidos","natureza","youtube","FVdmnpJ2kM0",""],
["Praia nas Maldivas","Maldivas","natureza","youtube","_BMi3usEwi8",""],
["Cruzamento de Shibuya","Tóquio · Japão","mundo","youtube","dfVK7ld38Ys",""],
["Monte Fuji de Fumotoppara","Fujinomiya · Japão","natureza","youtube","cvrTVNfsgCM",""],
["Skyline de Hong Kong","Hong Kong · China","mundo","youtube","OtreHvXgAoA",""],
["Rio Han","Seul · Coreia do Sul","mundo","youtube","jF8-FvIj4-E",""],
["Baía de Sydney — Ópera","Sydney · Austrália","mundo","youtube","6FLSjlQhiKo",""],
["Vila do Papai Noel","Rovaniemi · Finlândia","mundo","youtube","LfY3ThzoXlw",""]
];
var grid=document.getElementById("grid"),cats=document.getElementById("cats"),
search=document.getElementById("search"),player=document.getElementById("player"),
now=document.getElementById("now"),count=document.getElementById("count"),cat="todas",hls=null;
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function norm(s){return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}
function play(c){
 if(hls){hls.destroy();hls=null}player.innerHTML="";
 now.textContent=c[0]+" — "+c[1]+(c[5]?" · "+c[5]:"");
 if(c[3]==="youtube"){var f=document.createElement("iframe");
  f.src="https://www.youtube.com/embed/"+encodeURIComponent(c[4])+"?autoplay=1&rel=0";
  f.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";f.allowFullscreen=true;f.title=c[0];
  player.appendChild(f);return}
 var v=document.createElement("video");v.controls=true;v.autoplay=true;v.muted=true;v.playsInline=true;player.appendChild(v);
 if(v.canPlayType("application/vnd.apple.mpegurl"))v.src=c[4];
 else if(window.Hls&&Hls.isSupported()){hls=new Hls();hls.loadSource(c[4]);hls.attachMedia(v)}
 else{now.textContent="Este navegador não reproduz HLS.";return}
 v.play().catch(function(){});
}
function render(){
 var q=norm(search.value);
 var vis=CAMS.filter(function(c){return(cat==="todas"||c[2]===cat)&&(!q||norm(c[0]+" "+c[1]).indexOf(q)>-1)});
 count.textContent=vis.length+" câmeras nesta seleção";
 grid.innerHTML=vis.map(function(c,i){
  return '<button class="card" type="button" data-i="'+CAMS.indexOf(c)+'"><div class="meta">'+esc(c[1])+'</div><h3>'+esc(c[0])+"</h3><p>"+esc(c[5]||"Ao vivo, dentro da página")+"</p></button>"}).join("");
 Array.prototype.forEach.call(grid.querySelectorAll("[data-i]"),function(b){
  b.addEventListener("click",function(){play(CAMS[+b.dataset.i]);window.scrollTo({top:0,behavior:"smooth"})})});
}
var list=[["todas","Todas"],["perto","Perto de casa"],["brasil","Brasil"],["mundo","Mundo"],["natureza","Natureza"]];
cats.innerHTML=list.map(function(c){return '<button class="chip" type="button" data-cat="'+c[0]+'" aria-pressed="'+(c[0]==="todas")+'">'+c[1]+"</button>"}).join(" ");
Array.prototype.forEach.call(cats.querySelectorAll("[data-cat]"),function(b){
 b.addEventListener("click",function(){cat=b.dataset.cat;
  Array.prototype.forEach.call(cats.querySelectorAll("[data-cat]"),function(x){x.setAttribute("aria-pressed",x===b)});render()})});
search.addEventListener("input",render);render();
})();
