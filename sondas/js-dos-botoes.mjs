// OS BOTOES — o JavaScript, fora do Python, e sem crases nos comentarios.

export const ABRIR_DIALOGO = `(function(){
  // O dialogo do IMPORTAR PLAYLIST — *o da imagem 2 do operador.*
  var b = document.getElementById('playlist-import-open');
  if (b) { b.click(); return 'cliquei em Importar playlist'; }
  // **E a segunda via: o cabecalho do dialogo.**
  var d = document.getElementById('playlist-import-dialog') || document.getElementById('source-dialog');
  if (d && d.showModal && !d.open) { d.showModal(); return 'abri o dialogo direto'; }
  return '** nao achei o gatilho';
})()`;

export const MEDIR_BOTOES = `(function(){
  function lum(c){
    var m = String(c).match(/[\\d.]+/g);
    if (!m || m.length < 3) return null;
    var f = [+m[0]/255, +m[1]/255, +m[2]/255].map(function(v){
      return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4);
    });
    return 0.2126*f[0] + 0.7152*f[1] + 0.0722*f[2];
  }
  function razao(a, b){
    var la = lum(a), lb = lum(b);
    if (la === null || lb === null) return null;
    return (Math.max(la,lb)+0.05) / (Math.min(la,lb)+0.05);
  }
  // **O fundo REAL** - *sobe ate encontrar um que nao seja transparente.*
  function fundoDe(el){
    var e = el;
    while (e && e !== document.documentElement) {
      var c = getComputedStyle(e).backgroundColor;
      var m = String(c).match(/[\\d.]+/g);
      if (m && (m.length < 4 || parseFloat(m[3]) > 0.85)) return c;
      e = e.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor;
  }

  // **O dialogo aberto** - *e so ele.*
  var d = document.querySelector('dialog[open]');
  if (!d) return JSON.stringify({total: 0, ruins: [], erro: 'sem dialogo aberto'});

  var botoes = d.querySelectorAll('button, .text-button, a.button');
  var ruins = [];
  var total = 0;
  for (var i = 0; i < botoes.length; i++) {
    var b = botoes[i];
    var r = b.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    total++;
    var cs = getComputedStyle(b);
    var fundo = fundoDe(b);
    var razaoReal = razao(cs.color, fundo);
    if (razaoReal === null) continue;
    if (razaoReal < 3) {
      ruins.push({
        texto: (b.textContent || b.getAttribute('aria-label') || '?').trim().slice(0, 32),
        cor: cs.color, fundo: fundo,
        razao: Math.round(razaoReal * 100) / 100
      });
    }
  }
  return JSON.stringify({total: total, ruins: ruins});
})()`;
