(function(){
"use strict";
var C=window.CM4AI||{},API=C.api;
function $(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
var raiz=document.querySelector("[data-mentor]");if(!raiz)return;
var TIPO=raiz.getAttribute("data-mentor-tipo")||"",STATUS=raiz.getAttribute("data-mentor-on")||"on-line · CM4AI";
// Mentor da rede: o bloco ```rede {...}``` sai do balão e vai para o painel da rede.
var BLOCO=/```rede\s*([\s\S]*?)```/;
function separar(t){var m=BLOCO.exec(t||"");if(!m)return {texto:t,rede:null};var r=null;try{r=JSON.parse(m[1])}catch(e){}return {texto:String(t).replace(BLOCO,"").trim(),rede:r}}
function avisarRede(r){if(r)try{window.dispatchEvent(new CustomEvent("cm4ai:rede",{detail:r}))}catch(e){}}
function sessao(){try{return JSON.parse(localStorage.getItem("cm4ai:sessao")||"null")}catch(e){return null}}
function chamar(d){return fetch(API,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(d),redirect:"follow"}).then(function(r){return r.json()})}
function esc(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}
// Texto do mentor: negrito com **, listas com hífen, parágrafos por linha em branco.
function formatar(t){
  var blocos=esc(t).split(/\n{2,}/),out=[],li=/^\s*([-•]|\d+[.)])\s+/;
  blocos.forEach(function(b){
    var ls=b.split("\n"),txt=[],itens=[],ord=false;
    function fechaTxt(){if(txt.length){out.push("<p>"+txt.join("<br>")+"</p>");txt=[]}}
    function fechaLista(){if(itens.length){out.push((ord?"<ol>":"<ul>")+itens.map(function(x){return "<li>"+x+"</li>"}).join("")+(ord?"</ol>":"</ul>"));itens=[]}}
    ls.forEach(function(l){
      if(li.test(l)){fechaTxt();if(!itens.length)ord=/^\s*\d/.test(l);itens.push(l.replace(li,""))}
      else{fechaLista();txt.push(l)}
    });
    fechaTxt();fechaLista();
  });
  return out.join("").replace(/\*\*(.+?)\*\*/g,"<b>$1</b>");
}
var lista=raiz.querySelector("[data-mentor-lista]"),form=raiz.querySelector("[data-mentor-form]"),campo=form.querySelector("textarea"),
    botao=form.querySelector("button[type=submit]"),chips=raiz.querySelector("[data-mentor-chips]"),status=raiz.querySelector("[data-mentor-status]");
var s=sessao(),hist=[],ocupado=false;
var CHAVE_LIMPO="cm4ai:mentor_limpo:"+(TIPO?TIPO+":":"")+((s&&s.email)||""),limpar=raiz.querySelector("[data-mentor-limpar]");
var AVISO_LIMPO="A tela foi limpa. O mentor continua lembrando da conversa.";
function marca(m){return (m.papel||"")+"|"+String(m.texto||"").slice(0,120)}
var ERRO={mentor_config:"O mentor ainda está sendo configurado. Tente de novo em alguns minutos.",
  mentor_limite:"Você chegou ao limite de mensagens de hoje. A conversa continua amanhã, e as dúvidas sobre o método podem ir para a Mentoria.",
  mentor_api:"O mentor não respondeu agora. Tente de novo em alguns segundos.",sessao:"A sua sessão terminou. Entre de novo no Meu mapa para continuar.",
  servico:"O serviço não respondeu. Tente de novo em alguns segundos.",rede:"Sem conexão com o serviço. Confira a internet e tente de novo.",
  audio_config:"As mensagens de voz ainda estão sendo configuradas. Por enquanto, escreva a mensagem.",
  audio_api:"Não foi possível transcrever o áudio agora. Tente de novo ou escreva a mensagem.",
  audio_vazio:"Não foi possível entender o áudio. Grave de novo, mais perto do microfone.",
  audio_tamanho:"O áudio ficou longo demais. Grave mensagens de até dois minutos."};
// ---------- Voz do navegador: lê a resposta do mentor em voz alta, com a voz do próprio aparelho, sem serviço pago ----------
// Voz e velocidade: cada pessoa pode trocar no painel do alto-falante; a escolha fica guardada neste navegador.
function lerPref(k,pad){try{var v=localStorage.getItem(k);return v===null?pad:v}catch(e){return pad}}
function gravarPref(k,v){try{localStorage.setItem(k,v)}catch(e){}}
var VELS=[["Normal",1],["Rápida",1.18],["Mais rápida",1.35]];
var VEL=Number(lerPref("cm4ai:mentor_vel","1.18"))||1.18,NOME_VOZ=lerPref("cm4ai:mentor_voz_nome",""),vozesPt=[];
var TTS=("speechSynthesis" in window&&window.SpeechSynthesisUtterance)?window.speechSynthesis:null,vozPt=null,falando=null,filaFala=0,vozLiberada=false;
function notaVoz(v){
  var l=String(v.lang||"").replace("_","-").toLowerCase();
  return (l==="pt-br"?10:0)+(/natural|neural|online|premium|enhanced|aprimorad/i.test(v.name)?6:0)+(/google/i.test(v.name)?4:0)+
         (/luciana|felipe|francisca|antonio|thalita|fernanda|daniel/i.test(v.name)?2:0)+(v.localService?1:0)-(/compact|eloquence|grandma|grandpa|rocko|shelley|sandy|flo|reed/i.test(v.name)?8:0);
}
function escolherVoz(){
  if(!TTS)return;var vs=[];try{vs=TTS.getVoices()||[]}catch(e){}
  vozesPt=vs.filter(function(v){return String(v.lang||"").toLowerCase().indexOf("pt")===0}).sort(function(a,b){return notaVoz(b)-notaVoz(a)});
  var salva=null;vozesPt.forEach(function(v){if(!salva&&v.name===NOME_VOZ)salva=v});
  vozPt=salva||vozesPt[0]||null;
  if(typeof montarVozes==="function")montarVozes();
}
if(TTS){escolherVoz();try{TTS.addEventListener("voiceschanged",escolherVoz)}catch(e){TTS.onvoiceschanged=escolherVoz}}
function paraFala(t){
  return String(t||"").replace(/```[\s\S]*?```/g," ").replace(/\*\*/g,"").replace(/https?:\/\/\S+/g,"")
    .replace(/^\s*([-•]|\d+[.)])\s+/gm,"").replace(/[*_#`>]/g,"").replace(/\s*\n+\s*/g,"\n").trim();
}
// Frases curtas: alguns navegadores cortam a leitura de um texto longo.
function pedacos(t){
  var out=[];
  paraFala(t).replace(/([.!?…:;])\s+/g,"$1\n").split(/\n+/).forEach(function(f){
    f=f.trim();
    while(f.length>220){var i=f.lastIndexOf(", ",220);if(i<80)i=f.lastIndexOf(" ",220);if(i<1)i=220;out.push(f.slice(0,i+1));f=f.slice(i+1).trim()}
    if(f)out.push(f);
  });
  var juntos=[];out.forEach(function(f){var u=juntos.length-1;if(u>=0&&juntos[u].length+f.length<180)juntos[u]+=" "+f;else juntos.push(f)});
  return juntos;
}
function pararVoz(){
  filaFala++;if(TTS)try{TTS.cancel()}catch(e){}
  if(falando){falando.textContent="Ouvir";falando.classList.remove("zap__ouvir--on")}
  falando=null;if(status&&!ocupado)status.textContent=STATUS;
}
function lerEmVoz(texto,b){
  if(!TTS)return;pararVoz();var id=filaFala,ps=pedacos(texto);if(!ps.length)return;
  falando=b||null;if(b){b.textContent="Parar";b.classList.add("zap__ouvir--on")}status.textContent="falando…";
  setTimeout(function(){
    if(id!==filaFala)return;
    ps.forEach(function(p,i){
      var u=new SpeechSynthesisUtterance(p);u.lang=(vozPt&&vozPt.lang)||"pt-BR";if(vozPt)u.voice=vozPt;u.rate=VEL;u.pitch=1.06;
      if(i===ps.length-1)u.onend=u.onerror=function(){if(id===filaFala)pararVoz()};
      try{TTS.speak(u)}catch(e){if(id===filaFala)pararVoz()}
    });
    try{TTS.resume()}catch(e){}
  },60);
}
// No iPhone, a leitura em voz alta só é liberada a partir de um toque da pessoa: o toque no microfone libera.
function liberarVoz(){if(!TTS||vozLiberada)return;vozLiberada=true;try{var u=new SpeechSynthesisUtterance(" ");u.volume=0;TTS.speak(u)}catch(e){}}
function horaAgora(){return new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}
function hhmm(h){var m=/(\d{2}:\d{2})/.exec(h||"");return m?m[1]:horaAgora()}
function rolar(){lista.scrollTop=lista.scrollHeight}
var AUD=/^🎤 Áudio · (\d+:\d{2})\n([\s\S]*)$/,MIC='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/></svg>';
function corpoAudio(dur,transc){
  return '<div class="zap__audio"><span class="zap__audio-ic">'+MIC+'</span><span class="zap__onda" aria-hidden="true">'+new Array(23).join("<i></i>")+'</span><span class="zap__audio-dur">'+esc(dur)+'</span></div>'+
    '<p class="zap__transc">'+(transc?esc(transc).replace(/\n/g,"<br>"):'<em>Transcrevendo…</em>')+'</p>';
}
function balao(papel,texto,hora,extra){
  if(papel==="mentor"){var sp=separar(texto);if(sp.rede){avisarRede(sp.rede);texto=sp.texto+(sp.texto.indexOf("painel")>=0?"":"\n\n**A rede está desenhada no painel.**")}}
  var d=document.createElement("div"),au=papel!=="mentor"&&AUD.exec(texto||"");d.className="zap__msg zap__msg--"+(papel==="mentor"?"mentor":"pessoa")+(au?" zap__msg--audio":"")+(extra?" "+extra:"");
  d.innerHTML='<div class="zap__txt">'+(papel==="mentor"?formatar(texto):(au?corpoAudio(au[1],au[2]):"<p>"+esc(texto).replace(/\n/g,"<br>")+"</p>"))+'</div>'+
    '<div class="zap__meta">'+(papel==="mentor"?(TTS?'<button type="button" class="zap__copiar zap__ouvir" data-ouvir aria-label="Ouvir a resposta em voz alta">Ouvir</button>':'')+'<button type="button" class="zap__copiar" data-copiar>Copiar</button>':'')+'<span>'+esc(hora||horaAgora())+'</span>'+
    (papel!=="mentor"?'<span class="zap__visto" aria-label="enviada">✓✓</span>':'')+'</div>';
  if(papel==="mentor"){d.querySelector("[data-copiar]").addEventListener("click",function(ev){
    var b=ev.currentTarget;try{navigator.clipboard.writeText(texto).then(function(){b.textContent="Copiado";setTimeout(function(){b.textContent="Copiar"},1800)})}catch(e){}});
    var ouvir=d.querySelector("[data-ouvir]");
    if(ouvir)ouvir.addEventListener("click",function(ev){var b=ev.currentTarget;if(falando===b)pararVoz();else lerEmVoz(texto,b)})}
  lista.appendChild(d);rolar();return d;
}
function aviso(t){var d=document.createElement("div");d.className="zap__aviso";d.innerHTML=t;lista.appendChild(d);rolar();return d}
function digitando(on){
  var el=lista.querySelector(".zap__digitando");
  if(on&&!el){el=document.createElement("div");el.className="zap__msg zap__msg--mentor zap__digitando";el.innerHTML='<span></span><span></span><span></span>';lista.appendChild(el);rolar()}
  if(!on&&el)el.remove();
  status.textContent=on?"digitando…":STATUS;
}
function travar(on){ocupado=on;botao.disabled=on;if(mic)mic.disabled=on;$("button",chips).forEach(function(b){b.disabled=on})}
// Botão do cabeçalho: a pessoa escolhe receber as respostas em voz ou só em texto. A escolha fica guardada neste navegador.
// Em qualquer modo, toda resposta tem o botão Ouvir.
var CHAVE_MODO="cm4ai:mentor_modo",modoBt=raiz.querySelector("[data-mentor-modo]"),modoVoz=false,dicaModo=false;
try{modoVoz=localStorage.getItem(CHAVE_MODO)==="1"}catch(e){}
function mostrarModo(){
  if(!modoBt)return;
  modoBt.setAttribute("aria-pressed",modoVoz?"true":"false");
  modoBt.querySelector("[data-modo-on]").hidden=!modoVoz;modoBt.querySelector("[data-modo-off]").hidden=modoVoz;
  var t=(modoVoz?"Respostas em voz":"Respostas em texto")+". Toque para ajustar o modo, a voz e a velocidade";
  modoBt.title=t;modoBt.setAttribute("aria-label",t);
}
// Painel do alto-falante: áudio ou texto, a voz, a velocidade e um teste.
var painel=null;
function nomeVoz(v){return String(v.name).replace(/^(Microsoft|Google)\s+/,"").replace(/\s*Online\s*\(Natural\)/i," (natural)").replace(/\s*-\s*Portuguese.*$/i,"").replace(/português do Brasil/i,"Google, português")+(String(v.lang).toLowerCase()==="pt-pt"?" · Portugal":"")}
function montarVozes(){
  if(!painel)return;var sel=painel.querySelector("[data-p-voz]");
  sel.innerHTML=vozesPt.length?vozesPt.map(function(v,i){return '<option value="'+esc(v.name)+'"'+(vozPt&&v.name===vozPt.name?" selected":"")+'>'+esc(nomeVoz(v))+(i===0?" · recomendada":"")+'</option>'}).join(""):'<option>Voz do aparelho</option>';
}
function marcarPainel(){
  if(!painel)return;
  $("[data-p-modo]",painel).forEach(function(b){b.setAttribute("aria-pressed",(b.getAttribute("data-p-modo")==="voz")===modoVoz?"true":"false")});
  $("[data-p-vel]",painel).forEach(function(b){b.setAttribute("aria-pressed",Number(b.getAttribute("data-p-vel"))===VEL?"true":"false")});
}
function abrirPainel(){
  if(painel){fecharPainel();return}
  painel=document.createElement("div");painel.className="zap__painel";painel.setAttribute("role","dialog");painel.setAttribute("aria-label","Preferências de voz");
  painel.innerHTML='<div class="zap__painel-t"><b>Como você quer conversar</b><button type="button" data-p-fechar aria-label="Fechar">✕</button></div>'+
    '<div class="zap__seg"><button type="button" data-p-modo="voz">Por áudio</button><button type="button" data-p-modo="texto">Por texto</button></div>'+
    '<label class="zap__painel-k" for="mentor-voz">Voz</label><select id="mentor-voz" data-p-voz></select>'+
    '<span class="zap__painel-k">Velocidade</span><div class="zap__seg">'+VELS.map(function(x){return '<button type="button" data-p-vel="'+x[1]+'">'+x[0]+'</button>'}).join("")+'</div>'+
    '<button type="button" class="zap__testar" data-p-testar>Testar a voz</button>'+
    '<small>As vozes são as do seu aparelho. No Edge, as vozes "natural" soam melhor.</small>';
  raiz.appendChild(painel);montarVozes();marcarPainel();
  painel.querySelector("[data-p-fechar]").addEventListener("click",fecharPainel);
  $("[data-p-modo]",painel).forEach(function(b){b.addEventListener("click",function(){escolherModo(b.getAttribute("data-p-modo")==="voz",true);marcarPainel()})});
  $("[data-p-vel]",painel).forEach(function(b){b.addEventListener("click",function(){VEL=Number(b.getAttribute("data-p-vel"));gravarPref("cm4ai:mentor_vel",String(VEL));marcarPainel();testarVoz()})});
  painel.querySelector("[data-p-voz]").addEventListener("change",function(ev){
    var n=ev.target.value;vozesPt.forEach(function(v){if(v.name===n)vozPt=v});NOME_VOZ=n;gravarPref("cm4ai:mentor_voz_nome",n);testarVoz()});
  painel.querySelector("[data-p-testar]").addEventListener("click",testarVoz);
}
function fecharPainel(){if(painel){painel.remove();painel=null}}
function testarVoz(){liberarVoz();lerEmVoz("Olá! É assim que eu vou conversar com você. Se preferir, troque a voz ou a velocidade.")}
if(modoBt&&TTS){
  modoBt.hidden=false;mostrarModo();
  modoBt.addEventListener("click",abrirPainel);
}
function escolherModo(voz,doPainel){
  modoVoz=!!voz;try{localStorage.setItem(CHAVE_MODO,modoVoz?"1":"0")}catch(e){}
  mostrarModo();var c=lista.querySelector(".zap__escolha");if(c)c.remove();
  if(!modoVoz)pararVoz();
  if(modoVoz&&doPainel)liberarVoz();
  if(modoVoz&&!doPainel){liberarVoz();var ms=lista.querySelectorAll(".zap__msg--mentor:not(.zap__digitando)"),ult=ms[ms.length-1];
    var b=ult&&ult.querySelector("[data-ouvir]");if(b)b.click()}
}
// Na primeira vez, a conversa pergunta como a pessoa quer conversar. Depois, vale o botão do alto-falante.
function perguntarModo(){
  if(!TTS||!modoBt)return;var salvo=null;try{salvo=localStorage.getItem(CHAVE_MODO)}catch(e){}
  if(salvo!==null||lista.querySelector(".zap__escolha"))return;
  var d=document.createElement("div");d.className="zap__escolha";
  d.innerHTML='<p>Como você prefere conversar com o mentor?</p><div><button type="button" data-escolha="voz">'+MIC.replace('width="20" height="20"','width="18" height="18"')+
    '<span>Por áudio</span></button><button type="button" data-escolha="texto"><span>Por texto</span></button></div>'+
    '<small>Por áudio, você fala no microfone e ouve as respostas. No alto-falante, no topo, você troca o modo, a voz e a velocidade.</small>';
  d.querySelector('[data-escolha="voz"]').addEventListener("click",function(){escolherModo(true)});
  d.querySelector('[data-escolha="texto"]').addEventListener("click",function(){escolherModo(false)});
  lista.appendChild(d);rolar();
}
function responderEmVoz(bal,porVoz){
  if(!modoVoz){
    if(porVoz&&TTS&&modoBt&&!dicaModo){dicaModo=true;aviso("Para ouvir as respostas em voz, toque no alto-falante, no topo da conversa, e escolha Por áudio.")}
    return;
  }
  var b=bal&&bal.querySelector("[data-ouvir]");if(b)b.click();
}
function falar(texto,abrindo,porVoz){
  if(ocupado)return;
  pararVoz();
  if(!abrindo){hist.push({papel:"pessoa",texto:texto});balao("pessoa",texto)}
  travar(true);digitando(true);
  chamar({acao:"mentor",tipo:TIPO||undefined,email:s.email,token:s.token,mensagens:hist.slice(-30)})
    .then(function(r){
      digitando(false);travar(false);
      if(!r||!r.ok){aviso(ERRO[(r&&r.erro)||"servico"]||ERRO.servico);if(!abrindo)hist.pop();return}
      hist.push({papel:"mentor",texto:r.resposta});var bm=balao("mentor",r.resposta,hhmm(r.hora));
      responderEmVoz(bm,porVoz);
    })
    .catch(function(){digitando(false);travar(false);aviso(ERRO.rede);if(!abrindo)hist.pop()});
}
// ---------- Mensagem de voz: segure o microfone para gravar e solte para enviar; um toque rápido grava até tocar em Enviar ----------
var mic=form.querySelector("[data-mentor-mic]"),grava=form.querySelector("[data-mentor-grava]"),
    gTempo=grava&&grava.querySelector("[data-grava-tempo]"),gDica=grava&&grava.querySelector("[data-grava-dica]"),
    gCancelar=grava&&grava.querySelector("[data-grava-cancelar]"),gEnviar=grava&&grava.querySelector("[data-grava-enviar]");
// O navegador transcreve a fala (Chrome, Edge e Safari), sem chave nem custo. Sem esse recurso, vale a transcrição do serviço, se estiver configurada.
var SR=window.SpeechRecognition||window.webkitSpeechRecognition||null;
var podeGravar=!!(mic&&(SR||(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&window.MediaRecorder)));
var reconhece=null,ditado="",parcial="",gravandoSR=false,parandoSR=false,erroSR="";
var ERRO_SR={"not-allowed":"Para falar com o mentor, permita o uso do microfone no navegador. Se preferir, escreva a mensagem.",
  "service-not-allowed":"O reconhecimento de voz está desligado neste aparelho. No iPhone e no Mac, ative o Ditado nos Ajustes. Se preferir, escreva a mensagem.",
  "network":"O navegador precisa de internet para transcrever a fala e não conseguiu agora. Tente de novo ou escreva a mensagem.",
  "audio-capture":"Nenhum microfone foi encontrado. Confira o microfone ou escreva a mensagem."};
var vozAtiva=!!SR,rec=null,fluxo=null,partes=[],inicio=0,relogio=null,cancelar=false,segurando=false,t0=0,MAXSEG=120;
function mmss(x){x=Math.max(0,Math.round(x));return Math.floor(x/60)+":"+("0"+(x%60)).slice(-2)}
function alternar(){if(!podeGravar||!vozAtiva){if(mic)mic.hidden=true;botao.hidden=false;return}var vazio=!campo.value.trim();mic.hidden=!vazio;botao.hidden=vazio}
function tipoAudio(){var t=["audio/webm;codecs=opus","audio/mp4","audio/webm","audio/ogg;codecs=opus"];
  for(var i=0;i<t.length;i++){try{if(MediaRecorder.isTypeSupported(t[i]))return t[i]}catch(e){}}return ""}
function travadoUI(trav){gDica.textContent=trav?"Toque em enviar ao terminar":"Solte para enviar";gEnviar.hidden=!trav;mic.hidden=trav}
function modoGravando(on,travado){
  form.classList.toggle("zap__barra--gravando",on);grava.hidden=!on;campo.hidden=on;botao.hidden=true;
  if(on){gTempo.textContent="0:00";travadoUI(travado)}else{mic.hidden=false;alternar()}
}
function comecarSR(){
  if(ocupado||reconhece)return Promise.resolve(false);
  ditado="";parcial="";erroSR="";cancelar=false;parandoSR=false;gravandoSR=true;
  var r=new SR();r.lang="pt-BR";r.continuous=true;r.interimResults=true;
  r.onresult=function(ev){
    var p="";
    for(var i=ev.resultIndex;i<ev.results.length;i++){var t=ev.results[i][0].transcript;if(ev.results[i].isFinal)ditado+=(ditado?" ":"")+t.trim();else p+=t}
    parcial=p.trim();var ver=(ditado+" "+parcial).trim();if(ver&&gDica)gDica.textContent=ver;
  };
  r.onerror=function(ev){var e=ev&&ev.error;if(e==="no-speech"||e==="aborted")return;erroSR=ERRO_SR[e]||ERRO.audio_api;parandoSR=true};
  r.onend=function(){
    if(reconhece===r&&gravandoSR&&!parandoSR){try{r.start();return}catch(e){}}  // o navegador parou num silêncio: continua ouvindo
    if(reconhece===r)fimSR();
  };
  try{r.start()}catch(e){gravandoSR=false;aviso(ERRO.audio_api);return Promise.resolve(false)}
  reconhece=r;inicio=Date.now();modoGravando(true,!segurando);
  relogio=setInterval(function(){var x=(Date.now()-inicio)/1000;gTempo.textContent=mmss(x);if(x>=MAXSEG)parar(false)},250);
  return Promise.resolve(true);
}
function fimSR(){
  clearInterval(relogio);
  var dur=(Date.now()-inicio)/1000,txt=(ditado+" "+parcial).replace(/\s+/g," ").trim(),err=erroSR;
  reconhece=null;gravandoSR=false;erroSR="";modoGravando(false);
  if(cancelar)return;
  if(err){aviso(err);return}
  if(!txt){aviso(ERRO.audio_vazio);return}
  falar("🎤 Áudio · "+mmss(Math.max(1,dur))+"\n"+txt,false,true);
}
function comecar(){
  if(SR)return comecarSR();
  if(ocupado||rec)return Promise.resolve(false);
  return navigator.mediaDevices.getUserMedia({audio:true}).then(function(st){
    fluxo=st;partes=[];cancelar=false;var mt=tipoAudio();
    try{rec=mt?new MediaRecorder(st,{mimeType:mt}):new MediaRecorder(st)}catch(e){rec=new MediaRecorder(st)}
    rec.ondataavailable=function(ev){if(ev.data&&ev.data.size)partes.push(ev.data)};
    rec.onstop=terminar;rec.start(250);inicio=Date.now();
    modoGravando(true,!segurando);
    relogio=setInterval(function(){var x=(Date.now()-inicio)/1000;gTempo.textContent=mmss(x);if(x>=MAXSEG)parar(false)},250);
    return true;
  }).catch(function(){aviso("Para gravar, permita o uso do microfone no navegador. Se preferir, escreva a mensagem.");return false});
}
function parar(cancela){
  if(reconhece){
    var r=reconhece;cancelar=!!cancela;parandoSR=true;
    try{if(cancela)r.abort();else r.stop()}catch(e){fimSR();return}
    setTimeout(function(){if(reconhece===r)fimSR()},3000);   // garantia, se o navegador não avisar o fim
    return;
  }
  if(!rec||rec.state==="inactive")return;cancelar=!!cancela;try{rec.stop()}catch(e){}
}
function terminar(){
  clearInterval(relogio);var dur=(Date.now()-inicio)/1000,mt=(rec&&rec.mimeType)||"audio/webm";
  if(fluxo)fluxo.getTracks().forEach(function(t){t.stop()});rec=null;fluxo=null;modoGravando(false);
  if(cancelar)return;
  if(dur<1){aviso("Áudio muito curto. Segure o microfone enquanto fala.");return}
  var fr=new FileReader();fr.onload=function(){falarAudio(String(fr.result).split(",")[1],mt,dur)};fr.readAsDataURL(new Blob(partes,{type:mt}));
}
function falarAudio(b64,mt,dur){
  if(ocupado)return;
  var rot="🎤 Áudio · "+mmss(dur),bal=balao("pessoa",rot+"\n");
  travar(true);digitando(true);status.textContent="ouvindo o áudio…";
  chamar({acao:"mentor",tipo:TIPO||undefined,email:s.email,token:s.token,mensagens:hist.slice(-30),audio:{b64:b64,mime:mt,dur:Math.round(dur)}})
    .then(function(r){
      digitando(false);travar(false);
      if(!r||!r.ok){bal.remove();aviso(ERRO[(r&&r.erro)||"servico"]||ERRO.servico);return}
      var t=(r.rotulo||rot)+"\n"+r.transcricao;hist.push({papel:"pessoa",texto:t});
      bal.querySelector(".zap__txt").innerHTML=corpoAudio((r.rotulo||rot).split(" · ")[1],r.transcricao);
      hist.push({papel:"mentor",texto:r.resposta});responderEmVoz(balao("mentor",r.resposta,hhmm(r.hora)),true);
    })
    .catch(function(){digitando(false);travar(false);bal.remove();aviso(ERRO.rede)});
}
if(mic){
  alternar();campo.addEventListener("input",alternar);
  mic.addEventListener("contextmenu",function(ev){ev.preventDefault()});
  mic.addEventListener("pointerdown",function(ev){
    ev.preventDefault();if(ocupado||rec||reconhece)return;segurando=true;t0=Date.now();
    pararVoz();liberarVoz();                // o microfone não ouve o próprio mentor
    try{mic.setPointerCapture(ev.pointerId)}catch(e){}
    comecar().then(function(ok){if(ok&&!segurando)travadoUI(true)});
  });
  function soltar(){
    if(!segurando)return;segurando=false;
    if(!rec&&!reconhece)return;           // a permissão ainda estava sendo pedida: a gravação segue até tocar em Enviar
    if(Date.now()-t0<600){travadoUI(true);return}
    parar(false);
  }
  mic.addEventListener("pointerup",soltar);mic.addEventListener("pointercancel",soltar);window.addEventListener("pointerup",soltar);
  gCancelar.addEventListener("click",function(){parar(true)});
  gEnviar.addEventListener("click",function(){parar(false)});
}
if(!s){
  aviso('Para conversar com o mentor, entre com o seu e-mail e o seu código de quatro números. <a class="btn" href="index.html">Entrar no Meu mapa</a>');
  form.hidden=true;chips.hidden=true;return;
}
// Histórico: a conversa continua de onde parou, em qualquer dispositivo.
aviso("Carregando a conversa…");
chamar({acao:"mentor_historico",tipo:TIPO||undefined,email:s.email,token:s.token}).then(function(r){
  lista.innerHTML="";
  if(r&&r.ok&&r.voz){vozAtiva=true;if(mic)alternar()}
  if(r&&r.ok&&r.mensagens&&r.mensagens.length){
    // Limpar conversa: some só da tela; o mentor continua recebendo o histórico como contexto.
    var mk=null,desde=-1;try{mk=localStorage.getItem(CHAVE_LIMPO)}catch(e){}
    if(mk){for(var i=r.mensagens.length-1;i>=0;i--){if(marca(r.mensagens[i])===mk){desde=i;break}}}
    if(desde>=0)aviso(AVISO_LIMPO);
    r.mensagens.forEach(function(m,i){hist.push({papel:m.papel,texto:m.texto});if(i>desde)balao(m.papel,m.texto,hhmm(m.hora));else if(m.papel==="mentor")avisarRede(separar(m.texto).rede)});
    perguntarModo();
  }else if(r&&r.erro==="sessao"){aviso(ERRO.sessao);form.hidden=true;chips.hidden=true}
  else{perguntarModo();falar("",true)}
}).catch(function(){lista.innerHTML="";aviso(ERRO.rede)});
if(limpar)limpar.addEventListener("click",function(){
  if(!hist.length||ocupado)return;
  if(!window.confirm("Limpar a conversa da tela? O mentor continua lembrando do que vocês conversaram."))return;
  pararVoz();try{localStorage.setItem(CHAVE_LIMPO,marca(hist[hist.length-1]))}catch(e){}
  lista.innerHTML="";aviso(AVISO_LIMPO);
});
form.addEventListener("submit",function(ev){ev.preventDefault();var t=campo.value.trim();if(!t||ocupado)return;campo.value="";ajustar();falar(t)});
campo.addEventListener("keydown",function(ev){if(ev.key==="Enter"&&!ev.shiftKey){ev.preventDefault();form.requestSubmit?form.requestSubmit():form.dispatchEvent(new Event("submit"))}});
function ajustar(){campo.style.height="auto";campo.style.height=Math.min(campo.scrollHeight,140)+"px";if(mic)alternar()}
campo.addEventListener("input",ajustar);
$("[data-chip]",chips).forEach(function(b){b.addEventListener("click",function(){falar(b.getAttribute("data-chip"))})});
})();
