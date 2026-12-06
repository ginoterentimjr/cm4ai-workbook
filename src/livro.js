(function(){
"use strict";
// Livro Lean Change Management em PDF: só para os participantes certificados da turma.
// O arquivo publicado está cifrado; a chave vem do serviço, depois da conferência da sessão e da lista da turma.
var C=window.CM4AI||{},API=C.api,S="cm4ai:sessao",ARQ="materiais/livro-lcm.bin";
var bt=document.querySelector("[data-livro]"),av=document.querySelector("[data-livro-aviso]");
if(!bt)return;
function aviso(t,ok){if(!av)return;av.textContent=t;av.hidden=false;av.classList.toggle("livro__aviso--ok",!!ok)}
function b64(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
bt.addEventListener("click",function(ev){
  ev.preventDefault();
  var s=null;try{s=JSON.parse(localStorage.getItem(S)||"null")}catch(e){}
  if(!s||!s.token){aviso("Para baixar o livro, entre no workbook com o seu e-mail e o seu código, na página Meu mapa, e volte a esta página.");return}
  if(!(window.crypto&&crypto.subtle)){aviso("Este navegador não permite o download. Abra a página no Chrome, no Edge, no Firefox ou no Safari atualizados.");return}
  if(bt.getAttribute("aria-busy")==="true")return;
  bt.setAttribute("aria-busy","true");aviso("Preparando o livro para download…",true);
  var nome="Lean-Change-Management_Jason-Little.pdf";
  fetch(API,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({acao:"livro",email:s.email,token:s.token}),redirect:"follow"})
  .then(function(r){return r.json()})
  .then(function(r){
    if(!r.ok)throw{erro:r.erro||"servico"};
    if(r.nome)nome=r.nome;
    return Promise.all([crypto.subtle.importKey("raw",b64(r.chave),{name:"AES-GCM"},false,["decrypt"]),
      fetch(ARQ,{cache:"no-store"}).then(function(x){if(!x.ok)throw{erro:"arquivo"};return x.arrayBuffer()})]);
  })
  .then(function(v){var d=new Uint8Array(v[1]);return crypto.subtle.decrypt({name:"AES-GCM",iv:d.slice(0,12)},v[0],d.slice(12))})
  .then(function(pdf){
    var url=URL.createObjectURL(new Blob([pdf],{type:"application/pdf"})),a=document.createElement("a");
    a.href=url;a.download=nome;document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url)},120000);
    aviso("Download iniciado. O livro fica na pasta de downloads do seu aparelho.",true);
  })
  .catch(function(e){
    var k=e&&e.erro;
    if(k==="sessao")aviso("A sua sessão expirou. Entre de novo com o seu e-mail e o seu código, na página Meu mapa.");
    else if(k==="livro_restrito")aviso("O livro está disponível para os participantes certificados da turma. Em caso de dúvida, escreva ao Gino Terentim pela Mentoria.");
    else aviso("Não foi possível preparar o download agora. Tente de novo em alguns minutos.");
  })
  .then(function(){bt.removeAttribute("aria-busy")});
});
})();
