(function(){
"use strict";
// Foto verificada da varredura de 2026-12-22 (Sinth Vantage). Só ofertas
// reais e condicionais abertas na data; expiradas e click-bait ficam fora.
var OFFERS=[
["real",92,"O Boticário","Miniatura Egeo Juicy Mood 10 ml","Miniatura gratuita de 10 ml, retirada em loja participante após cadastro e agendamento, sem compra.","Até 05/01/2027 ou fim do estoque","https://ellasmagazine.com.br/boticario-egeo-juicy-mood-gratis/"],
["real",88,"Editora Unemat","12 e-books gratuitos","Doze e-books acadêmicos para download gratuito, com leitura em voz alta.","Online, sem prazo informado","https://panoramamt.com.br/noticias/editora-unemat-lanca-12-e-books-gratuitos-com-temas-que-vao-do-ensino-de-matematica-ao-racismo-no-futebol-e0a1c1"],
["real",85,"MEC Livros","Mais de 150 livros da Fundação Casa de Rui Barbosa","Obras de Clarice Lispector, José de Alencar e Rubem Braga gratuitas no MEC Livros.","Online, sem prazo informado","https://querobolsa.com.br/revista/mec-livros-obras-fundacao-casa-rui-barbosa"],
["real",82,"Maggi / Nestlé","Kit Surpresa Maggi","Caixa gratuita com quatro produtos Maggi, com entrega residencial. Confirme o estoque na página da campanha.","Enquanto houver estoque","https://www.portalg.com.br/2026/12/maggi-kit-surpresa-gratuito.html"],
["real",76,"C&A / Eudora","Kit Siàge DermoHair","Kit gratuito de shampoo e condicionador em lojas selecionadas de SP e RJ, sem compra.","Até 31/12/2026, enquanto houver estoque","https://www.portalg.com.br/2026/12/cea-kit-gratis-shampoo-condicionador-eudora-siage.html"],
["real",72,"Nestlé","Cartões-postais de receitas de Natal","Cartões físicos e digitais gratuitos com seis receitas da ceia de Natal.","Campanha de Natal de 2026","https://www.portalg.com.br/2026/12/nestle-cartoes-postais-gratuitos-receitas-natal.html"],
["condicional",62,"Enterogermina","Experimente Grátis com reembolso","Reembolso de até R$ 40 por CPF — exige compra prévia, não é entrega gratuita.","Até 27/12/2026","https://clubeag.com/enterogermina-experimente-gratis/"],
["condicional",62,"REDMAGIC","Teste de aparelho","Selecionados recebem aparelho para teste e feedback. Depende de seleção.","Inscrições até 31/01/2027","https://br.redmagic.gg/pages/try-before-you-switch"],
["condicional",60,"Vanish / The Insiders","Teste do Vanish Oxi Action","Teste por seleção, com compartilhamento nas redes sociais.","Iniciativa de 22/01 a 31/03/2027","https://www.portalg.com.br/2026/12/vanish-inscricoes-teste-oxi-action-crystal-white.html"],
["condicional",58,"Brasil Antenado","Kit de antena parabólica digital","Kit gratuito para famílias aptas de Minas Gerais — programa assistencial restrito.","Agendamento até 31/12/2026","https://www.antenadigital.com.br/mais-de-22-mil-familias-em-minas-podem-receber-antena-digital-gratis/"],
["condicional",57,"Intimus / The Insiders","Kit Intimus Tripla Proteção","Kit gratuito para consumidoras selecionadas testarem em casa.","Depende de seleção","https://www.cadastrarnapromocao.com.br/2026/12/cadastrar-e-receber-amostra-gratis.html"],
["condicional",55,"Editora Intrínseca","Livros para criadores","Criadores aprovados podem receber lançamentos em casa. Inscrição não garante.","Depende de avaliação","https://intrinseca.com.br/criadores/"],
["condicional",55,"Colgate-Palmolive","Shampoo e condicionador para teste","Mulheres selecionadas recebem os produtos para experimentar por uma semana.","Depende de seleção","https://www.portalg.com.br/2026/11/colgate-palmolive-shampoo-condicionador-amostras-gratis.html"]
];
var grid=document.getElementById("grid"),cats=document.getElementById("cats"),
search=document.getElementById("search"),count=document.getElementById("count"),cat="todas";
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function norm(s){return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}
function render(){
 var q=norm(search.value);
 var vis=OFFERS.filter(function(o){return(cat==="todas"||o[0]===cat)&&(!q||norm(o[2]+" "+o[3]).indexOf(q)>-1)});
 count.textContent=vis.length+" ofertas nesta foto verificada";
 grid.innerHTML=vis.map(function(o){
  return '<article class="card" style="cursor:default"><div class="meta">'+(o[0]==="real"?"Real":"Condicional")+" · score "+o[1]+"</div>"+
  "<h3>"+esc(o[3])+"</h3><p><strong>"+esc(o[2])+"</strong></p><p>"+esc(o[4])+"</p>"+
  '<p style="margin-top:10px">'+esc(o[5])+'</p><p style="margin-top:12px"><a href="'+esc(o[6])+'" target="_blank" rel="noopener">Ver a fonte e resgatar&nbsp;›</a></p></article>'}).join("");
}
var list=[["todas","Todas"],["real","Reais"],["condicional","Condicionais"]];
cats.innerHTML=list.map(function(c){return '<button class="chip" type="button" data-cat="'+c[0]+'" aria-pressed="'+(c[0]==="todas")+'">'+c[1]+"</button>"}).join(" ");
Array.prototype.forEach.call(cats.querySelectorAll("[data-cat]"),function(b){
 b.addEventListener("click",function(){cat=b.dataset.cat;
  Array.prototype.forEach.call(cats.querySelectorAll("[data-cat]"),function(x){x.setAttribute("aria-pressed",x===b)});render()})});
search.addEventListener("input",render);render();
})();
