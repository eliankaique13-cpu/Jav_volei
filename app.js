/* app.js — arquivo separado, carregado pelo index.html depois do supabase.js (sem CDN). */
(function(){
  "use strict";
  var SUPABASE_URL = "https://xjztpjuggoxmdcbqmtws.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_mu4vIPSxKWNNe9e_lWt5xw_i1G84CTh";
  var sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) : null;

  var usuario = null, perfil = null, jogo = null;
  var presencas = [], perfisPorId = {}, pagamentos = [], avisos = [];
  var formatoTimes = 4, timesSorteados = null, notaFeedback = 0, viewAtual = "inicio";
  var linkGrupo = null, chavePix = null;
  var nivelPainelEditado = false, enviandoPedidoNivel = false, pedidoNivelPendente = null;
  var historicoMembro = null, historicoErro = null, carregandoHistorico = false;
  var sorteiosSalvos = [], sorteiosErro = null, salvandoSorteio = false, sorteioAtualSalvo = false;
  var listaLiberacao = null, listaLiberacaoErro = null;
  var meuContato = null, meuContatoErro = null;
  var aniversariantesMes = [], aniversariantesErro = null;
  var fotoUrls = {}, fotoUrlsExpira = {}, fotoUrlsErro = null, promovidoAvisoFechadoId = null;

  function $(id){ return document.getElementById(id); }
  function esc(t){ var d=document.createElement("div"); d.textContent = t==null?"":String(t); return d.innerHTML; }
  function ehAdm(){ return perfil && (perfil.papel==="adm" || perfil.papel==="master") && perfil.status==="aprovado"; }
  function ehMaster(){ return perfil && perfil.papel==="master" && perfil.status==="aprovado"; }
  function primeiroNome(n){ return String(n||"").trim().split(/\s+/)[0] || "jogador"; }
  function rotuloNivel(n){ return {iniciante:"Iniciante",intermediario:"Intermediário",avancado:"Avançado"}[n] || n || "—"; }
  function nivelSolicitadoDe(m){
    var x = /para=(iniciante|intermediario|avancado)/.exec((m && m.texto) || "");
    return x ? x[1] : null;
  }
  function rotuloPosicao(p){ return {levantador:"Levantador",ponteiro:"Ponteiro",central:"Central",oposto:"Oposto",libero:"Líbero","ainda nao sei":"Ainda não sei"}[p] || p || "—"; }
  function rotuloTipo(t){ return t==="mensalista" ? "Mensalista" : "Avulso"; }
  function valorDe(p){ return p && p.tipo==="mensalista" ? 10 : 3; }
  // Vínculo pelo pagamento: R$ 10 (mensalidade) vira mensalista automático;
  // R$ 3 (a sexta) mantém/volta avulso. A trava de verdade é o gatilho no
  // banco (supabase-mensalista-automatico.sql); a tela reforça na hora.
  function tipoPeloPagamento(valor){ return Number(valor) >= 10 ? "mensalista" : "avulso"; }
  function mesReferenciaDoJogo(){ return jogo ? String(jogo.data).slice(0,7) + "-01" : null; }
  function reais(v){ return "R$ " + Number(v||0).toFixed(2).replace(".",","); }

  function hojeSP(){
    try { return new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}); }
    catch(e){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
  }
  function parseData(iso){ var p=String(iso).split("-"); return new Date(Date.UTC(+p[0],+p[1]-1,+p[2])); }
  function isoDe(d){ return d.toISOString().slice(0,10); }
  function proximaSextaISO(){
    var d = parseData(hojeSP());
    var diff = (5 - d.getUTCDay() + 7) % 7; // 0 = hoje é sexta
    d.setUTCDate(d.getUTCDate()+diff);
    return isoDe(d);
  }
  var DIAS = ["domingo","segunda-feira","terça-feira","quarta-feira","quinta-feira","sexta-feira","sábado"];
  function fmtData(iso){
    if(!iso) return "—";
    var d = parseData(iso), p = String(iso).split("-");
    return DIAS[d.getUTCDay()] + ", " + p[2] + "/" + p[1] + "/" + p[0];
  }
  function fmtDataCurta(iso){ if(!iso) return "—"; var p=String(iso).split("-"); return p[2]+"/"+p[1]; }
  function fmtHora(h){ return h ? String(h).slice(0,5).replace(":00","h").replace(":","h") : "19h"; }
  function fmtQuando(ts){
    if(!ts) return "";
    try { return new Date(ts).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}); }
    catch(e){ return ""; }
  }

  /* ---------- Aniversário: data completa privada, dia/mês pros membros ---------- */
  var MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  function mascaraDataNascimento(el){
    if(!el) return;
    el.addEventListener("input", function(){
      var v = el.value.replace(/\D/g,"").slice(0,8);
      if(v.length>4) v = v.slice(0,2)+"/"+v.slice(2,4)+"/"+v.slice(4);
      else if(v.length>2) v = v.slice(0,2)+"/"+v.slice(2);
      el.value = v;
      validarCampoNascimento(el, false);
    });
    el.addEventListener("blur", function(){ validarCampoNascimento(el, true); });
  }
  function analisarDataNascimento(texto, obrigatoria){
    var v = String(texto||"").trim();
    if(!v){
      return obrigatoria
        ? {ok:false, erro:"Falta a data de nascimento. Digita no formato DD/MM/AAAA, por exemplo 05/03/1998."}
        : {ok:true, iso:null};
    }
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
    if(!m) return {ok:false, erro:"Data de nascimento incompleta. Digita dia, mês e ano no formato DD/MM/AAAA, por exemplo 05/03/1998."};
    var dia=+m[1], mes=+m[2], ano=+m[3];
    var d = new Date(Date.UTC(ano,mes-1,dia));
    if(ano<1900 || d.getUTCFullYear()!==ano || d.getUTCMonth()!==mes-1 || d.getUTCDate()!==dia){
      return {ok:false, erro:"Essa data de nascimento não existe no calendário. Confere dia, mês e ano e digita de novo."};
    }
    var iso = m[3]+"-"+m[2]+"-"+m[1];
    if(iso>hojeSP()) return {ok:false, erro:"A data de nascimento não pode estar no futuro. Confere o ano e digita de novo."};
    return {ok:true, iso:iso, dia:dia, mes:mes, ano:ano};
  }
  function validarCampoNascimento(el, mostrarErro){
    if(!el) return {ok:true, iso:null};
    var obrigatoria = el.required || el.id==="cad-nascimento" || el.id==="comp-nascimento";
    var r = analisarDataNascimento(el.value, obrigatoria);
    var erroEl = $(el.id+"-erro");
    if(erroEl){
      erroEl.textContent = (!r.ok && (mostrarErro || el.value.trim())) ? r.erro : "";
      erroEl.className = "campo-erro" + ((!r.ok && (mostrarErro || el.value.trim())) ? " show" : "");
    }
    el.setCustomValidity(r.ok ? "" : r.erro);
    el.setAttribute("aria-invalid", r.ok ? "false" : "true");
    return r;
  }
  function fmtDataNascimento(iso){
    if(!iso) return "—";
    var p=String(iso).slice(0,10).split("-");
    return p.length===3 ? p[2]+"/"+p[1]+"/"+p[0] : String(iso);
  }
  function mesAtualSP(){ return +hojeSP().slice(5,7); }
  function diaAtualSP(){ return +hojeSP().slice(8,10); }
  function idadeQueFaz(iso){
    var ano=+String(iso).slice(0,4), anoAtual=+hojeSP().slice(0,4);
    return anoAtual-ano;
  }

  /* ---------- Liberação semiautomática da lista ----------
     Domingo: aguardando. Segunda: só o Master autoriza e libera.
     O registro fica em configuracoes.lista_liberacao; jogos.status
     continua sendo a trava que o banco já usa pra presença. */
  function segundaDaSemanaISO(dataJogo){
    var d = parseData(dataJogo || proximaSextaISO());
    var voltar = (d.getUTCDay() + 6) % 7; // segunda = começo da semana
    d.setUTCDate(d.getUTCDate() - voltar);
    return isoDe(d);
  }
  function agoraSP(){
    try{
      var partes = new Intl.DateTimeFormat("en-CA",{
        timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit",
        hour:"2-digit", minute:"2-digit", hourCycle:"h23"
      }).formatToParts(new Date());
      var m={}; partes.forEach(function(x){ m[x.type]=x.value; });
      return m.year+"-"+m.month+"-"+m.day+"T"+m.hour+":"+m.minute;
    }catch(e){ return hojeSP()+"T00:00"; }
  }
  function prazoConfirmacaoISO(dataJogo){
    var d=parseData(dataJogo || proximaSextaISO());
    d.setUTCDate(d.getUTCDate()-1); // quinta-feira, véspera da sexta
    return isoDe(d);
  }
  function configListaDoJogo(){
    if(!jogo || !listaLiberacao) return null;
    if(listaLiberacao.jogo_id && listaLiberacao.jogo_id === jogo.id) return listaLiberacao;
    if(!listaLiberacao.jogo_id && listaLiberacao.data === jogo.data) return listaLiberacao;
    return null;
  }
  function estadoLista(){
    var dataJogo = jogo ? jogo.data : proximaSextaISO();
    var segunda = segundaDaSemanaISO(dataJogo);
    var chegouSegunda = hojeSP() >= segunda;
    var cfg = configListaDoJogo();
    var prazoData = prazoConfirmacaoISO(dataJogo);
    var base = {
      dataJogo:dataJogo, segunda:segunda, chegouSegunda:chegouSegunda,
      cfg:cfg, aberta:false, aguardando:false, liberada:false,
      prazoData:prazoData,
      prazoTexto:"quinta-feira, " + fmtData(prazoData) + ", às 20h",
      prazoEncerrado: agoraSP() > prazoData + "T20:00",
      prazoReaberto: !!(cfg && cfg.prazo_reaberto === true),
      confirmacaoAberta:false
    };
    if(!jogo){
      base.codigo = "sem-jogo"; base.aguardando = true;
      base.rotulo = "Lista ainda não criada · aguardando o Master";
      return base;
    }
    if(listaLiberacaoErro){
      base.codigo = "erro"; base.aguardando = true;
      base.rotulo = "Não consegui conferir a liberação";
      return base;
    }
    if(cfg && cfg.estado === "aguardando"){
      base.codigo = "aguardando"; base.aguardando = true;
      base.rotulo = "Aguardando autorização do Master";
      return base;
    }
    if(cfg && cfg.estado === "liberada"){
      base.liberada = true;
      if(jogo.status === "aberto"){
        base.codigo = "liberada"; base.aberta = true;
        base.confirmacaoAberta = !base.prazoEncerrado || base.prazoReaberto;
        base.rotulo = base.prazoEncerrado
          ? (base.prazoReaberto ? "Lista liberada · prazo reaberto pela administração" : "Lista liberada · confirmações encerradas quinta 20h")
          : "Lista liberada · confirma até quinta 20h";
      } else {
        base.codigo = "liberada-fechada"; base.rotulo = "Liberada pelo Master · lista fechada";
      }
      return base;
    }
    if(jogo.status === "aberto"){
      // Lista antiga, já aberta antes desta regra: não fecha sozinha.
      base.codigo = "liberada"; base.aberta = true; base.liberada = true; base.legada = true;
      base.confirmacaoAberta = !base.prazoEncerrado || base.prazoReaberto;
      base.rotulo = base.prazoEncerrado
        ? (base.prazoReaberto ? "Lista liberada · prazo reaberto pela administração" : "Lista liberada · confirmações encerradas quinta 20h")
        : "Lista liberada · confirma até quinta 20h";
      return base;
    }
    base.codigo = "aguardando"; base.aguardando = true;
    base.rotulo = "Aguardando autorização do Master";
    return base;
  }
  function textoAguardandoLista(estado){
    estado = estado || estadoLista();
    if(estado.codigo === "erro"){
      return "⚠️ Não consegui conferir se o Master já liberou a lista. Recarrega a página ou toca em Atualizar — por segurança, confirmar presença fica desligado até conferir.";
    }
    if(estado.codigo === "sem-jogo"){
      return "⏳ O próximo baba está previsto pra sexta-feira, " + fmtData(estado.dataJogo) +
        ", mas a lista ainda não foi criada no sistema. Ela abre na segunda-feira, " + fmtData(estado.segunda) +
        ", depois que o jogo for criado e o Master autorizar — ninguém confirma antes.";
    }
    if(!estado.chegouSegunda){
      return "⏳ A lista abre na segunda-feira, " + fmtData(estado.segunda) +
        ", depois que o Master autorizar. No domingo ela fica só aguardando autorização — ninguém confirma antes.";
    }
    return "⏳ A segunda-feira já chegou, mas a lista ainda aguarda autorização do Master. Assim que ele liberar, o botão de confirmar presença acende aqui.";
  }
  function motivoNaoAutorizar(estado){
    estado = estado || estadoLista();
    var motivos = [];
    if(!jogo) motivos.push("primeiro cria o jogo da sexta, que nasce aguardando liberação");
    if(!ehMaster()) motivos.push("só Master autoriza a liberação da lista — ADM comum não autoriza");
    if(jogo && !estado.chegouSegunda) motivos.push("a liberação só pode sair a partir de segunda-feira, " + fmtData(estado.segunda));
    if(estado.aberta) motivos.push("a lista já está liberada");
    if(estado.codigo === "liberada-fechada") motivos.push("o Master já autorizou; agora é só reabrir a lista");
    return motivos;
  }

  var toastTimer = null;
  function toast(texto){
    var el = $("toast"); el.textContent = texto; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function(){ el.classList.remove("show"); }, 4200);
  }
  function mostrarMsg(tipo, texto, detalhe){
    var el = $("msg"); el.className = "show " + tipo; el.textContent = texto;
    if(detalhe){ var s=document.createElement("small"); s.textContent = "Detalhe: " + detalhe; el.appendChild(s); }
    el.scrollIntoView({behavior:"smooth", block:"center"});
  }
  function limparMsg(){ $("msg").className=""; $("msg").textContent=""; }
  function feedback(id, texto, warn){
    var el = $(id); if(!el) return;
    el.textContent = texto; el.className = "feedback show" + (warn ? " warn" : "");
  }
  function traduzirErro(error){
    var m = (error && error.message) ? error.message : String(error||"");
    var b = m.toLowerCase();
    if(b.indexOf("provider is not enabled")>-1 || b.indexOf("unsupported provider")>-1 || b.indexOf("provider not enabled")>-1) return "O login com Google ainda não foi ativado pela administração. Por enquanto entra com e-mail e senha, na aba Entrar.";
    if(b.indexOf("invalid login credentials")>-1) return "E-mail ou senha não conferem. Confira e tente de novo.";
    if(b.indexOf("already registered")>-1 || b.indexOf("already been registered")>-1) return "Esse e-mail já tem conta. Use a aba Entrar.";
    if(b.indexOf("email not confirmed")>-1) return "O e-mail ainda não foi confirmado. Abra a caixa de entrada, toque no link de confirmação e depois entre por aqui.";
    if(b.indexOf("password")>-1 && (b.indexOf("least")>-1||b.indexOf("weak")>-1||b.indexOf("short")>-1)) return "Senha muito curta ou fraca. Use pelo menos 6 caracteres.";
    if(b.indexOf("rate limit")>-1 || b.indexOf("too many")>-1) return "Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.";
    if(b.indexOf("invalid email")>-1 || b.indexOf("unable to validate email")>-1) return "Esse e-mail não parece válido. Confira a digitação.";
    if(b.indexOf("failed to fetch")>-1 || b.indexOf("network")>-1) return "Não consegui falar com o banco do clube. Confira a internet e tente de novo.";
    if(b.indexOf("nao esta aberta")>-1 || b.indexOf("não está aberta")>-1) return "A lista deste jogo não está aberta. Fala com o ADM ⚜️.";
    if(b.indexOf("duplicate key")>-1 || b.indexOf("already exists")>-1) return "Você já está nessa lista — esse registro já existe.";
    if(b.indexOf("row-level security")>-1 || b.indexOf("violates row-level")>-1) return "O banco recusou pelas regras de acesso. Se teu cadastro ainda não foi aprovado, é por isso — espera o ADM ⚜️ liberar.";
    if(b.indexOf("foto_path")>-1 || b.indexOf("avatares")>-1 || b.indexOf("bucket")>-1) return "A área de foto de perfil ainda não foi ativada no banco pela administração. Sem foto, o site mostra as iniciais do nome.";
    if(b.indexOf("quinta")>-1 && b.indexOf("20h")>-1) return "As confirmações encerraram na quinta-feira, 20h. Só ADM ou Master pode reabrir depois do prazo.";
    if(b.indexOf("data_nascimento")>-1 || b.indexOf("aniversariantes_do_mes")>-1) return "O campo de aniversário ainda não foi ativado no banco pela administração. Tua conta pode ter sido criada; fala com o Master pra ativar e completar o cadastro.";
    if(b.indexOf("check constraint")>-1) return "Algum campo ficou fora do combinado. Confira nome, data de nascimento, telefone e emergência e tente de novo.";
    return "Algo deu errado. O detalhe está logo abaixo — se travar aqui, manda um print pro ADM ⚜️.";
  }
  function erroMsg(error){ mostrarMsg("erro", traduzirErro(error), error && error.message); }

  function mostrarTela(id){
    ["tela-carregando","tela-acesso","tela-pendente","tela-completar","tela-nova-senha"].forEach(function(t){
      $(t).classList.toggle("active", t===id);
    });
    if(id){ $("app").hidden = true; $("bottom-nav").hidden = true; $("painel-adm-row").hidden = true; document.body.classList.add("nao-logado"); }
  }
  function irPara(view, scrollId){
    if(view==="regras"){ view="clube"; scrollId=scrollId||"regras-card"; }
    if(view==="adm"){ window.location.href="adm.html"; return; }
    viewAtual = view;
    ["inicio","lista","times","clube","perfil"].forEach(function(v){
      $("view-"+v).classList.toggle("active", v===view);
    });
    document.querySelectorAll("#bottom-nav button").forEach(function(b){
      if(b.getAttribute("data-view")===view) b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    });
    if(scrollId && $(scrollId)) $(scrollId).scrollIntoView({behavior:"smooth",block:"start"});
    else window.scrollTo({top:0});
  }

  /* ---------- Dados ---------- */
  function buscarJogoEAvisos(){
    return Promise.all([
      sb.from("jogos").select("*").gte("data", hojeSP()).neq("status","cancelado").order("data",{ascending:true}).limit(1),
      sb.from("avisos").select("*").order("criado_em",{ascending:false}).limit(10)
    ]).then(function(rs){
      if(rs[0].error) throw rs[0].error;
      jogo = (rs[0].data && rs[0].data[0]) || null;
      avisos = (!rs[1].error && rs[1].data) || [];
    });
  }
  function buscarPerfisLista(){
    return sb.from("perfis").select("id,nome,nivel,posicao,tipo,papel,status,foto_path")
      .then(function(r){
        if(!r.error) return r;
        // Coluna de foto ainda não ativada no banco: lista continua, com iniciais.
        return sb.from("perfis").select("id,nome,nivel,posicao,tipo,papel,status");
      });
  }
  function buscarLista(){
    if(!jogo){ presencas=[]; pagamentos=[]; return Promise.resolve(); }
    return Promise.all([
      sb.from("presencas").select("*").eq("jogo_id", jogo.id).order("confirmado_em",{ascending:true}),
      buscarPerfisLista(),
      sb.from("pagamentos").select("*").eq("status","pago")
    ]).then(function(rs){
      if(rs[0].error) throw rs[0].error;
      presencas = rs[0].data || [];
      perfisPorId = {};
      ((rs[1].data)||[]).forEach(function(p){ perfisPorId[p.id]=p; });
      pagamentos = (!rs[2].error && rs[2].data) || [];
      return buscarFotosPerfis(Object.keys(perfisPorId).map(function(id){ return perfisPorId[id]; }));
    });
  }
  function iniciaisNome(nome){
    var partes=String(nome||"?").trim().split(/\s+/).filter(Boolean);
    if(!partes.length) return "?";
    var ini=partes[0].charAt(0);
    if(partes.length>1) ini+=partes[partes.length-1].charAt(0);
    return ini.toUpperCase();
  }
  function htmlAvatar(p, grande){
    var nome=p && p.nome ? p.nome : "Jogador";
    var caminho=p && p.foto_path ? p.foto_path : null;
    var url=caminho ? fotoUrls[caminho] : null;
    return '<span class="avatar'+(grande?' avatar-grande':'')+'" aria-hidden="true">'+
      (url ? '<img src="'+esc(url)+'" alt="" loading="lazy" data-foto-caminho="'+esc(caminho)+'" onerror="renovarFotoPerfil(this)" />' : esc(iniciaisNome(nome)))+'</span>';
  }
  // Link assinado da foto vale 1 hora: renova com margem de 5 min,
  // senão a imagem quebra e voltam as iniciais.
  window.renovarFotoPerfil = function(img){
    if(!img || img.dataset.renovou) return;
    img.dataset.renovou = "1";
    var caminho = img.dataset.fotoCaminho;
    if(!caminho) return;
    delete fotoUrls[caminho]; delete fotoUrlsExpira[caminho];
    buscarFotosPerfis([{foto_path:caminho}]).then(function(){ renderTudo(); });
  };
  function buscarFotosPerfis(lista){
    var caminhos=[], agora=Date.now();
    (lista||[]).forEach(function(p){
      if(p && p.foto_path && (!fotoUrls[p.foto_path] || !fotoUrlsExpira[p.foto_path] || fotoUrlsExpira[p.foto_path]-agora<5*60*1000) && caminhos.indexOf(p.foto_path)<0) caminhos.push(p.foto_path);
    });
    if(!caminhos.length || !sb.storage) return Promise.resolve();
    return sb.storage.from("avatares").createSignedUrls(caminhos, 3600)
      .then(function(r){
        if(r.error) throw r.error;
        (r.data||[]).forEach(function(item){
          if(item && item.path && item.signedUrl){ fotoUrls[item.path]=item.signedUrl; fotoUrlsExpira[item.path]=Date.now()+3600*1000; }
        });
        fotoUrlsErro=null;
      })
      .catch(function(e){ fotoUrlsErro=e; /* sem foto assinada, ficam as iniciais */ });
  }
  function subirPrimeiroEsperaSeVaga(){
    // A trava de verdade é o gatilho no banco (SQL preparado): cancelou,
    // o primeiro da espera sobe sozinho. Isto aqui é só reforço na tela,
    // pra quando quem cancelou é ADM/Master e o banco ainda não tem o gatilho.
    if(!jogo) return Promise.resolve(null);
    return buscarLista().then(function(){
      var fila=espera(), conf=confirmados();
      if(!fila.length || conf.length>=(jogo.vagas||24)) return null;
      var primeiro=fila[0];
      var nome=nomeDe(primeiro.perfil_id);
      return sb.from("presencas").update({
          espera:false, promovido_de_espera:true, promovido_em:new Date().toISOString()
        }).eq("id",primeiro.id)
        .then(function(r){
          if(r.error){
            return sb.from("presencas").update({espera:false}).eq("id",primeiro.id)
              .then(function(q){ if(q.error) throw q.error; return nome; });
          }
          return nome;
        })
        .then(function(nomeSubiu){ return buscarLista().then(function(){ return nomeSubiu; }); })
        .catch(function(){ return buscarLista().then(function(){
          var agora=presencas.filter(function(x){ return x.id===primeiro.id; })[0];
          return agora && !agora.espera ? nome : null;
        }); });
    });
  }
  function pagosDoJogo(){
    var set = {};
    if(!jogo) return set;
    var mes = String(jogo.data).slice(0,7);
    pagamentos.forEach(function(pg){
      if(pg.jogo_id===jogo.id || (pg.mes_referencia && String(pg.mes_referencia).slice(0,7)===mes)) set[pg.perfil_id]=pg;
    });
    return set;
  }
  function confirmados(){ return presencas.filter(function(p){ return !p.espera; }); }
  function espera(){ return presencas.filter(function(p){ return p.espera; }); }
  function minhaPresenca(){ return presencas.filter(function(p){ return perfil && p.perfil_id===perfil.id; })[0] || null; }
  function nomeDe(id){ var p=perfisPorId[id]; return p ? p.nome : "Jogador"; }

  function renderAvisos(elId, limite){
    var el = $(elId); if(!el) return;
    el.innerHTML = avisos.slice(0, limite||10).map(function(a){
      return '<div class="notice"><h3>'+esc(a.titulo)+'</h3><p>'+esc(a.texto)+'</p><p class="when">'+esc(fmtQuando(a.criado_em))+'</p></div>';
    }).join("");
  }

  /* ---------- Início / Lista ---------- */
  function htmlAcaoPresenca(semAviso){
    var minha = minhaPresenca();
    var estado = estadoLista();
    if(!jogo){
      var admBtn = ehAdm() ? '<p class="hint">ADM: cria o jogo no Painel ADM (adm.html).</p>' : '';
      return (semAviso ? '' : '<div class="empty">' + esc(textoAguardandoLista(estado)) + '</div>')
        +'<div class="btn-row"><button class="btn btn-primary" type="button" disabled>✅ Confirmar presença</button>'
        +'<button class="btn btn-ghost" type="button" disabled>❌ Cancelar minha inscrição</button></div>'
        +'<p class="hint">Botões desligados porque a lista ainda não foi criada/liberada. Confirmar acende na segunda-feira, depois que o Master autorizar; cancelar só acende pra quem já está na lista.</p>'+admBtn;
    }
    if(estado.aguardando){
      return (semAviso
          ? (minha ? '<div class="feedback show warn">Teu nome já aparece '+(minha.espera?'na lista de espera.':'entre os confirmados.')+'</div>' : '')
          : '<div class="empty">' + esc(textoAguardandoLista(estado)) +
            (minha ? ' Teu nome já aparece '+(minha.espera?'na lista de espera.':'entre os confirmados.') : '') + '</div>')
        +'<div class="btn-row"><button class="btn btn-primary" type="button" disabled>✅ Confirmar presença</button>'
        +(minha
          ? '<button class="btn btn-ghost" type="button" data-acao="retirar">❌ Cancelar minha inscrição</button>'
          : '<button class="btn btn-ghost" type="button" disabled>❌ Cancelar minha inscrição</button>')
        +'</div>'
        +'<p class="hint">Botão de confirmar desligado porque a lista está aguardando autorização do Master. ADM comum não libera — só o Master, a partir de segunda-feira.'+(minha ? '' : ' Cancelar fica desligado porque teu nome ainda não está na lista.')+'</p>';
    }
    if(!estado.aberta){
      return (semAviso
          ? (minha ? '<div class="feedback show warn">Teu nome '+(minha.espera?'está na lista de espera.':'está confirmado ✅.')+'</div>' : '')
          : '<div class="empty">🔒 A lista de <strong>'+esc(fmtData(jogo.data))+'</strong> foi liberada pelo Master, mas está <strong>fechada</strong> agora.'+(minha ? ' Teu nome '+(minha.espera?'está na lista de espera.':'está confirmado ✅.') : ' Teu nome não está na lista.')+'</div>')
        +'<div class="btn-row"><button class="btn btn-primary" type="button" disabled>✅ Confirmar presença</button>'
        +(minha
          ? '<button class="btn btn-ghost" type="button" data-acao="retirar">❌ Cancelar minha inscrição</button>'
          : '<button class="btn btn-ghost" type="button" disabled>❌ Cancelar minha inscrição</button>')
        +'</div><p class="hint">Botão de confirmar desligado porque a lista foi fechada depois da liberação. Se reabrir, ele acende de novo.'+(minha ? '' : ' Cancelar fica desligado porque teu nome não está na lista.')+'</p>';
    }
    if(minha && !minha.espera){
      return '<div class="feedback show">✅ Presença confirmada pra '+esc(fmtData(jogo.data))+'! Chega 15 min antes pra montar a rede.</div>'
        +'<div class="btn-row"><button class="btn btn-primary" type="button" disabled>✅ Presença já confirmada</button>'
        +'<button class="btn btn-ghost" type="button" data-acao="retirar">❌ Cancelar minha inscrição</button>'
        +'<button class="btn btn-navy" type="button" data-go="lista">📋 Ver a lista</button></div>'
        +'<p class="hint">Botão de confirmar desligado porque tua presença já está confirmada.</p>';
    }
    if(minha && minha.espera){
      var pos = espera().map(function(p){return p.perfil_id;}).indexOf(perfil.id)+1;
      return '<div class="feedback show warn">⏳ Você está na lista de espera (posição '+pos+'). Se alguém cancelar, você sobe sozinho pra lista — e o aviso aparece no teu painel.</div>'
        +'<div class="btn-row"><button class="btn btn-primary" type="button" disabled>⏳ Na lista de espera</button>'
        +'<button class="btn btn-ghost" type="button" data-acao="retirar">❌ Cancelar minha inscrição</button>'
        +'<button class="btn btn-navy" type="button" data-go="lista">📋 Ver a lista</button></div>'
        +'<p class="hint">Botão de confirmar desligado porque você já está na lista de espera — se abrir vaga, você sobe sozinho.</p>';
    }
    if(estado.prazoEncerrado && !estado.prazoReaberto){
      return (semAviso ? '' : '<div class="feedback show warn">🔒 As confirmações encerraram na '+esc(estado.prazoTexto)+'. Teu nome não entrou nesta lista.</div>')
        +'<div class="btn-row"><button class="btn btn-primary" type="button" disabled>✅ Confirmar presença</button>'
        +'<button class="btn btn-ghost" type="button" disabled>❌ Cancelar minha inscrição</button>'
        +'<button class="btn btn-navy" type="button" data-go="lista">📋 Ver a lista</button></div>'
        +'<p class="hint">Botões desligados porque o prazo de confirmação acabou (quinta-feira, 20h) e teu nome não entrou nesta lista. Só ADM ou Master pode reabrir as confirmações depois do prazo.</p>';
    }
    var cheia = confirmados().length >= jogo.vagas;
    return '<div class="btn-row"><button class="btn btn-primary" type="button" data-acao="confirmar">'+(cheia ? '⏳ Entrar na lista de espera' : '✅ Confirmar presença')+'</button>'
      +'<button class="btn btn-ghost" type="button" disabled>❌ Cancelar minha inscrição</button></div>'
      + '<p class="hint">Cancelar fica desligado porque teu nome ainda não está na lista.</p>'
      + (cheia ? '<p class="hint">As '+esc(jogo.vagas)+' vagas encheram — quem confirmar agora entra na espera, por ordem de chegada. Se alguém cancelar, o primeiro da espera sobe sozinho.</p>' : '<p class="hint">Confirmação até '+esc(estado.prazoTexto)+'.</p><p class="hint">Confirmou e não vai poder ir? Volta aqui e toca em <strong>Cancelar minha inscrição</strong> — o primeiro da espera sobe sozinho pra tua vaga.</p>');
  }
  function htmlPagamento(){
    var pagos = pagosDoJogo();
    var meuPg = jogo ? pagos[perfil.id] : null;
    var status;
    if(!jogo){
      status = '<p class="hint" style="margin-top:16px">💰 Teu valor: <strong>'+reais(valorDe(perfil))+'</strong> '+(perfil.tipo==="mensalista"?"no mês":"na sexta")+'. A lista ainda não foi criada/liberada, mas os botões de pagar já ficam aqui.</p>';
    } else if(meuPg && Number(meuPg.valor) >= 10){
      status = '<div class="feedback show" style="margin-top:16px">🎉 Pagamento de '+reais(meuPg.valor)+' identificado: você é <strong>mensalista</strong> automaticamente neste mês, sem o ADM precisar mexer no teu cadastro. Valeu!</div>';
    } else if(meuPg){
      status = '<div class="feedback show" style="margin-top:16px">💰 Teu pagamento de '+reais(meuPg.valor)+' tá marcado como pago (avulso, esta sexta). Valeu!</div>';
    } else {
      status = '<div class="feedback show warn" style="margin-top:16px">Teu pagamento ainda não tá marcado. Paga no Pix e avisa o ADM ⚜️ pra marcar teu 💰: <strong>R$ 10,00</strong> e você vira mensalista automaticamente; <strong>R$ 3,00</strong> e continua avulso, só esta sexta.</div>';
    }
    return status
      + '<div class="btn-row pagamento-opcoes">'
      + '<button class="btn btn-ghost" type="button" data-acao="pagar-pix" data-valor="3">💰 Pix R$ 3,00 — avulso (esta sexta)</button>'
      + '<button class="btn btn-primary" type="button" data-acao="pagar-pix" data-valor="10">⭐ Pix R$ 10,00 — virar mensalista</button></div>'
      + '<p class="hint">'+(chavePix ? 'Toca no botão do valor que você vai pagar pra copiar a chave Pix protegida, paga no teu banco e avisa o ADM ⚜️ o valor. Quando ele marcar, o sistema identifica: R$ 10 = mensalista automático, R$ 3 = avulso.' : '🔒 A chave Pix ainda não foi cadastrada no site — o ADM ⚜️ salva ela no painel, protegida no banco. Por enquanto, pede a chave pra ele e avisa o valor pago: R$ 10 vira mensalista automático, R$ 3 continua avulso.')+'</p>';
  }
  function rotuloPresencaMembro(){
    var minha = minhaPresenca();
    var estado = estadoLista();
    if(estado.aguardando) return estado.codigo === "erro" ? "Liberação não conferida" : "Aguardando autorização do Master";
    if(minha && !minha.espera) return "✅ Confirmada";
    if(minha && minha.espera){
      var pos = espera().map(function(p){ return p.perfil_id; }).indexOf(perfil.id) + 1;
      return "⏳ Lista de espera" + (pos > 0 ? " · posição " + pos : "");
    }
    return estado.aberta ? "Ainda não confirmada" : "Não está na lista · lista fechada";
  }
  function rotuloPagamentoMembro(){
    var valor = reais(valorDe(perfil)) + (perfil.tipo === "mensalista" ? " no mês" : " na sexta");
    if(!jogo) return valor + " · marcação aparece quando a lista for criada e liberada";
    var pg = pagosDoJogo()[perfil.id];
    if(pg) return "💰 Pago · " + reais(pg.valor) + (Number(pg.valor) >= 10 ? " · mensalista automático ⭐" : " · avulso");
    return "Pendente · " + valor;
  }

  /* ---------- Histórico do membro (só tabelas existentes) ---------- */
  function mesDe(iso){ return iso ? String(iso).slice(0,7) : ""; }
  function rotuloMes(mes){
    var nomes = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
    var p = String(mes||"").split("-");
    return p.length===2 ? nomes[(+p[1])-1] + "/" + p[0] : mes;
  }
  // jogosPassados: jogos com data < hoje, não cancelados. presencasAlvo/pagamentosAlvo: só do membro.
  // Não existe registro de falta nas tabelas: falta nunca é calculada nem inventada.
  function calcularHistorico(alvo, jogosPassados, presencasAlvo, pagamentosAlvo){
    var jogoPorId = {};
    jogosPassados.forEach(function(j){ jogoPorId[j.id] = j; });
    var confirmadas = presencasAlvo.filter(function(pr){ return !pr.espera && jogoPorId[pr.jogo_id]; })
      .map(function(pr){ return jogoPorId[pr.jogo_id]; })
      .sort(function(a,b){ return String(b.data).localeCompare(String(a.data)); });
    var esperas = presencasAlvo.filter(function(pr){ return pr.espera && jogoPorId[pr.jogo_id]; }).length;
    var pagos = pagamentosAlvo.filter(function(pg){ return pg.status === "pago"; })
      .sort(function(a,b){ return String(b.pago_em||b.criado_em||"").localeCompare(String(a.pago_em||a.criado_em||"")); });
    var totalPago = pagos.reduce(function(soma,pg){ return soma + Number(pg.valor||0); }, 0);
    function pagamentoCobre(j){
      return pagos.some(function(pg){
        return pg.jogo_id === j.id || mesDe(pg.mes_referencia) === mesDe(j.data);
      });
    }
    // Pendência estimada pela regra ATUAL do cadastro (tipo pode ter mudado no passado):
    // avulso = cada sexta confirmada sem pagamento; mensalista = cada mês com presença sem pagamento.
    var pendencias = [];
    if(alvo && alvo.tipo === "mensalista"){
      var meses = {};
      confirmadas.forEach(function(j){ meses[mesDe(j.data)] = true; });
      Object.keys(meses).sort().reverse().forEach(function(mes){
        var coberto = pagos.some(function(pg){
          return mesDe(pg.mes_referencia) === mes ||
            (pg.jogo_id && jogoPorId[pg.jogo_id] && mesDe(jogoPorId[pg.jogo_id].data) === mes);
        });
        if(!coberto) pendencias.push({rotulo:"Mensalidade de " + rotuloMes(mes), valor:valorDe(alvo)});
      });
    } else {
      confirmadas.forEach(function(j){
        if(!pagamentoCobre(j)) pendencias.push({rotulo:"Sexta de " + fmtData(j.data), valor:valorDe(alvo)});
      });
    }
    // Pagamento lançado como pendente no banco e ainda não contado acima entra também.
    pagamentosAlvo.filter(function(pg){ return pg.status === "pendente"; }).forEach(function(pg){
      var j = pg.jogo_id ? jogoPorId[pg.jogo_id] : null;
      var jaContado = j && pendencias.some(function(pd){ return pd.rotulo.indexOf(fmtData(j.data)) > -1; });
      var mesContado = pg.mes_referencia && pendencias.some(function(pd){ return pd.rotulo.indexOf(rotuloMes(mesDe(pg.mes_referencia))) > -1; });
      if(!jaContado && !mesContado){
        pendencias.push({
          rotulo: j ? "Pagamento pendente da sexta de " + fmtData(j.data)
                     : "Pagamento pendente de " + rotuloMes(mesDe(pg.mes_referencia)),
          valor: Number(pg.valor||0)
        });
      }
    });
    var totalPendente = pendencias.reduce(function(soma,pd){ return soma + Number(pd.valor||0); }, 0);
    return {
      sextasConfirmadas: confirmadas,
      esperasPassadas: esperas,
      pagamentosMarcados: pagos,
      totalPago: totalPago,
      pendencias: pendencias,
      totalPendente: totalPendente,
      ultimaPresenca: confirmadas[0] || null
    };
  }
  function buscarHistoricoMembro(){
    if(!perfil || perfil.status !== "aprovado"){ historicoMembro = null; return Promise.resolve(); }
    carregandoHistorico = true; historicoErro = null; renderHistoricoMembro();
    return Promise.all([
      sb.from("jogos").select("*").lt("data", hojeSP()).neq("status","cancelado").order("data",{ascending:false}),
      sb.from("presencas").select("*").eq("perfil_id", perfil.id),
      sb.from("pagamentos").select("*").eq("perfil_id", perfil.id)
    ]).then(function(rs){
      var erro = rs[0].error || rs[1].error || rs[2].error;
      if(erro) throw erro;
      historicoMembro = calcularHistorico(perfil, rs[0].data||[], rs[1].data||[], rs[2].data||[]);
    }).catch(function(error){
      historicoErro = error;
    }).then(function(){
      carregandoHistorico = false;
      renderHistoricoMembro();
    });
  }
  function renderHistoricoMembro(){
    var el = $("historico-membro"); if(!el || !perfil) return;
    var btn = $("btn-atualizar-historico");
    if(btn){
      btn.disabled = carregandoHistorico;
      btn.textContent = carregandoHistorico ? "Atualizando histórico…" : "🔄 Atualizar meu histórico";
    }
    if(carregandoHistorico && !historicoMembro){
      el.innerHTML = '<div class="empty">Carregando teu histórico do banco do clube…</div>';
      return;
    }
    if(historicoErro){
      el.innerHTML = '<div class="feedback show warn">⚠️ Não consegui carregar teu histórico agora: '
        + esc(traduzirErro(historicoErro))
        + ' Confere a internet e toca em <strong>Atualizar meu histórico</strong> pra tentar de novo.</div>';
      return;
    }
    if(!historicoMembro){
      el.innerHTML = '<div class="empty">Teu histórico aparece aqui assim que o site terminar de carregar.</div>';
      return;
    }
    var h = historicoMembro;
    var html = '<div class="summary-row"><span class="k">Jogador</span><span class="v">' + htmlAvatar(perfil) + ' ' + esc(perfil.nome) + '</span></div>'
      +
      '<div class="summary-row"><span class="k">Sextas jogadas</span><span class="v">' + h.sextasConfirmadas.length +
        ' <small>(presença confirmada em jogo passado)</small></span></div>'
      + '<div class="summary-row"><span class="k">Faltas</span><span class="v">Sem registro de falta no banco</span></div>'
      + '<div class="summary-row"><span class="k">Pagamentos marcados</span><span class="v">💰 ' + h.pagamentosMarcados.length +
        ' · ' + reais(h.totalPago) + ' no total</span></div>'
      + '<div class="summary-row"><span class="k">Pendências</span><span class="v">' +
        (h.pendencias.length ? '⚠️ ' + h.pendencias.length + ' · ' + reais(h.totalPendente) + ' a conferir' : '✅ Nenhuma pendência registrada') +
        '</span></div>';
    if(h.ultimaPresenca){
      html += '<div class="summary-row"><span class="k">Última presença</span><span class="v">' + esc(fmtData(h.ultimaPresenca.data)) + '</span></div>';
    }
    if(h.esperasPassadas){
      html += '<p class="hint">⏳ Você também ficou na lista de espera em ' + h.esperasPassadas + ' jogo(s) passado(s) — espera não conta como sexta jogada nem gera cobrança aqui.</p>';
    }
    if(h.sextasConfirmadas.length){
      html += '<h4 style="margin:16px 0 0">Sextas confirmadas</h4><ul class="historico-lista">'
        + h.sextasConfirmadas.slice(0,10).map(function(j){
            return '<li>✅ ' + esc(fmtData(j.data)) + ' · ' + esc(j.local||"Praça do CRAS") + '</li>';
          }).join("")
        + '</ul>'
        + (h.sextasConfirmadas.length > 10 ? '<p class="hint">Mostrando as 10 mais recentes de ' + h.sextasConfirmadas.length + '.</p>' : '');
    } else {
      html += '<p class="hint">Ainda não há presença confirmada em jogo passado no teu nome. Quando jogar a primeira sexta, ela aparece aqui.</p>';
    }
    if(h.pagamentosMarcados.length){
      html += '<h4 style="margin:16px 0 0">Pagamentos marcados</h4><ul class="historico-lista">'
        + h.pagamentosMarcados.slice(0,10).map(function(pg){
            var quando = pg.pago_em || pg.criado_em;
            return '<li>💰 ' + reais(pg.valor) + (quando ? ' · marcado em ' + esc(fmtQuando(quando)) : '') + '</li>';
          }).join("")
        + '</ul>';
    }
    if(h.pendencias.length){
      html += '<h4 style="margin:16px 0 0">Pendências a conferir</h4><ul class="historico-lista">'
        + h.pendencias.map(function(pd){
            return '<li>⚠️ ' + esc(pd.rotulo) + ' — ' + reais(pd.valor) + '</li>';
          }).join("")
        + '</ul><p class="hint">A pendência é estimada pela regra atual do teu cadastro (' + esc(rotuloTipo(perfil.tipo).toLowerCase()) +
          '). Se você já pagou e o 💰 não foi marcado, avisa o ADM ⚜️ pra ele conferir e marcar.</p>';
    }
    el.innerHTML = html;
  }
  function renderFaixaListaAberta(){
    var faixa = $("faixa-lista-aberta"); if(!faixa) return;
    var aprovado = !!(perfil && perfil.status === "aprovado");
    var estado = estadoLista();
    faixa.hidden = !aprovado;
    if(!aprovado){ faixa.innerHTML = ""; return; }
    if(estado.aguardando){
      faixa.className = "faixa-lista-aguardando";
      faixa.innerHTML = esc(textoAguardandoLista(estado))
        + '<button class="btn btn-primary btn-block" type="button" disabled>✅ Confirmar presença</button>'
        + '<p class="hint" style="margin:10px 0 0">Botão desligado porque a lista ainda não foi liberada. Só o Master autoriza, a partir de segunda-feira.</p>';
      return;
    }
    if(!estado.aberta){
      faixa.className = "faixa-lista-aguardando";
      faixa.innerHTML = '🔒 A lista de ' + esc(fmtData(jogo.data)) + ' foi liberada pelo Master, mas está fechada agora.'
        + '<button class="btn btn-primary btn-block" type="button" disabled>✅ Confirmar presença</button>'
        + '<p class="hint" style="margin:10px 0 0">Botão desligado porque a lista foi fechada depois da liberação.</p>';
      return;
    }
    var conf = confirmados().length, vagas = jogo.vagas || 24;
    if(estado.prazoEncerrado && !estado.prazoReaberto){
      faixa.className = "faixa-lista-aguardando";
      faixa.innerHTML = '🔒 As confirmações da sexta encerraram na ' + esc(estado.prazoTexto) +
        '. A lista tem ' + conf + ' de ' + vagas + ' vagas confirmadas. Quem está na espera sobe sozinho se alguém cancelar.'
        + '<button class="btn btn-primary btn-block" type="button" disabled>✅ Confirmar presença</button>'
        + '<p class="hint" style="margin:10px 0 0">Botão desligado porque o prazo acabou (quinta-feira, 20h). Só ADM ou Master pode reabrir as confirmações.</p>'
        + '<button class="btn btn-navy btn-block" type="button" data-go="lista">📋 Ver a lista</button>';
      return;
    }
    faixa.className = "faixa-lista-aberta";
    faixa.innerHTML = '🏐 A lista da sexta está liberada! ' + esc(fmtData(jogo.data)) + ', às ' + esc(fmtHora(jogo.hora)) +
      ', na ' + esc(jogo.local || "Praça do CRAS") + ' — ' + conf + ' de ' + vagas + ' vagas confirmadas.' +
      (estado.prazoReaberto && estado.prazoEncerrado
        ? ' O prazo de quinta 20h já passou, mas a administração reabriu as confirmações.'
        : ' Confirmação até ' + esc(estado.prazoTexto) + '.')
      + '<button class="btn btn-primary btn-block" type="button" data-go="lista">📋 Ver a lista e confirmar presença</button>';
  }

  function renderFaixaPromovido(){
    var faixa=$("faixa-promovido"); if(!faixa) return;
    var minha=minhaPresenca();
    var mostrar=!!(perfil && perfil.status==="aprovado" && jogo && minha && !minha.espera &&
      minha.promovido_de_espera && !minha.promovido_visto_em &&
      promovidoAvisoFechadoId!==minha.id);
    faixa.hidden=!mostrar;
    if(!mostrar){ faixa.innerHTML=""; return; }
    faixa.innerHTML='🎉 <strong>Você subiu da lista de espera!</strong> Alguém cancelou e tua vaga na sexta, '+
      esc(fmtData(jogo.data))+', está confirmada ✅. Te vejo na Praça do CRAS!'
      +'<button class="btn btn-primary btn-block" type="button" data-acao="entendi-promovido">Entendi, tô confirmado ✅</button>';
  }

  /* ---------- Marcar na agenda (.ics + Google Agenda) ---------- */
  function dadosEventoAgenda(){
    var data = jogo ? jogo.data : proximaSextaISO();
    var hora = jogo && jogo.hora ? String(jogo.hora).slice(0,5) : "19:00";
    var local = jogo && jogo.local ? jogo.local : "Praça do CRAS";
    var ini = parseData(data);
    var partes = hora.split(":");
    ini.setUTCHours(+partes[0] || 19, +partes[1] || 0, 0, 0);
    var fim = new Date(ini.getTime() + 2*60*60*1000);
    function carimbo(d){
      function z(n){ return String(n).padStart(2,"0"); }
      return d.getUTCFullYear() + z(d.getUTCMonth()+1) + z(d.getUTCDate()) + "T" +
             z(d.getUTCHours()) + z(d.getUTCMinutes()) + "00";
    }
    return {
      titulo: "🏐 JAV — Baba de sexta",
      local: local,
      descricao: "Baba do Jardim Acácia Vôlei (JAV), sexta às " + fmtHora(hora) + ", na " + local +
        ". Confirma presença na lista do site antes de ir.",
      inicio: carimbo(ini),
      fim: carimbo(fim),
      data: data,
      hora: hora
    };
  }
  function linkGoogleAgenda(){
    var e = dadosEventoAgenda();
    return "https://calendar.google.com/calendar/render?action=TEMPLATE"
      + "&text=" + encodeURIComponent(e.titulo)
      + "&dates=" + e.inicio + "/" + e.fim
      + "&ctz=" + encodeURIComponent("America/Sao_Paulo")
      + "&details=" + encodeURIComponent(e.descricao)
      + "&location=" + encodeURIComponent(e.local);
  }
  function baixarIcsAgenda(){
    var e = dadosEventoAgenda();
    function escaparIcs(t){
      return String(t).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");
    }
    var agora = new Date();
    function z(n){ return String(n).padStart(2,"0"); }
    var carimboUtc = agora.getUTCFullYear() + z(agora.getUTCMonth()+1) + z(agora.getUTCDate()) + "T" +
      z(agora.getUTCHours()) + z(agora.getUTCMinutes()) + z(agora.getUTCSeconds()) + "Z";
    var ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//JAV Jardim Acacia Volei//Site//PT-BR",
      "BEGIN:VEVENT",
      "UID:jav-" + e.data + "-" + e.hora.replace(":","") + "@jav-volei",
      "DTSTAMP:" + carimboUtc,
      "DTSTART;TZID=America/Sao_Paulo:" + e.inicio,
      "DTEND;TZID=America/Sao_Paulo:" + e.fim,
      "SUMMARY:" + escaparIcs(e.titulo),
      "LOCATION:" + escaparIcs(e.local),
      "DESCRIPTION:" + escaparIcs(e.descricao),
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");
    var blob = new Blob([ics], {type:"text/calendar;charset=utf-8"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "jav-baba-sexta-" + e.data + ".ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
  }
  function htmlBotoesAgenda(){
    return '<div class="btn-row agenda-botoes">'
      + '<button class="btn btn-primary" type="button" data-acao="marcar-agenda">📅 Marcar na agenda</button>'
      + '<a class="btn btn-navy" href="' + esc(linkGoogleAgenda()) + '" target="_blank" rel="noopener">📅 Abrir no Google Agenda</a>'
      + '</div>'
      + '<p class="hint">Marca a sexta ' + esc(fmtHora(jogo ? jogo.hora : "19:00")) + ' na ' + esc(jogo ? jogo.local : "Praça do CRAS") +
        ' na agenda do celular (evento de 2 horas, ajustável lá).</p>';
  }
  function renderPainelMembro(){
    var papel = perfil.papel === "master" ? "Master ⚜️" : (perfil.papel === "adm" ? "ADM ⚜️" : "Membro");
    var proximoJogo = (jogo ? "" : "Previsto: ") + fmtData(jogo ? jogo.data : proximaSextaISO()) + " · " +
      fmtHora(jogo ? jogo.hora : "19:00") + " · " + (jogo ? jogo.local : "Praça do CRAS") +
      " · " + estadoLista().rotulo.toLowerCase();
    $("painel-membro-resumo").innerHTML =
      '<div class="summary-row"><span class="k">Nome</span><span class="v">' + htmlAvatar(perfil) + ' ' + esc(perfil.nome) +
        '<br><small>' + esc(rotuloNivel(perfil.nivel)) + ' · ' + esc(rotuloPosicao(perfil.posicao)) + ' · ' + esc(rotuloTipo(perfil.tipo)) + '</small></span></div>'
      + '<div class="summary-row"><span class="k">Status</span><span class="v"><span class="pill">Aprovado</span> ' + esc(papel) + '</span></div>'
      + '<div class="summary-row"><span class="k">Próximo jogo</span><span class="v">' + esc(proximoJogo) + '</span></div>'
      + '<div class="summary-row"><span class="k">Presença</span><span class="v">' + esc(rotuloPresencaMembro()) + '</span></div>'
      + '<div class="summary-row"><span class="k">Pagamento</span><span class="v">' + esc(rotuloPagamentoMembro()) + '</span></div>'
      + '<div class="summary-row"><span class="k">Grupo</span><span class="v">' +
        (linkGrupo ? 'Liberado para membro aprovado' : 'Link ainda não cadastrado pelo ADM ⚜️') + '</span></div>';

    var seletorNivel = $("painel-nivel");
    var btnNivel = $("btn-solicitar-nivel-painel");
    if(seletorNivel && !nivelPainelEditado && !enviandoPedidoNivel){
      seletorNivel.value = pedidoNivelPendente && pedidoNivelPendente.para
        ? pedidoNivelPendente.para
        : (["iniciante","intermediario","avancado"].indexOf(perfil.nivel) > -1 ? perfil.nivel : "intermediario");
    }
    if(seletorNivel && btnNivel && !enviandoPedidoNivel){
      if(pedidoNivelPendente){
        seletorNivel.disabled = true;
        btnNivel.disabled = true;
        btnNivel.textContent = "Pedido aguardando o Master ⏳";
        $("painel-nivel-hint").textContent =
          "⏳ Pedido registrado" + (pedidoNivelPendente.criado_em ? " em " + fmtQuando(pedidoNivelPendente.criado_em) : "") +
          ": mudar de " + rotuloNivel(perfil.nivel) + " para " + rotuloNivel(pedidoNivelPendente.para) +
          ". Teu nível continua " + rotuloNivel(perfil.nivel) + " até o Master aprovar. Só dá pra ter um pedido aguardando por vez.";
      } else {
        seletorNivel.disabled = false;
        btnNivel.disabled = false;
        btnNivel.textContent = "Solicitar mudança de nível";
        $("painel-nivel-hint").textContent =
          "Teu nível atual é " + rotuloNivel(perfil.nivel) +
          ". A mudança não é direta: você solicita e só muda se o Master autorizar. Enquanto isso, teu nível continua o atual.";
      }
    }

    var btnGrupo = $("btn-grupo-painel");
    btnGrupo.disabled = !linkGrupo;
    btnGrupo.textContent = linkGrupo ? "💬 Entrar no grupo do WhatsApp" : "💬 Grupo do WhatsApp indisponível";
    $("painel-grupo-hint").textContent = linkGrupo
      ? "🔒 Link protegido: só membro aprovado consegue abrir o grupo por aqui."
      : "O botão do grupo fica desligado porque o ADM ⚜️ ainda não salvou o link protegido no banco.";
  }
  function renderInicio(){
    $("saudacao").textContent = "Fala, " + primeiroNome(perfil.nome) + "!";
    $("inicio-pill").textContent = ehAdm() ? "⚜️ " + (perfil.papel==="master" ? "Master" : "ADM") : "Membro aprovado";
    $("inicio-sub").textContent = "Você entrou no site do JAV como " + rotuloTipo(perfil.tipo).toLowerCase() + ". Bora garantir teu nome na lista da sexta?";
    var conf = confirmados().length, vagas = jogo ? jogo.vagas : 24;
    var pct = Math.min(100, Math.round(conf/vagas*100));
    var estado = estadoLista();
    $("jogo-semana-conteudo").innerHTML =
      '<div class="head-row"><h2 style="margin:0">Jogo da semana</h2><span class="pill '+(estado.aberta ? "" : "amber")+'">'
      + esc(estado.rotulo) + '</span></div>'
      + '<p class="lead" style="margin-top:8px">'+(jogo ? '' : 'Previsto: ')+'<strong>'+esc(fmtData(jogo ? jogo.data : proximaSextaISO()))+'</strong> · '+esc(fmtHora(jogo ? jogo.hora : "19:00"))+' · '+esc(jogo ? jogo.local : "Praça do CRAS")+' · baba intermediário</p>'
      + '<div class="facts">'
      +   '<div class="fact"><div class="k">Dia</div><div class="v">'+esc(fmtDataCurta(jogo ? jogo.data : proximaSextaISO()))+'</div></div>'
      +   '<div class="fact"><div class="k">Horário</div><div class="v">'+esc(fmtHora(jogo ? jogo.hora : "19:00"))+'</div></div>'
      +   '<div class="fact"><div class="k">Local</div><div class="v">'+esc(jogo ? jogo.local : "Praça do CRAS")+'</div></div>'
      +   '<div class="fact"><div class="k">Teu valor</div><div class="v">'+reais(valorDe(perfil))+' <small>'+(perfil.tipo==="mensalista"?"no mês":"na sexta")+'</small></div></div>'
      + '</div>'
      + (jogo ? '<div class="spots"><div class="spots-row"><span class="big">'+conf+' de '+vagas+' vagas</span><span>'+(conf>=vagas ? "lista cheia · espera aberta" : (vagas-conf)+" vaga(s) sobrando")+'</span></div>'
        + '<div class="bar" role="progressbar" aria-valuenow="'+conf+'" aria-valuemin="0" aria-valuemax="'+vagas+'" aria-label="Vagas preenchidas"><div style="width:'+pct+'%"></div></div></div>' : '')
      + htmlAcaoPresenca(true);
    $("inicio-jogo").innerHTML = "";
    $("hero-status").textContent = estado.aberta ? "Lista liberada · "+fmtDataCurta(estado.dataJogo) : estado.rotulo;
    var tem = avisos.length>0;
    $("inicio-avisos-card").hidden = !tem;
    if(tem) renderAvisos("inicio-avisos", 3);
    renderFaixaListaAberta();
    renderFaixaPromovido();
    renderAniversariantesMes();
    var linkAgendaPainel = $("link-google-agenda-painel");
    if(linkAgendaPainel) linkAgendaPainel.href = linkGoogleAgenda();
    $("inicio-pagamento").innerHTML = '<div class="card"><h3 style="margin:0">💰 Pagamento</h3>' + htmlPagamento() + '</div>';
    $("meu-pagamento").innerHTML = htmlPagamento();
    renderPainelMembro();
    renderHistoricoMembro();
  }
  function linhaJogador(p, i, pagos){
    var pf = perfisPorId[p.perfil_id] || {};
    var syms = "";
    if(pf.papel==="adm" || pf.papel==="master") syms += "⚜️ ";
    if(!p.espera) syms += "✅ ";
    if(pagos[p.perfil_id]) syms += "💰";
    var admBtns = "";
    if(ehAdm()){
      if(p.espera && estadoLista().aberta && confirmados().length < (jogo?jogo.vagas:24))
        admBtns += '<button class="btn btn-primary btn-sm" type="button" data-acao="promover" data-id="'+esc(p.id)+'">Subir pra lista</button>';
      admBtns += '<button class="btn btn-ghost btn-sm" type="button" data-acao="remover-presenca" data-id="'+esc(p.id)+'">Tirar</button>';
    }
    return '<li class="'+(perfil && p.perfil_id===perfil.id ? "eu" : "")+'">'
      + '<span class="pos-num">'+(i+1)+'</span>'
      + htmlAvatar(pf)
      + '<span class="who"><span class="nome">'+esc(pf.nome || "Jogador")+(perfil && p.perfil_id===perfil.id ? " (você)" : "")+'</span>'
      + '<span class="det" style="display:block">'+esc(rotuloNivel(pf.nivel))+' · '+esc(rotuloPosicao(pf.posicao))+' · '+esc(rotuloTipo(pf.tipo))+'</span></span>'
      + (syms ? '<span class="syms">'+syms+'</span>' : '')
      + (admBtns ? '<span class="mini">'+admBtns+'</span>' : '')
      + '</li>';
  }
  function renderLista(){
    var pagos = pagosDoJogo();
    var busca = ($("lista-busca").value||"").trim().toLowerCase();
    function filtra(lista){ return busca ? lista.filter(function(p){ return nomeDe(p.perfil_id).toLowerCase().indexOf(busca)>-1; }) : lista; }
    var conf = confirmados(), esp = espera();
    var estado = estadoLista();
    $("lista-pill").textContent = estado.aguardando ? "Aguardando o Master" : conf.length+"/"+(jogo ? jogo.vagas : 24)+" confirmados";
    $("lista-sub").textContent = (jogo ? "" : "Previsto: ") + fmtData(estado.dataJogo)+" · "+fmtHora(jogo ? jogo.hora : "19:00")+" · "+(jogo ? jogo.local : "Praça do CRAS")+" · baba intermediário · "+estado.rotulo.toLowerCase();
    $("lista-acao").innerHTML = htmlAcaoPresenca(false);
    $("confirmados-count").textContent = conf.length + " de " + (jogo ? jogo.vagas : 24);
    $("espera-count").textContent = esp.length ? esp.length+" aguardando" : "";
    $("lista-confirmados").innerHTML = !jogo
      ? '<div class="empty">A lista de '+esc(fmtData(estado.dataJogo))+' ainda não foi criada/liberada, então ninguém confirmou ainda. '+(ehAdm() ? 'Cria o jogo da próxima sexta no botão acima ou na aba ADM ⚜️ — ele nasce aguardando autorização do Master.' : 'Quando a lista for criada e o Master liberar na segunda-feira, os confirmados aparecem aqui.')+'</div>'
      : (filtra(conf).length
          ? '<ol class="roster">'+filtra(conf).map(function(p){ return linhaJogador(p, conf.indexOf(p), pagos); }).join("")+'</ol>'
          : '<div class="empty">'+(busca ? 'Ninguém com esse nome nos confirmados.'
              : estado.aguardando ? 'Ninguém confirmou ainda — a lista está aguardando autorização do Master. Depois que ele liberar, seja o primeiro a colocar o nome! 🏐'
              : !estado.aberta ? 'Ninguém confirmado nesta lista, que está fechada agora.'
              : (estado.prazoEncerrado && !estado.prazoReaberto) ? 'Ninguém confirmou nesta lista e as confirmações já encerraram na '+esc(estado.prazoTexto)+'.'
              : 'Ninguém confirmou ainda. Seja o primeiro a colocar o nome! 🏐')+'</div>');
    $("lista-espera").innerHTML = filtra(esp).length
      ? '<ol class="roster">'+filtra(esp).map(function(p){ return linhaJogador(p, esp.indexOf(p), pagos); }).join("")+'</ol>'
        + (jogo && conf.length < jogo.vagas ? '<p class="hint">Abriu vaga na lista — o ADM ⚜️ sobe o primeiro da espera.</p>' : '')
      : '<div class="empty">'+(!jogo || estado.aguardando
          ? 'Ninguém na espera por enquanto — a espera só abre depois que a lista for liberada e as vagas encherem.'
          : 'Ninguém na espera por enquanto. Quando as vagas encherem, quem confirmar entra aqui.')+'</div>';
    $("times-pill").textContent = conf.length+" confirmados";
  }
  function renderClube(){
    var tem = avisos.length>0;
    $("clube-avisos-card").hidden = !tem;
    if(tem) renderAvisos("clube-avisos", 10);
    $("meu-perfil").innerHTML =
      '<div class="summary-row"><span class="k">Nome</span><span>'+esc(perfil.nome)+(ehAdm()?" ⚜️":"")+'</span></div>'
      + '<div class="summary-row"><span class="k">E-mail do login</span><span>'+esc(usuario.email||"")+'</span></div>'
      + '<div class="summary-row"><span class="k">Nível · Posição</span><span>'+esc(rotuloNivel(perfil.nivel))+' · '+esc(rotuloPosicao(perfil.posicao))+'</span></div>'
      + '<div class="summary-row"><span class="k">Tipo</span><span>'+esc(rotuloTipo(perfil.tipo))+' ('+reais(valorDe(perfil))+(perfil.tipo==="mensalista"?" / mês":" / sexta")+')</span></div>'
      + '<div class="summary-row"><span class="k">Data de nascimento</span><span>'+
        (meuContato && meuContato.data_nascimento ? esc(fmtDataNascimento(meuContato.data_nascimento)) :
          (meuContatoErro ? 'Não consegui conferir agora' : 'Ainda não cadastrada'))+
        '<br><small>Só você e a administração veem a data completa.</small></span></div>'
      + '<div class="summary-row"><span class="k">Status</span><span class="pill">Aprovado</span></div>';
    var previewFoto=$("foto-perfil-preview");
    if(previewFoto) previewFoto.outerHTML=htmlAvatar(perfil,true).replace('class="avatar avatar-grande"','class="avatar avatar-grande" id="foto-perfil-preview"');
    var btnRemoverFoto=$("btn-remover-foto");
    if(btnRemoverFoto) btnRemoverFoto.disabled=!perfil.foto_path;
    $("perfil-nome").value = perfil.nome||"";
    $("perfil-nascimento").value = meuContato && meuContato.data_nascimento ? fmtDataNascimento(meuContato.data_nascimento) : "";
    validarCampoNascimento($("perfil-nascimento"), false);
    $("perfil-nivel").value = perfil.nivel||"intermediario";
    $("perfil-posicao").value = perfil.posicao||"ainda nao sei";
  }
  function renderTimes(){
    var adm = ehAdm();
    $("btn-sortear").hidden = !adm;
    $("btn-copiar-times").hidden = !adm;
    $("btn-salvar-sorteio").hidden = !adm;
    $("formato-label").hidden = !adm;
    $("formato-seg").hidden = !adm;
    if(!adm) feedback("times-feedback","🎲 O sorteio dos times é feito só pelo ADM ⚜️ na quadra. Aqui você confere os times salvos das sextas anteriores, logo abaixo.");
  }
  function renderTudo(){ renderInicio(); renderLista(); renderTimes(); renderClube(); }
  function buscarLinkGrupo(){
    if(!perfil || perfil.status!=="aprovado"){
      linkGrupo = null; chavePix = null; listaLiberacao = null; listaLiberacaoErro = null;
      return Promise.resolve();
    }
    return sb.from("configuracoes").select("chave,valor")
      .in("chave",["link_grupo_whatsapp","chave_pix","lista_liberacao"])
      .then(function(r){
        if(r.error) throw r.error;
        var mapa = {};
        (r.data || []).forEach(function(row){ mapa[row.chave] = row.valor; });
        linkGrupo = mapa["link_grupo_whatsapp"] || null;
        chavePix = mapa["chave_pix"] || null;
        listaLiberacao = null; listaLiberacaoErro = null;
        if(mapa["lista_liberacao"]){
          try {
            var cfg = JSON.parse(mapa["lista_liberacao"]);
            if(!cfg || (cfg.estado!=="aguardando" && cfg.estado!=="liberada")) throw new Error("registro de liberação inválido");
            listaLiberacao = cfg;
          } catch(e) {
            listaLiberacaoErro = e;
          }
        }
      })
      .catch(function(e){
        linkGrupo = null; chavePix = null; listaLiberacao = null; listaLiberacaoErro = e;
      });
  }
  function buscarMeuContato(){
    if(!usuario || !perfil){ meuContato=null; meuContatoErro=null; return Promise.resolve(); }
    return sb.from("contatos").select("perfil_id,telefone,emergencia_nome,emergencia_telefone,data_nascimento")
      .eq("perfil_id", usuario.id).maybeSingle()
      .then(function(r){
        if(r.error) throw r.error;
        meuContato = r.data || null; meuContatoErro = null;
      })
      .catch(function(e){ meuContato = null; meuContatoErro = e; });
  }
  function buscarAniversariantesMes(){
    if(!perfil || perfil.status!=="aprovado"){
      aniversariantesMes=[]; aniversariantesErro=null; return Promise.resolve();
    }
    // Função segura no banco: devolve só nome, dia e mês. Nunca o ano.
    return sb.rpc("aniversariantes_do_mes")
      .then(function(r){
        if(r.error) throw r.error;
        aniversariantesMes = (r.data||[]).filter(function(a){
          return a && a.nome && +a.dia>=1 && +a.dia<=31 && +a.mes>=1 && +a.mes<=12;
        }).sort(function(a,b){ return (+a.dia)-(+b.dia) || String(a.nome).localeCompare(String(b.nome)); });
        aniversariantesErro = null;
      })
      .catch(function(e){ aniversariantesMes=[]; aniversariantesErro=e; });
  }
  function renderAniversariantesMes(){
    var faixa=$("faixa-aniversariantes"); if(!faixa) return;
    var aprovado=!!(perfil && perfil.status==="aprovado");
    faixa.hidden=!aprovado;
    if(!aprovado){ faixa.innerHTML=""; return; }
    var mes=MESES[mesAtualSP()-1], hoje=diaAtualSP();
    if(aniversariantesErro){
      faixa.innerHTML='<h3>🎂 Aniversariantes de '+esc(mes)+'</h3>'+
        '<p class="hint" style="margin:0">A faixa ainda não foi ativada no banco. Quando a administração ativar, aqui aparece só nome e dia/mês — sem ano de nascimento.</p>';
      return;
    }
    faixa.innerHTML='<h3>🎂 Aniversariantes de '+esc(mes)+'</h3>'+
      (aniversariantesMes.length
        ? '<ul class="aniversariantes-lista">'+aniversariantesMes.map(function(a){
            var dia=+a.dia, mesA=+a.mes;
            var marca=dia===hoje ? ' 🎉 <strong>é hoje!</strong>' : (dia<hoje ? ' <span class="muted">(já foi este mês)</span>' : '');
            return '<li><strong>'+esc(a.nome)+'</strong> — '+String(dia).padStart(2,"0")+'/'+String(mesA).padStart(2,"0")+marca+'</li>';
          }).join("")+'</ul>'
        : '<p class="hint" style="margin:0">Nenhum aniversariante cadastrado neste mês ainda.</p>')+
      '<p class="hint">🔒 Aqui aparece só dia e mês. A data completa só o próprio membro e a administração veem.</p>';
  }
  function buscarPedidoNivel(){
    if(!usuario || !perfil || perfil.status!=="aprovado"){ pedidoNivelPendente = null; return Promise.resolve(); }
    return sb.from("mensagens_adm").select("*")
      .eq("perfil_id", usuario.id).eq("assunto", "Mudança de nível").eq("status", "aberta")
      .order("criado_em",{ascending:false}).limit(1)
      .then(function(r){
        var m = (!r.error && r.data && r.data[0]) || null;
        pedidoNivelPendente = m ? {id:m.id, para:nivelSolicitadoDe(m), criado_em:m.criado_em} : null;
      })
      .catch(function(){ pedidoNivelPendente = null; });
  }
  function recarregarApp(){
    return buscarJogoEAvisos().then(buscarLista).then(buscarLinkGrupo).then(buscarMeuContato).then(buscarAniversariantesMes).then(buscarPedidoNivel).then(buscarHistoricoMembro).then(buscarSorteios).then(function(){
      renderTudo();
    }).catch(erroMsg);
  }

  /* ---------- ADM ---------- */
  function rotuloPapel(papel){
    return papel==="master" ? "👑 Master" : (papel==="adm" ? "⚜️ ADM" : "Membro");
  }
  function botoesPapel(p, totalMasters){
    var master = ehMaster();
    var botoes = [];
    function btn(novoPapel, texto){
      var motivo = "";
      if(!master) motivo = "só Master promove ou rebaixa";
      else if(p.id===perfil.id && novoPapel!=="master") motivo = "você não pode rebaixar a si mesmo";
      else if(p.papel==="master" && novoPapel!=="master" && totalMasters<=1) motivo = "é o único Master; promova outro antes de rebaixar";
      botoes.push('<button class="btn '+(novoPapel==="membro" ? "btn-danger" : "btn-primary")+'" type="button" data-acao="alterar-papel" data-id="'+esc(p.id)+'" data-papel="'+novoPapel+'"'+
        (motivo ? ' disabled' : '')+'>'+esc(texto)+'</button>'+
        (motivo ? '<p class="hint">Botão desligado porque '+esc(motivo)+'.</p>' : ''));
    }
    if(p.papel==="membro"){
      btn("adm","⚜️ Promover para ADM");
      btn("master","👑 Promover para Master");
    } else if(p.papel==="adm"){
      btn("master","👑 Promover para Master");
      btn("membro","⬇️ Rebaixar para membro");
    } else if(p.papel==="master"){
      btn("adm","⬇️ Rebaixar para ADM");
      btn("membro","⬇️ Rebaixar para membro");
    }
    return '<div class="btn-row adm-papel-acoes">'+botoes.join("")+'</div>';
  }

  /* ---------- Ações (presença, ADM) ---------- */
  function comBotao(btn, texto, fn){
    if(btn){ btn.disabled = true; var antes = btn.innerHTML; btn.textContent = texto; }
    return fn().catch(erroMsg).then(function(){ if(btn && document.body.contains(btn)){ btn.disabled=false; btn.innerHTML=antes; } });
  }
  document.addEventListener("click", function(ev){
    var go = ev.target.closest("[data-go]");
    if(go){ irPara(go.getAttribute("data-go"), go.getAttribute("data-scroll")); return; }
    var wa = ev.target.closest("[data-wa]");
    if(wa){
      if(!perfil || perfil.status!=="aprovado"){ toast("🔒 O link do grupo só libera pra membro aprovado."); return; }
      if(!linkGrupo){ toast("O ADM ⚜️ ainda não salvou o link do grupo no site. 🔗"); return; }
      window.open(linkGrupo, "_blank", "noopener");
      return;
    }
    var btn = ev.target.closest("[data-acao]");
    if(!btn) return;
    var acao = btn.getAttribute("data-acao"), id = btn.getAttribute("data-id");
    limparMsg();
    if(acao==="confirmar"){
      var estadoConfirmar = estadoLista();
      if(!estadoConfirmar.aberta){
        mostrarMsg("aviso", textoAguardandoLista(estadoConfirmar) + " Confirmar presença fica desligado até a lista ser liberada pelo Master.");
        return;
      }
      if(estadoConfirmar.prazoEncerrado && !estadoConfirmar.prazoReaberto){
        mostrarMsg("aviso","🔒 As confirmações encerraram na " + estadoConfirmar.prazoTexto + ". Confirmar presença fica desligado — só ADM ou Master pode reabrir depois do prazo.");
        return;
      }
      comBotao(btn,"Confirmando…",function(){
        return sb.from("presencas").insert({jogo_id:jogo.id, perfil_id:perfil.id}).then(function(r){
          if(r.error) throw r.error;
          return buscarLista().then(function(){
            renderTudo();
            var m = minhaPresenca();
            toast(m && m.espera ? "Você entrou na lista de espera ⏳" : "Presença confirmada! ✅ Te vejo sexta, "+primeiroNome(perfil.nome)+".");
          });
        });
      });
    }
    else if(acao==="retirar"){
      comBotao(btn,"Tirando…",function(){
        return sb.from("presencas").delete().eq("jogo_id",jogo.id).eq("perfil_id",perfil.id).then(function(r){
          if(r.error) throw r.error;
          return subirPrimeiroEsperaSeVaga().then(function(nomeSubiu){
            renderTudo();
            toast(nomeSubiu
              ? "Nome tirado da lista. "+nomeSubiu+" subiu da espera pra tua vaga ✅"
              : "Nome tirado da lista. Quando der, volta! 🏐");
          });
        });
      });
    }
    else if(acao==="entendi-promovido"){
      var minhaPromovido=minhaPresenca();
      if(!minhaPromovido){ renderFaixaPromovido(); return; }
      promovidoAvisoFechadoId=minhaPromovido.id;
      comBotao(btn,"Fechando aviso…",function(){
        return sb.rpc("marcar_promovido_visto")
          .then(function(r){
            if(r.error) throw r.error;
            return buscarLista().then(function(){ renderTudo(); toast("Vaga confirmada ✅ Te vejo sexta!"); });
          })
          .catch(function(){
            renderFaixaPromovido();
            toast("Vaga confirmada ✅ Te vejo sexta!");
          });
      });
    }
    else if(acao==="marcar-agenda"){
      try {
        baixarIcsAgenda();
        toast("📅 Arquivo da agenda gerado! Abre ele pra confirmar o evento da sexta no teu celular.");
      } catch(e) {
        mostrarMsg("erro", "Não consegui gerar o arquivo da agenda neste celular. Usa o botão Abrir no Google Agenda, que já vai com título, data, horário e local preenchidos.", e && e.message);
      }
    }
    else if(acao==="pagar-pix"){
      var valorPix = Number(btn.getAttribute("data-valor")) >= 10 ? 10 : 3;
      if(!chavePix){ toast("🔒 A chave Pix ainda não foi cadastrada — pede pro ADM ⚜️ salvar no painel."); return; }
      var copiado = function(){ toast("Chave Pix copiada! 💰 Paga "+reais(valorPix)+" no teu banco e avisa o ADM ⚜️ o valor"+(valorPix>=10?" — marcado, você vira mensalista automático ⭐.":" — avulso, só esta sexta.")); };
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(chavePix).then(copiado).catch(function(){ window.prompt("Copia a chave Pix do JAV:", chavePix); });
      } else {
        window.prompt("Copia a chave Pix do JAV:", chavePix);
      }
    }
    else if(acao==="promover"){
      if(!estadoLista().aberta){
        mostrarMsg("aviso","⏳ A lista ainda não foi liberada pelo Master, então ninguém sobe da espera agora.");
        return;
      }
      comBotao(btn,"Subindo…",function(){
        return sb.from("presencas").update({espera:false,promovido_de_espera:true,promovido_em:new Date().toISOString()}).eq("id",id)
          .then(function(r){
            if(r.error){
              return sb.from("presencas").update({espera:false}).eq("id",id)
                .then(function(q){ if(q.error) throw q.error; });
            }
          })
          .then(function(){ return buscarLista().then(function(){ renderTudo(); toast("Jogador subiu pra lista ✅"); }); });
      });
    }
    else if(acao==="remover-presenca"){
      comBotao(btn,"Tirando…",function(){
        return sb.from("presencas").delete().eq("id",id)
          .then(function(r){
            if(r.error) throw r.error;
            return subirPrimeiroEsperaSeVaga().then(function(nomeSubiu){
              renderTudo();
              toast(nomeSubiu ? "Nome tirado da lista. "+nomeSubiu+" subiu da espera ✅" : "Nome tirado da lista.");
            });
          });
      });
    }
  });
  document.querySelectorAll("#bottom-nav button").forEach(function(b){
    b.addEventListener("click", function(){ irPara(b.getAttribute("data-view")); });
  });
  $("lista-busca").addEventListener("input", renderLista);
  $("btn-atualizar-lista").addEventListener("click", function(){
    var btn=this; comBotao(btn,"Atualizando…",function(){ return recarregarApp().then(function(){ toast("Lista atualizada 🔄"); }); });
  });

  /* ---------- Copiar p/ WhatsApp ---------- */
  function copiar(texto, feedbackId){
    function ok(){ feedback(feedbackId, "Copiado! Cola lá no grupo do WhatsApp 📋"); toast("Copiado pra área de transferência 📋"); }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(texto).then(ok).catch(function(){ copiarManual(texto, ok); });
    } else copiarManual(texto, ok);
  }
  function copiarManual(texto, ok){
    var ta=document.createElement("textarea"); ta.value=texto; ta.style.position="fixed"; ta.style.opacity="0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); ok(); } catch(e){ toast("Não consegui copiar — seleciona e copia na mão."); }
    document.body.removeChild(ta);
  }
  function textoLista(){
    var pagos = pagosDoJogo();
    var linhas = ["🏐 *JAV — Jardim Acácia Vôlei*",
      "📅 "+fmtData(jogo?jogo.data:proximaSextaISO())+" · "+fmtHora(jogo?jogo.hora:"19:00")+" · "+(jogo?jogo.local:"Praça do CRAS"),
      ""];
    var conf = confirmados(), esp = espera();
    linhas.push("*Confirmados ("+conf.length+"/"+(jogo?jogo.vagas:24)+")*");
    conf.forEach(function(p,i){
      var pf=perfisPorId[p.perfil_id]||{};
      linhas.push((i+1)+". "+(pf.nome||"Jogador")+((pf.papel==="adm"||pf.papel==="master")?" ⚜️":"")+" ✅"+(pagos[p.perfil_id]?" 💰":""));
    });
    if(esp.length){
      linhas.push("", "*Lista de espera*");
      esp.forEach(function(p,i){ linhas.push((i+1)+". "+nomeDe(p.perfil_id)); });
    }
    linhas.push("", "💰 = já pagou · R$ 3 avulso / R$ 10 mensal no Pix");
    return linhas.join("\n");
  }
  $("btn-copiar-lista").addEventListener("click", function(){
    if(!jogo){ feedback("lista-feedback","Ainda não tem jogo aberto pra copiar a lista.",true); return; }
    copiar(textoLista(), "lista-feedback");
  });

  /* ---------- Times ---------- */
  document.querySelectorAll("#formato-seg button").forEach(function(b){
    b.addEventListener("click", function(){
      formatoTimes = +b.getAttribute("data-times");
      document.querySelectorAll("#formato-seg button").forEach(function(x){
        x.setAttribute("aria-pressed", x===b ? "true" : "false");
      });
    });
  });
  function pesoNivel(n){ return {iniciante:1,intermediario:2,avancado:3}[n]||2; }

  /* Sorteios salvos ficam na tabela configuracoes (chave sorteio_times),
     que já existe: membro aprovado lê, só ADM/master grava. Sem tabela nova. */
  function buscarSorteios(){
    if(!perfil || perfil.status!=="aprovado"){ sorteiosSalvos=[]; sorteiosErro=null; renderSorteiosHistorico(); return Promise.resolve(); }
    return sb.from("configuracoes").select("valor").eq("chave","sorteio_times").maybeSingle()
      .then(function(r){
        if(r.error) throw r.error;
        var lista = [];
        if(r.data && r.data.valor){
          try { lista = JSON.parse(r.data.valor); } catch(e){ lista = []; }
        }
        sorteiosSalvos = Array.isArray(lista) ? lista.filter(function(x){ return x && Array.isArray(x.times); }) : [];
        sorteiosErro = null;
      })
      .catch(function(error){ sorteiosErro = error; })
      .then(function(){ renderSorteiosHistorico(); });
  }
  function htmlSorteioSalvo(sv){
    var times = sv.times.map(function(time, ti){
      return '<div class="team"><h3>Time '+(ti+1)+'</h3><ul>'
        + time.map(function(j, ji){
            var eu = perfil && j.id===perfil.id;
            return '<li><span>'+(ji===0?"⭐ ":"")+esc(j.nome||"Jogador")+(eu?" (você)":"")+'</span><small>'+esc(rotuloNivel(j.nivel))+'</small></li>';
          }).join("")
        + '</ul></div>';
    }).join("");
    return '<h4 style="margin:16px 0 8px">🎲 Sexta de '+esc(fmtData(sv.data))+' · '+esc(sv.times.length)+' times</h4>'
      + '<div class="teams-grid">'+times+'</div>';
  }
  function renderSorteiosHistorico(){
    var html;
    if(sorteiosErro){
      html = '<div class="feedback show warn">⚠️ Não consegui carregar os times salvos agora: '
        + esc(traduzirErro(sorteiosErro))
        + ' Confere a internet e recarrega a página pra tentar de novo.</div>';
    } else if(!sorteiosSalvos.length){
      html = '<div class="empty">Nenhum sorteio salvo ainda. Quando o ADM ⚜️ sortear e salvar, os times da sexta ficam guardados aqui — e os próximos sorteios evitam repetir essas duplas.</div>';
    } else {
      var recentes = sorteiosSalvos.slice().sort(function(a,b){
        return String(b.data||"").localeCompare(String(a.data||"")) ||
               String(b.criado_em||"").localeCompare(String(a.criado_em||""));
      }).slice(0,6);
      html = recentes.map(htmlSorteioSalvo).join("")
        + (sorteiosSalvos.length>6 ? '<p class="hint">Mostrando os 6 sorteios mais recentes de '+sorteiosSalvos.length+' salvos.</p>' : '');
    }
    ["sorteios-historico","historico-times"].forEach(function(id){
      var el = $(id); if(el) el.innerHTML = html;
    });
  }
  function chavePar(a,b){ return a<b ? a+"|"+b : b+"|"+a; }
  function penalidadesHistorico(){
    // Dupla que jogou junta pesa mais quanto mais recente foi o sorteio.
    var pen = {}, pesos = [6,4,3,2,1,1];
    var recentes = sorteiosSalvos.slice().sort(function(a,b){
      return String(b.criado_em||b.data||"").localeCompare(String(a.criado_em||a.data||""));
    }).slice(0,6);
    recentes.forEach(function(sv, idx){
      sv.times.forEach(function(time){
        for(var i=0;i<time.length;i++) for(var j=i+1;j<time.length;j++){
          if(!time[i].id || !time[j].id) continue;
          var k = chavePar(time[i].id, time[j].id);
          pen[k] = (pen[k]||0) + pesos[idx];
        }
      });
    });
    return {pen:pen, considerados:recentes.length};
  }
  function buscarExperiencia(){
    // Presenças confirmadas em jogos passados, por jogador (experiência no baba).
    return Promise.all([
      sb.from("jogos").select("id").lt("data", hojeSP()).neq("status","cancelado"),
      sb.from("presencas").select("jogo_id,perfil_id,espera").eq("espera", false)
    ]).then(function(rs){
      if(rs[0].error) throw rs[0].error;
      if(rs[1].error) throw rs[1].error;
      var passados = {};
      (rs[0].data||[]).forEach(function(j){ passados[j.id]=true; });
      var cont = {};
      (rs[1].data||[]).forEach(function(pr){
        if(passados[pr.jogo_id]) cont[pr.perfil_id] = (cont[pr.perfil_id]||0)+1;
      });
      return cont;
    });
  }
  function pontuarTimes(times, pen){
    var forcas = times.map(function(t){ return t.reduce(function(s,j){return s+j.peso;},0); });
    var exps = times.map(function(t){ return t.reduce(function(s,j){return s+j.exp;},0); });
    var mediaF = forcas.reduce(function(a,b){return a+b;},0)/times.length;
    var mediaE = exps.reduce(function(a,b){return a+b;},0)/times.length;
    var pontos = 0, repetidas = 0;
    times.forEach(function(t, ti){
      pontos += Math.abs(forcas[ti]-mediaF)*10;
      pontos += Math.abs(exps[ti]-mediaE)*1.5;
      pontos += Math.abs(t.length - times[0].length)*20;
      var levantadores = t.filter(function(j){ return j.posicao==="levantador"; }).length;
      pontos += Math.abs(levantadores-1)*4;
      for(var i=0;i<t.length;i++) for(var j=i+1;j<t.length;j++){
        var p = pen[chavePar(t[i].id,t[j].id)]||0;
        if(p>0) repetidas++;
        pontos += p*6;
      }
    });
    return {pontos:pontos, repetidas:repetidas};
  }
  function sortearComHistorico(jogadores, qtd, pen){
    var melhor = null, melhorNota = null;
    for(var tentativa=0; tentativa<500; tentativa++){
      var lista = jogadores.slice();
      lista.sort(function(){ return Math.random()-0.5; });
      lista.sort(function(a,b){ return b.peso-a.peso; });
      var times = [];
      for(var i=0;i<qtd;i++) times.push([]);
      lista.forEach(function(jog, idx){
        var rodada = Math.floor(idx/qtd), pos = idx%qtd;
        var destino = (rodada%2===0) ? pos : (qtd-1-pos); // serpente: equilibra nível
        times[destino].push(jog);
      });
      var nota = pontuarTimes(times, pen);
      if(!melhorNota || nota.pontos < melhorNota.pontos){ melhor = times; melhorNota = nota; }
    }
    // Capitão = maior nível do time, primeiro da lista.
    melhor.forEach(function(t){ t.sort(function(a,b){ return b.peso-a.peso; }); });
    return {times:melhor, repetidas:melhorNota.repetidas};
  }
  $("btn-sortear").addEventListener("click", function(){
    if(!ehAdm()){ feedback("times-feedback","Só o ADM ⚜️ pode sortear os times.",true); return; }
    var conf = confirmados();
    if(conf.length < formatoTimes){
      feedback("times-feedback","Só tem "+conf.length+" confirmado(s) — precisa de pelo menos "+formatoTimes+" pra montar "+formatoTimes+" times. Confirma presença na lista primeiro!",true);
      return;
    }
    var btn = $("btn-sortear");
    btn.disabled = true; btn.textContent = "🎲 Sorteando com o histórico…";
    Promise.all([buscarSorteios(), buscarExperiencia()]).then(function(rs){
      var experiencia = rs[1] || {};
      var hist = penalidadesHistorico();
      var jogadores = conf.map(function(p){
        var pf = perfisPorId[p.perfil_id]||{};
        return { id:p.perfil_id, nome: pf.nome||"Jogador", nivel: pf.nivel, peso: pesoNivel(pf.nivel),
                 papel: pf.papel, posicao: pf.posicao,
                 exp: Math.min(experiencia[p.perfil_id]||0, 10) };
      });
      var resultado = sortearComHistorico(jogadores, formatoTimes, hist.pen);
      var times = resultado.times;
      timesSorteados = times;
      sorteioAtualSalvo = false;
      $("btn-copiar-times").disabled = false;
      var btnSalvar = $("btn-salvar-sorteio");
      btnSalvar.disabled = false;
      btnSalvar.textContent = "💾 Salvar este sorteio no histórico";
      $("times-resultado").innerHTML = '<div class="teams-grid">' + times.map(function(time, ti){
        var soma = time.reduce(function(s,j){ return s+j.peso; },0);
        return '<div class="team"><h3>Time '+(ti+1)+' <span class="pill blue">força '+soma+'</span></h3><ul>'
          + time.map(function(j, ji){
              return '<li><span>'+(ji===0?"⭐ ":"")+esc(j.nome)+((j.papel==="adm"||j.papel==="master")?" ⚜️":"")+'</span><small>'+esc(rotuloNivel(j.nivel))+'</small></li>';
            }).join("")
          + '</ul></div>';
      }).join("") + '</div>';
      feedback("times-feedback",
        "Times sorteados olhando o histórico: " +
        (hist.considerados
          ? hist.considerados+" sorteio(s) anterior(es) considerado(s), pra não repetir as mesmas duplas"
          : "ainda não há sorteio salvo, então valeu o equilíbrio por nível e presenças passadas") +
        (resultado.repetidas
          ? ". Mesmo assim sobraram "+resultado.repetidas+" dupla(s) repetida(s) — com esse tanto de gente nem sempre dá pra zerar."
          : ". Nenhuma dupla repetida dos sorteios salvos! 🎉") +
        " Não gostou? Toca em Sortear de novo. Gostou? Salva no histórico 💾");
    }).catch(function(error){
      feedback("times-feedback","⚠️ Não consegui sortear agora: "+traduzirErro(error)+" Confere a internet e toca em Sortear de novo — nenhum time foi salvo.",true);
    }).then(function(){
      btn.disabled = false; btn.textContent = "🎲 Sortear times equilibrados";
    });
  });
  $("btn-salvar-sorteio").addEventListener("click", function(){
    if(!ehAdm()){ feedback("times-feedback","Só o ADM ⚜️ pode salvar o sorteio no histórico.",true); return; }
    if(!timesSorteados){ feedback("times-feedback","Sorteia os times primeiro, depois salva no histórico.",true); return; }
    if(salvandoSorteio || sorteioAtualSalvo) return;
    var btn = $("btn-salvar-sorteio");
    salvandoSorteio = true;
    btn.disabled = true; btn.textContent = "Salvando no histórico…";
    buscarSorteios().then(function(){
      if(sorteiosErro) throw sorteiosErro;
      var dataJogo = jogo ? jogo.data : proximaSextaISO();
      var novo = {
        jogo_id: jogo ? jogo.id : null,
        data: dataJogo,
        formato: timesSorteados.length,
        criado_em: new Date().toISOString(),
        times: timesSorteados.map(function(time){
          return time.map(function(j){ return {id:j.id, nome:j.nome, nivel:j.nivel}; });
        })
      };
      // Um sorteio oficial por jogo: salvar de novo troca o daquele jogo.
      var lista = sorteiosSalvos.filter(function(sv){
        return !(sv.data===dataJogo && ((sv.jogo_id||null)===(novo.jogo_id||null)));
      });
      lista.push(novo);
      lista = lista.slice(-24);
      return sb.from("configuracoes").upsert(
        {chave:"sorteio_times", valor:JSON.stringify(lista), atualizado_em:new Date().toISOString()},
        {onConflict:"chave"}
      ).then(function(r){
        if(r.error) throw r.error;
        sorteiosSalvos = lista;
        sorteioAtualSalvo = true;
        renderSorteiosHistorico();
        btn.textContent = "✅ Sorteio salvo no histórico";
        feedback("times-feedback","Sorteio salvo! 📜 Ele já aparece em Times das sextas anteriores e entra na conta do próximo sorteio, pra não repetir as duplas.");
      });
    }).catch(function(error){
      btn.disabled = false; btn.textContent = "💾 Salvar este sorteio no histórico";
      feedback("times-feedback","⚠️ Não consegui salvar o sorteio: "+traduzirErro(error)+" Os times continuam na tela — confere a internet e toca em Salvar de novo.",true);
    }).then(function(){ salvandoSorteio = false; });
  });
  $("btn-copiar-times").addEventListener("click", function(){
    if(!timesSorteados) return;
    var linhas = ["🎲 *JAV — times da sexta ("+fmtDataCurta(jogo?jogo.data:proximaSextaISO())+")*", ""];
    timesSorteados.forEach(function(time, ti){
      linhas.push("*Time "+(ti+1)+"*");
      time.forEach(function(j, ji){ linhas.push((ji===0?"⭐ ":"• ")+j.nome); });
      linhas.push("");
    });
    linhas.push("⭐ = capitão · Chegar 15 min antes! 🏐");
    copiar(linhas.join("\n"), "times-feedback");
  });

  /* ---------- Clube: feedback, mensagem, perfil ---------- */
  document.querySelectorAll("#stars button").forEach(function(b){
    b.addEventListener("click", function(){
      notaFeedback = +b.getAttribute("data-star");
      document.querySelectorAll("#stars button").forEach(function(x){
        x.classList.toggle("on", +x.getAttribute("data-star") <= notaFeedback);
      });
    });
  });
  $("form-feedback").addEventListener("submit", function(ev){
    ev.preventDefault(); limparMsg();
    if(!notaFeedback){ feedback("feedback-feedback","Toca nas estrelas pra dar tua nota primeiro ⭐",true); return; }
    var btn=$("btn-feedback");
    comBotao(btn,"Enviando…",function(){
      return sb.from("feedback").insert({perfil_id:perfil.id, jogo_id:jogo?jogo.id:null, estrelas:notaFeedback, texto:$("feedback-texto").value.trim()||null})
        .then(function(r){
          if(r.error) throw r.error;
          $("feedback-texto").value=""; notaFeedback=0;
          document.querySelectorAll("#stars button").forEach(function(x){ x.classList.remove("on"); });
          feedback("feedback-feedback","Opinião enviada! Valeu por ajudar a melhorar o baba ⭐");
        });
    });
  });
  function buscarMinhasMensagens(){
    return sb.from("mensagens_adm").select("*").eq("perfil_id",perfil.id).order("criado_em",{ascending:false}).limit(10)
      .then(function(r){
        var lista = (!r.error && r.data) || [];
        $("minhas-mensagens").innerHTML = lista.length
          ? '<h3 style="margin-top:22px">Minhas mensagens</h3>' + lista.map(function(m){
              return '<div class="msg-item"><div class="head-row"><h3 style="margin:0">'+esc(m.assunto)+'</h3>'
                + '<span class="pill '+(m.status==="aberta"?"amber":"blue")+'">'+esc(m.status)+'</span></div>'
                + '<p style="margin-top:8px">'+esc(m.texto)+'</p><p class="when muted small">'+esc(fmtQuando(m.criado_em))+'</p>'
                + (m.resposta ? '<div class="resposta">⚜️ ADM: '+esc(m.resposta)+'</div>' : '<p class="hint">Aguardando resposta do ADM…</p>')
                + '</div>';
            }).join("")
          : '';
      });
  }
  $("form-mensagem").addEventListener("submit", function(ev){
    ev.preventDefault(); limparMsg();
    var btn=$("btn-mensagem");
    comBotao(btn,"Enviando…",function(){
      return sb.from("mensagens_adm").insert({perfil_id:perfil.id, assunto:$("mensagem-assunto").value, texto:$("mensagem-texto").value.trim()})
        .then(function(r){
          if(r.error) throw r.error;
          $("mensagem-texto").value="";
          feedback("mensagem-feedback","Mensagem enviada pro ADM ⚜️ A resposta aparece aqui embaixo.");
          return buscarMinhasMensagens();
        });
    });
  });
  $("painel-nivel").addEventListener("change", function(){
    nivelPainelEditado = true;
    var fb = $("painel-nivel-feedback");
    fb.textContent = ""; fb.className = "feedback";
  });
  $("form-nivel-painel").addEventListener("submit", function(ev){
    ev.preventDefault(); limparMsg();
    if(enviandoPedidoNivel) return;
    var seletor = $("painel-nivel"), btn = $("btn-solicitar-nivel-painel");
    var novoNivel = seletor.value;
    if(["iniciante","intermediario","avancado"].indexOf(novoNivel) === -1){
      feedback("painel-nivel-feedback", "Escolhe um nível válido: Iniciante, Intermediário ou Avançado.", true);
      seletor.focus();
      return;
    }
    if(!sb || !usuario || !perfil || perfil.status !== "aprovado" || perfil.id !== usuario.id){
      feedback("painel-nivel-feedback", "Não consegui confirmar tua conta de membro aprovado. Sai da conta, entra de novo e tenta solicitar outra vez.", true);
      return;
    }
    if(pedidoNivelPendente){
      feedback("painel-nivel-feedback",
        "Você já tem um pedido aguardando o Master: mudar para " + rotuloNivel(pedidoNivelPendente.para) +
        ". Não enviei outro pedido. Teu nível continua " + rotuloNivel(perfil.nivel) + " até ele decidir.", true);
      return;
    }
    if(novoNivel === perfil.nivel){
      nivelPainelEditado = false;
      feedback("painel-nivel-feedback",
        "Teu nível já é " + rotuloNivel(perfil.nivel) + ". Escolhe um nível diferente pra solicitar a mudança.", true);
      return;
    }
    enviandoPedidoNivel = true;
    seletor.disabled = true;
    btn.disabled = true;
    btn.textContent = "Registrando pedido…";
    // O pedido fica em mensagens_adm; o nível em perfis NÃO muda aqui.
    // Só o Master aprova/recusa no Painel ADM (adm.html).
    sb.from("mensagens_adm").select("*")
      .eq("perfil_id", usuario.id).eq("assunto", "Mudança de nível").eq("status", "aberta")
      .order("criado_em",{ascending:false}).limit(1)
      .then(function(r){
        if(r.error) throw r.error;
        var existente = (r.data && r.data[0]) || null;
        if(existente){
          pedidoNivelPendente = {id:existente.id, para:nivelSolicitadoDe(existente), criado_em:existente.criado_em};
          nivelPainelEditado = false;
          renderPainelMembro();
          feedback("painel-nivel-feedback",
            "Você já tinha um pedido aguardando o Master: mudar para " + rotuloNivel(pedidoNivelPendente.para) +
            ". Não enviei outro pedido. Teu nível continua " + rotuloNivel(perfil.nivel) + " até ele decidir.", true);
          return null;
        }
        return sb.from("mensagens_adm").insert({
          perfil_id: usuario.id,
          assunto: "Mudança de nível",
          texto: "[solicitacao-nivel] de=" + perfil.nivel + " para=" + novoNivel +
            "\nSolicito mudar meu nível de " + rotuloNivel(perfil.nivel) + " para " + rotuloNivel(novoNivel) +
            ". Aguardo autorização do Master — meu nível atual continua " + rotuloNivel(perfil.nivel) + " até a aprovação."
        }).select().single();
      })
      .then(function(r){
        if(!r) return; // já existia pedido aguardando
        if(r.error) throw r.error;
        pedidoNivelPendente = {id:r.data.id, para:novoNivel, criado_em:r.data.criado_em};
        nivelPainelEditado = false;
        renderPainelMembro();
        feedback("painel-nivel-feedback",
          "Pedido registrado! ⏳ Solicitação de " + rotuloNivel(perfil.nivel) + " para " + rotuloNivel(novoNivel) +
          " aguardando autorização do Master. Teu nível continua " + rotuloNivel(perfil.nivel) +
          " — só muda se ele aprovar. A resposta aparece em Clube > Minhas mensagens.");
        toast("Pedido de nível enviado pro Master ⏳");
      })
      .catch(function(error){
        feedback("painel-nivel-feedback",
          "Não consegui registrar teu pedido agora. " + traduzirErro(error) +
          (error && error.message ? " Detalhe: " + error.message : "") +
          " Nenhum pedido foi enviado e teu nível continua " + rotuloNivel(perfil.nivel) +
          " — confere a internet e toca em Solicitar mudança de nível de novo.", true);
      })
      .then(function(){
        enviandoPedidoNivel = false;
        renderPainelMembro();
      });
  });
  $("form-perfil").addEventListener("submit", function(ev){
    ev.preventDefault(); limparMsg();
    var nascimento = validarCampoNascimento($("perfil-nascimento"), true);
    if(!nascimento.ok){
      feedback("perfil-feedback", nascimento.erro, true);
      $("perfil-nascimento").focus();
      return;
    }
    var btn=$("btn-perfil");
    comBotao(btn,"Salvando…",function(){
      // Sem nivel aqui de propósito: nível só muda com autorização do Master.
      // Data completa fica em contatos (dono + administração), nunca em perfis.
      return sb.from("perfis").update({nome:$("perfil-nome").value.trim(), posicao:$("perfil-posicao").value}).eq("id",perfil.id)
        .select().single()
        .then(function(r){
          if(r.error) throw r.error;
          perfil = r.data;
          if(!meuContato){
            if(nascimento.iso){
              throw new Error("Teu nome e posição foram salvos, mas não achei teu contato privado pra guardar a data de nascimento. Fala com a administração pra completar teu cadastro — a data não foi salva.");
            }
            return null;
          }
          return sb.from("contatos").update({data_nascimento:nascimento.iso})
            .eq("perfil_id",perfil.id).select().single()
            .then(function(q){
              if(q.error) throw new Error("Teu nome e posição foram salvos, mas a data de nascimento não foi salva ("+(q.error.message||q.error)+"). Se a administração ainda não ativou o campo no banco, pede pra ela ativar e tenta de novo.");
              meuContato = q.data; meuContatoErro = null;
            });
        })
        .then(function(){
          nivelPainelEditado = false;
          return buscarAniversariantesMes().then(function(){
            renderTudo();
            feedback("perfil-feedback","Perfil salvo! ✅"+(nascimento.iso ? " Data de nascimento guardada só pra você e pra administração. 🎂" : ""));
          });
        })
        .catch(function(error){
          renderTudo();
          feedback("perfil-feedback", traduzirErro(error) + (error && error.message ? " Detalhe: " + error.message : ""), true);
        });
    });
  });


  function prepararFotoPerfil(arquivo){
    return new Promise(function(resolve,reject){
      if(!arquivo){ reject(new Error("Escolhe uma foto primeiro, no campo Escolher foto do celular.")); return; }
      if(["image/jpeg","image/png","image/webp"].indexOf(arquivo.type)<0){
        reject(new Error("Essa foto não é JPG, PNG ou WEBP. Escolhe uma foto nesses formatos."));
        return;
      }
      if(arquivo.size>8*1024*1024){
        reject(new Error("Essa foto está muito pesada (mais de 8 MB). Escolhe uma foto menor."));
        return;
      }
      var url=URL.createObjectURL(arquivo);
      var img=new Image();
      img.onload=function(){
        try{
          var lado=Math.min(img.naturalWidth,img.naturalHeight);
          var canvas=document.createElement("canvas");
          canvas.width=512; canvas.height=512;
          var ctx=canvas.getContext("2d");
          ctx.drawImage(img,(img.naturalWidth-lado)/2,(img.naturalHeight-lado)/2,lado,lado,0,0,512,512);
          URL.revokeObjectURL(url);
          canvas.toBlob(function(blob){
            if(blob) resolve(blob);
            else reject(new Error("Não consegui preparar essa foto neste celular. Tenta outra foto."));
          },"image/jpeg",0.85);
        }catch(e){ URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror=function(){ URL.revokeObjectURL(url); reject(new Error("Não consegui abrir essa foto. Tenta outra imagem do celular.")); };
      img.src=url;
    });
  }
  $("btn-enviar-foto").addEventListener("click",function(){
    var btn=this, campo=$("foto-perfil-arquivo");
    var arquivo=campo && campo.files && campo.files[0];
    btn.disabled=true; var textoAntes=btn.textContent; btn.textContent="Enviando foto…";
    prepararFotoPerfil(arquivo)
      .then(function(blob){
        var caminho=perfil.id+"/perfil.jpg";
        return sb.storage.from("avatares").upload(caminho,blob,{
            upsert:true, contentType:"image/jpeg", cacheControl:"3600"
          })
          .then(function(r){
            if(r.error) throw new Error("Não consegui enviar a foto ("+(r.error.message||r.error)+"). Se a área de fotos ainda não foi ativada no banco, pede pro Master rodar o SQL preparado. Tua foto antiga continua como estava.");
            return sb.from("perfis").update({foto_path:caminho}).eq("id",perfil.id).select().single();
          })
          .then(function(r){
            if(r.error) throw new Error("A foto subiu, mas não consegui ligar ela ao teu perfil ("+(r.error.message||r.error)+"). Se a coluna de foto ainda não foi ativada no banco, pede pro Master rodar o SQL preparado.");
            perfil=r.data; delete fotoUrls[caminho]; delete fotoUrlsExpira[caminho];
            if(campo) campo.value="";
            return buscarLista().then(function(){
              renderTudo();
              feedback("foto-perfil-feedback","Foto de perfil salva! 📷 Ela aparece na lista, no histórico e na análise interna. Só membro aprovado vê.");
            });
          });
      })
      .catch(function(error){
        feedback("foto-perfil-feedback", error && error.message ? error.message : "Não consegui enviar a foto. Tenta de novo.", true);
      })
      .then(function(){ btn.disabled=false; btn.textContent=textoAntes; });
  });
  $("btn-remover-foto").addEventListener("click",function(){
    var btn=this;
    if(!perfil.foto_path){
      feedback("foto-perfil-feedback","Você ainda não tem foto de perfil — o site está mostrando as iniciais do teu nome.");
      return;
    }
    if(!window.confirm("Remover tua foto de perfil? O site volta a mostrar as iniciais do teu nome.")) return;
    btn.disabled=true; var textoAntes=btn.textContent; btn.textContent="Removendo foto…";
    var caminho=perfil.foto_path;
    sb.from("perfis").update({foto_path:null}).eq("id",perfil.id).select().single()
      .then(function(r){
        if(r.error) throw r.error;
        perfil=r.data; delete fotoUrls[caminho]; delete fotoUrlsExpira[caminho];
        return sb.storage.from("avatares").remove([caminho])
          .then(function(){ return buscarLista(); })
          .then(function(){
            renderTudo();
            feedback("foto-perfil-feedback","Foto removida. Agora o site mostra as iniciais do teu nome.");
          });
      })
      .catch(function(error){
        feedback("foto-perfil-feedback","Não consegui remover a foto: "+(error.message||error)+". Ela continua aparecendo por enquanto.",true);
      })
      .then(function(){ btn.textContent=textoAntes; btn.disabled=!perfil.foto_path; });
  });

  function mascaraTelefone(el){ el.addEventListener("input",function(){ var v=el.value.replace(/\D/g,"").slice(0,11); if(v.length>6) v="("+v.slice(0,2)+") "+v.slice(2,7)+"-"+v.slice(7); else if(v.length>2) v="("+v.slice(0,2)+") "+v.slice(2); else if(v.length>0) v="("+v; el.value=v; }); }
  ["cad-telefone","cad-emergencia-telefone","comp-telefone","comp-emergencia-telefone"].forEach(function(id){ var el=$(id); if(el) mascaraTelefone(el); });
  ["cad-nascimento","comp-nascimento","perfil-nascimento"].forEach(function(id){ mascaraDataNascimento($(id)); });
  function emailValido(v){ return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v.trim()); }
  /* ---------- Entrada: login, cadastro, sair ---------- */
  function trocarAba(qual){
    var cadastro = qual==="cadastro";
    $("aba-cadastro").setAttribute("aria-selected", cadastro?"true":"false");
    $("aba-entrar").setAttribute("aria-selected", cadastro?"false":"true");
    $("form-cadastro").hidden = !cadastro;
    $("form-entrar").hidden = cadastro;
  }
  $("aba-entrar").addEventListener("click", function(){ trocarAba("entrar"); });
  $("aba-cadastro").addEventListener("click", function(){ trocarAba("cadastro"); });
  document.querySelectorAll("[data-pw]").forEach(function(b){
    b.addEventListener("click", function(){
      var input = $(b.getAttribute("data-pw"));
      var mostrar = input.type==="password";
      input.type = mostrar ? "text" : "password";
      b.textContent = mostrar ? "Ocultar" : "Mostrar";
    });
  });
  function lerDados(prefixo){
    var nascimento = validarCampoNascimento($(prefixo+"nascimento"), true);
    if(!nascimento.ok){
      var erro = new Error(nascimento.erro);
      erro.campoNascimento = prefixo+"nascimento";
      throw erro;
    }
    return {
      nome: $(prefixo+"nome").value.trim(),
      nivel: $(prefixo+"nivel").value,
      posicao: $(prefixo+"posicao").value,
      data_nascimento: nascimento.iso,
      telefone: $(prefixo+"telefone").value.trim(),
      emergencia_nome: $(prefixo+"emergencia-nome").value.trim(),
      emergencia_telefone: $(prefixo+"emergencia-telefone").value.trim()
    };
  }
  function gravarPerfilEContato(user, dados){
    return sb.from("perfis").select("*").eq("id",user.id).maybeSingle().then(function(r){
      if(r.error) throw r.error;
      if(r.data){
        return sb.from("perfis").update({posicao:dados.posicao}).eq("id",user.id)
          .then(function(r3){ if(r3.error) throw r3.error; return r.data; });
      }
      return sb.from("perfis").insert({id:user.id, nome:dados.nome, nivel:dados.nivel, posicao:dados.posicao})
        .select().single().then(function(r2){ if(r2.error) throw r2.error; return r2.data; });
    }).then(function(pf){
      return sb.from("contatos").select("perfil_id,data_nascimento").eq("perfil_id",user.id).maybeSingle().then(function(r){
        if(r.error) throw r.error;
        if(r.data){
          return sb.from("contatos").update({telefone:dados.telefone,
              emergencia_nome:dados.emergencia_nome, emergencia_telefone:dados.emergencia_telefone,
              data_nascimento:dados.data_nascimento})
            .eq("perfil_id",user.id)
            .then(function(r2){ if(r2.error) throw r2.error; return pf; });
        }
        return sb.from("contatos").insert({perfil_id:user.id, telefone:dados.telefone,
          emergencia_nome:dados.emergencia_nome, emergencia_telefone:dados.emergencia_telefone,
          data_nascimento:dados.data_nascimento})
          .then(function(r2){ if(r2.error) throw r2.error; return pf; });
      });
    });
  }
  function mostrarPendente(){
    mostrarTela("tela-pendente");
    var bloqueado = perfil.status==="bloqueado";
    $("pendente-titulo").textContent = bloqueado ? "Cadastro não liberado" : "Cadastro aguardando aprovação";
    $("pendente-pill").textContent = bloqueado ? "Bloqueado" : "Pendente";
    $("pendente-pill").className = "pill " + (bloqueado ? "red" : "amber");
    $("pendente-texto").textContent = bloqueado
      ? "Teu cadastro não foi liberado pela administração. Fala com o ADM ⚜️ no grupo pra entender e resolver."
      : "Fala, "+primeiroNome(perfil.nome)+"! Teu cadastro chegou. Agora o ADM ⚜️ precisa aprovar pra liberar a lista da sexta, os times e o resto do site.";
    $("pendente-perfil").innerHTML =
      '<div class="summary-row"><span class="k">Nome</span><span>'+esc(perfil.nome)+'</span></div>'
      + '<div class="summary-row"><span class="k">E-mail do login</span><span>'+esc(usuario.email||"")+'</span></div>'
      + '<div class="summary-row"><span class="k">Nível · Posição</span><span>'+esc(rotuloNivel(perfil.nivel))+' · '+esc(rotuloPosicao(perfil.posicao))+'</span></div>'
      + '<div class="summary-row"><span class="k">Data de nascimento</span><span>'+
        (meuContato && meuContato.data_nascimento ? esc(fmtDataNascimento(meuContato.data_nascimento)) : 'Ainda não cadastrada')+
        '<br><small>Só você e a administração veem a data completa.</small></span></div>'
      + '<div class="summary-row"><span class="k">Status</span><span class="pill '+(bloqueado?"red":"amber")+'">'+esc(perfil.status)+'</span></div>';
    $("hero-status").textContent = bloqueado ? "Cadastro não liberado" : "Aguardando aprovação";
  }
  function entrarNoSite(){
    mostrarTela(null);
    $("app").hidden = false; document.body.classList.remove("nao-logado");
    $("bottom-nav").hidden = false;
    $("painel-adm-row").hidden = !ehAdm();
    irPara("inicio");
    return recarregarApp().then(buscarMinhasMensagens);
  }
  function aposLogin(user){
    usuario = user;
    return sb.from("perfis").select("*").eq("id",user.id).maybeSingle().then(function(r){
      if(r.error) throw r.error;
      perfil = r.data;
      if(!perfil){
        // Primeiro acesso (ex.: Google): nome vem da conta, resto ele completa.
        var meta = user.user_metadata || {};
        var nomeGoogle = meta.full_name || meta.name || "";
        if(nomeGoogle && !$("comp-nome").value) $("comp-nome").value = nomeGoogle;
        mostrarTela("tela-completar"); $("hero-status").textContent="Completar cadastro";
        mostrarMsg("aviso","Falta só completar teus dados aqui embaixo pra entrar na fila de aprovação do ADM ⚜️.");
        return;
      }
      if(perfil.status!=="aprovado"){
        return buscarMeuContato().then(function(){
          if(perfil.status==="pendente" && !meuContato){
            $("comp-nome").value = perfil.nome||"";
            if(perfil.nivel) $("comp-nivel").value = perfil.nivel;
            if(perfil.posicao) $("comp-posicao").value = perfil.posicao;
            mostrarTela("tela-completar"); $("hero-status").textContent="Completar cadastro";
            mostrarMsg("aviso","Tua conta já existe e está pendente de aprovação. Falta só completar teus dados aqui embaixo.");
            return;
          }
          mostrarPendente();
        });
      }
      return entrarNoSite().then(function(){
        toast("Você entrou no site do JAV! 🏐 Fala, "+primeiroNome(perfil.nome)+".");
      });
    }).catch(function(error){
      mostrarTela("tela-acesso"); erroMsg(error);
    });
  }
  $("form-entrar").addEventListener("submit", function(ev){
    ev.preventDefault(); limparMsg();
    if(!sb){ mostrarMsg("erro","A ligação com o banco não carregou. Recarrega a página e tenta de novo."); return; }
    var btn=$("btn-entrar");
    comBotao(btn,"Entrando…",function(){
      return sb.auth.signInWithPassword({email:$("entrar-email").value.trim(), password:$("entrar-senha").value})
        .then(function(r){
          if(r.error) throw r.error;
          mostrarTela("tela-carregando");
          return aposLogin(r.data.user);
        });
    });
  });
  $("btn-entrar-google").addEventListener("click", function(){
    limparMsg();
    if(!sb){ mostrarMsg("erro","A ligação com o banco não carregou. Recarrega a página e tenta de novo."); return; }
    var btn=this;
    comBotao(btn,"Abrindo o Google…",function(){
      // Confere antes de sair da página: provedor desligado devolveria
      // uma página de erro crua do Supabase, sem volta pro site.
      return fetch(SUPABASE_URL + "/auth/v1/settings", {headers:{apikey:SUPABASE_PUBLISHABLE_KEY}})
        .then(function(r){ return r.ok ? r.json() : null; })
        .catch(function(){ return null; })
        .then(function(cfg){
          if(cfg && cfg.external && cfg.external.google===false)
            throw new Error("Unsupported provider: provider is not enabled");
          return sb.auth.signInWithOAuth({
            provider:"google",
            options:{ redirectTo: window.location.origin + window.location.pathname }
          });
        })
        .then(function(r){
          if(r && r.error) throw r.error;
          // Sem erro, o navegador sai daqui pro Google e volta logado.
        });
    });
  });
  function urlDoSite(){
    return window.location.origin + window.location.pathname.replace(/[^/]*$/, "");
  }
  $("btn-recuperar-senha").addEventListener("click", function(){
    limparMsg();
    if(!sb){ mostrarMsg("erro","A ligação com o banco não carregou. Recarrega a página e tenta de novo."); return; }
    var email = $("entrar-email").value.trim();
    if(!emailValido(email)){ mostrarMsg("erro","Digita teu e-mail cadastrado aqui em cima e toca em Esqueci minha senha."); $("entrar-email").focus(); return; }
    var btn=this;
    comBotao(btn,"Enviando…",function(){
      return sb.auth.resetPasswordForEmail(email, {redirectTo: urlDoSite()})
        .then(function(r){
          if(r.error){
            var m = String(r.error.message||"").toLowerCase();
            if(m.indexOf("fetch")>-1 || m.indexOf("network")>-1 || m.indexOf("rate limit")>-1 || m.indexOf("too many")>-1) throw r.error;
          }
          mostrarMsg("ok","Se esse e-mail tiver conta no JAV, o link pra criar uma senha nova chega na caixa de entrada (confere também o spam). O link vale por pouco tempo.");
        });
    });
  });
  $("form-nova-senha").addEventListener("submit", function(ev){
    ev.preventDefault(); limparMsg();
    if(!sb){ mostrarMsg("erro","A ligação com o banco não carregou. Recarrega a página e tenta de novo."); return; }
    var nova = $("nova-senha").value, conf = $("nova-senha-confirma").value;
    if(nova.length<6){ mostrarMsg("erro","A senha nova precisa de pelo menos 6 caracteres."); $("nova-senha").focus(); return; }
    if(nova!==conf){ mostrarMsg("erro","As duas senhas não conferem. Digita a mesma senha nos dois campos."); $("nova-senha-confirma").focus(); return; }
    var btn=$("btn-nova-senha");
    comBotao(btn,"Salvando…",function(){
      return sb.auth.updateUser({password:nova}).then(function(r){
        if(r.error) throw r.error;
        $("nova-senha").value=""; $("nova-senha-confirma").value="";
        window.history.replaceState(null,"",window.location.pathname);
        mostrarTela("tela-carregando");
        return sb.auth.getUser().then(function(u){
          if(u.data && u.data.user) return aposLogin(u.data.user);
          mostrarTela("tela-acesso"); trocarAba("entrar");
        }).then(function(){
          mostrarMsg("ok","Senha nova salva! Da próxima vez, entra com ela na aba Entrar.");
        });
      });
    });
  });
  var cadastroUsuario = null;
  function mostrarEtapaCadastro(etapa){
    $("cadastro-etapa-1").hidden = etapa!==1;
    $("cadastro-etapa-2").hidden = etapa!==2;
    $("cadastro-passos").textContent = etapa===1
      ? "Etapa 1 de 2 — teu acesso"
      : "Etapa 2 de 2 — teus dados e emergência";
  }
  $("btn-cadastro-voltar").addEventListener("click", function(){
    mostrarEtapaCadastro(1);
    if(cadastroUsuario) mostrarMsg("aviso","Tua conta já foi criada e está pendente de aprovação. Volta pra etapa 2 quando quiser concluir — ou fecha e entra depois com e-mail e senha que o site pede pra completar.");
  });
  $("btn-cadastro-continuar").addEventListener("click", function(){
    limparMsg();
    if(!sb){ mostrarMsg("erro","A ligação com o banco não carregou. Recarrega a página e tenta de novo."); return; }
    if(cadastroUsuario){ mostrarEtapaCadastro(2); return; }
    var nome = $("cad-nome").value.trim(), email = $("cad-email").value.trim();
    if(nome.length<2){ mostrarMsg("erro","Digita teu nome completo pra continuar."); $("cad-nome").focus(); return; }
    if(!emailValido(email)){ mostrarMsg("erro","Confere o e-mail: precisa ser tipo nome@email.com."); $("cad-email").focus(); return; }
    if($("cad-senha").value.length<6){ mostrarMsg("erro","A senha precisa de pelo menos 6 caracteres."); $("cad-senha").focus(); return; }
    var btn=$("btn-cadastro-continuar");
    comBotao(btn,"Criando tua conta…",function(){
      return sb.auth.signUp({email:email, password:$("cad-senha").value}).then(function(r){
        if(r.error) throw r.error;
        if(r.data.session && r.data.user){
          cadastroUsuario = r.data.user;
          // Perfil pendente já nasce aqui: fechar na etapa 2 não perde a conta.
          return sb.from("perfis").insert({id:cadastroUsuario.id, nome:nome,
              nivel:$("cad-nivel").value, posicao:$("cad-posicao").value})
            .then(function(r2){
              if(r2.error && String(r2.error.message||"").indexOf("duplicate")<0) throw r2.error;
              ["cad-nome","cad-email","cad-senha","cad-nivel","cad-posicao"].forEach(function(id){ $(id).disabled=true; });
              mostrarEtapaCadastro(2);
              mostrarMsg("ok","Conta criada, "+primeiroNome(nome)+"! Ela já está pendente de aprovação do ADM. Agora completa teus dados pra concluir.");
              $("cad-nascimento").focus();
            });
        }
        $("entrar-email").value = email;
        trocarAba("entrar");
        mostrarMsg("aviso","Conta criada! Falta confirmar o e-mail: abre a caixa de entrada de "+email+", toca no link de confirmação e depois entra pela aba Entrar pra completar teu cadastro.");
      });
    });
  });
  $("form-cadastro").addEventListener("submit", function(ev){
    ev.preventDefault(); limparMsg();
    if(!sb){ mostrarMsg("erro","A ligação com o banco não carregou. Recarrega a página e tenta de novo."); return; }
    if(!cadastroUsuario){ mostrarEtapaCadastro(1); mostrarMsg("aviso","Primeiro cria teu acesso na etapa 1, depois completa os dados."); return; }
    var dados;
    try { dados = lerDados("cad-"); }
    catch(e){
      mostrarMsg("erro", e.message);
      if(e.campoNascimento && $(e.campoNascimento)) $(e.campoNascimento).focus();
      return;
    }
    var btn=$("btn-cadastrar");
    comBotao(btn,"Concluindo…",function(){
      return gravarPerfilEContato(cadastroUsuario, dados).then(function(){
        mostrarTela("tela-carregando");
        return aposLogin(cadastroUsuario).then(function(){
          mostrarMsg("ok","Cadastro concluído, "+primeiroNome(dados.nome)+"! Agora é esperar a aprovação do ADM. Assim que ele liberar, o site abre inteiro pra você.");
        });
      });
    });
  });
  $("form-completar").addEventListener("submit", function(ev){
    ev.preventDefault(); limparMsg();
    var dados;
    try { dados = lerDados("comp-"); }
    catch(e){
      mostrarMsg("erro", e.message);
      if(e.campoNascimento && $(e.campoNascimento)) $(e.campoNascimento).focus();
      return;
    }
    var btn=$("btn-completar");
    comBotao(btn,"Gravando…",function(){
      return gravarPerfilEContato(usuario, dados).then(function(){
        mostrarTela("tela-carregando");
        return aposLogin(usuario).then(function(){
          mostrarMsg("ok","Perfil gravado! Agora é esperar a aprovação do ADM ⚜️");
        });
      });
    });
  });
  $("btn-conferir-aprovacao").addEventListener("click", function(){
    var btn=this; limparMsg();
    comBotao(btn,"Conferindo…",function(){
      return aposLogin(usuario).then(function(){
        if(perfil && perfil.status!=="aprovado") toast("Ainda aguardando o ADM ⚜️ aprovar…");
      });
    });
  });
  var saindoDaConta = false;
  function sair(ev){
    if(saindoDaConta) return;
    var botoes = Array.prototype.slice.call(document.querySelectorAll("[data-sair-conta]"));
    var clicado = ev && ev.currentTarget ? ev.currentTarget : null;
    var textosAntes = botoes.map(function(btn){ return btn.textContent; });
    function restaurarBotoes(){
      botoes.forEach(function(btn, i){
        btn.disabled = false;
        btn.textContent = textosAntes[i];
      });
    }
    function falhar(error){
      saindoDaConta = false;
      restaurarBotoes();
      mostrarMsg(
        "erro",
        "Não consegui sair da conta agora. Confere a internet e toca em Sair da conta de novo — tua sessão continua aberta.",
        error && error.message ? error.message : String(error || "Erro ao encerrar a sessão")
      );
    }
    function fim(){
      saindoDaConta = false;
      usuario = null; perfil = null; presencas = []; pagamentos = []; perfisPorId = {};
      linkGrupo = null; chavePix = null; listaLiberacao = null; listaLiberacaoErro = null;
      timesSorteados = null; notaFeedback = 0; viewAtual = "inicio";
      pedidoNivelPendente = null; nivelPainelEditado = false; enviandoPedidoNivel = false;
      historicoMembro = null; historicoErro = null; carregandoHistorico = false;
      sorteiosSalvos = []; sorteiosErro = null; salvandoSorteio = false; sorteioAtualSalvo = false;
      meuContato = null; meuContatoErro = null; aniversariantesMes = []; aniversariantesErro = null;
      fotoUrls = {}; fotoUrlsExpira = {}; fotoUrlsErro = null; promovidoAvisoFechadoId = null;
      $("painel-adm-row").hidden = true;
      $("entrar-senha").value = "";
      $("cad-senha").value = "";
      restaurarBotoes();
      mostrarTela("tela-acesso"); trocarAba("entrar");
      $("hero-status").textContent = "Entrar ou criar conta";
      mostrarMsg("ok","Você saiu da conta. Até sexta! 🏐");
      window.scrollTo({top:0,behavior:"smooth"});
    }

    saindoDaConta = true;
    botoes.forEach(function(btn){ btn.disabled = true; });
    if(clicado) clicado.textContent = "Saindo da conta…";
    limparMsg();

    if(!sb){
      falhar(new Error("A ligação com o banco do clube não carregou."));
      return;
    }
    sb.auth.signOut().then(function(r){
      if(r && r.error) throw r.error;
      fim();
    }).catch(falhar);
  }
  $("btn-atualizar-historico").addEventListener("click", function(){
    limparMsg();
    Promise.all([buscarHistoricoMembro(), buscarSorteios()]).then(function(){
      if(!historicoErro) toast("Histórico atualizado! 📜");
    });
  });
  document.querySelectorAll("[data-sair-conta]").forEach(function(btn){
    btn.addEventListener("click", sair);
  });

  /* ---------- Início da página ---------- */
  if(!sb){
    mostrarTela("tela-acesso");
    mostrarMsg("erro","A ligação com o banco do clube não carregou. Confere a internet e recarrega a página.");
    $("hero-status").textContent = "Sem ligação";
  } else {
    $("hero-status").textContent = "Entrar ou criar conta";
    // Volta do Google com erro (ex.: pessoa cancelou): explica e limpa a URL.
    var paramsVolta = new URLSearchParams(window.location.search);
    var hashVolta = new URLSearchParams(window.location.hash.replace(/^#/,""));
    var erroVolta = paramsVolta.get("error_description") || hashVolta.get("error_description")
      || paramsVolta.get("error") || hashVolta.get("error");
    var recuperandoSenha = hashVolta.get("type")==="recovery" || paramsVolta.get("type")==="recovery";
    sb.auth.onAuthStateChange(function(evento){
      if(evento==="PASSWORD_RECOVERY"){
        mostrarTela("tela-nova-senha");
        $("hero-status").textContent = "Criar senha nova";
      }
    });
    if(recuperandoSenha){
      mostrarTela("tela-nova-senha");
      $("hero-status").textContent = "Criar senha nova";
      mostrarMsg("aviso","Link de recuperação reconhecido. Cria tua senha nova aqui embaixo.");
    } else if(erroVolta){
      mostrarTela("tela-acesso");
      mostrarMsg("erro","Não consegui entrar com Google. Tenta de novo ou entra com e-mail e senha.", erroVolta);
      window.history.replaceState(null,"",window.location.pathname);
    } else {
      sb.auth.getSession().then(function(r){
        var session = r.data && r.data.session;
        if(session && session.user) return aposLogin(session.user);
        mostrarTela("tela-acesso");
      }).catch(function(){ mostrarTela("tela-acesso"); });
    }
  }
})();
