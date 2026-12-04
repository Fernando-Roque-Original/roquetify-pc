// O DOCK, O `+` DA CAPA, E A FILA — o JavaScript, fora do Python.
//
// ===========================================================================
// ***A REGRA DESTE FICHEIRO, e ela tem de vir ANTES de qualquer codigo:***
// ===========================================================================
// DENTRO DOS TEMPLATE LITERALS NAO SE ESCREVE UMA CRASE. Nem em texto, nem em
// comentario. Use-se aspas simples ou duplas.
//
// ***MEDIDO em 22/10/2026, e ja aconteceu QUATRO vezes:***
//
//     out.push('  --- O BLOCO DA CAPA (o `now-playing`) ---');
//                                         ^^^  SyntaxError: Unexpected identifier
//
// > ***"A regra estava escrita no comentario do topo — e eu quebrei-a na linha
// > seguinte a escreve-la. *Por isso agora ela vem primeiro."***
// ===========================================================================

export const O_DOCK_INTEIRO = `(function(){
  var out = [];
  var barra = document.querySelector('.player-dock');
  if (!barra) return '    ** sem .player-dock';

  // =====================================================================
  // (1) O `+` DA CAPA — e o que o Spotify poe ao lado dela
  // =====================================================================
  out.push('  --- O BLOCO DA CAPA (o now-playing) ---');
  var bloco = barra.querySelector('.now-playing');
  if (bloco) {
    var filhos = bloco.children;
    for (var i = 0; i < filhos.length; i++) {
      var f = filhos[i], r = f.getBoundingClientRect();
      out.push('    ' + (f.id || f.tagName.toLowerCase()).padEnd(20) +
               String(Math.round(r.x)).padStart(5) + ' ' +
               Math.round(r.width) + 'x' + Math.round(r.height) +
               '  svg=' + (f.querySelector('svg') ? 'sim' : 'nao') +
               '  title=' + (f.getAttribute && f.getAttribute('title') ? '"' + String(f.getAttribute('title')).slice(0, 22) + '"' : '** SEM') +
               '  aria=' + (f.getAttribute && f.getAttribute('aria-label') ? '"' + String(f.getAttribute('aria-label')).slice(0, 22) + '"' : '** SEM'));
    }
  }

  out.push('');
  out.push('  --- E TODOS OS BOTOES DENTRO DO DOCK ---');
  var botoes = barra.querySelectorAll('button');
  for (var j = 0; j < botoes.length; j++) {
    var b = botoes[j], rb = b.getBoundingClientRect();
    out.push('    ' + (b.id || '(sem id)').padEnd(22) +
             String(Math.round(rb.x)).padStart(5) + ' ' +
             Math.round(rb.width) + 'x' + Math.round(rb.height) +
             '  ' + (b.title ? 'title="' + b.title.slice(0, 26) + '"' : '** SEM TITLE'));
  }

  // =====================================================================
  // (2) A BARRA DE DURAÇAO
  // =====================================================================
  out.push('');
  out.push('  --- (2) A BARRA DE DURAÇAO ---');
  var t = document.querySelector('.transport > .timeline');
  if (t) {
    var rt = t.getBoundingClientRect();
    out.push('    .timeline ......... ' + Math.round(rt.width) + 'x' + Math.round(rt.height) +
             '  x=' + Math.round(rt.x) + ' y=' + Math.round(rt.y));
    var trilho = document.getElementById('player-progress');
    if (trilho) {
      var r3 = trilho.getBoundingClientRect();
      var c3 = getComputedStyle(trilho);
      out.push('    #player-progress .. ' + Math.round(r3.width) + 'x' + Math.round(r3.height) +
               '  height no CSS=' + c3.height + '  accent=' + c3.accentColor);
    }
  }
  return out.join(String.fromCharCode(10));
})()`;

export const A_FILA = `(function(){
  var out = [];
  var painel = document.getElementById('queue-panel');
  if (!painel) {
    var todos = document.querySelectorAll('aside, section, div');
    for (var k = 0; k < todos.length; k++) {
      var a = todos[k].getAttribute && todos[k].getAttribute('aria-label');
      if (a && a.toLowerCase().indexOf('fila') >= 0) { painel = todos[k]; break; }
    }
  }
  if (!painel) return '    ** nao achei o painel da Fila';
  var rp = painel.getBoundingClientRect();
  out.push('    o painel da Fila: ' + Math.round(rp.width) + 'x' + Math.round(rp.height) +
           '  id=' + (painel.id || '(sem)'));

  // **Os controlos das DUAS PRIMEIRAS linhas do painel** - *e o print circula tres.*
  out.push('    --- os controlos, por ordem no DOM ---');
  var els = painel.querySelectorAll('button, select, input, a[href]');
  for (var i = 0; i < Math.min(10, els.length); i++) {
    var e = els[i], r = e.getBoundingClientRect();
    out.push('      ' + (e.id || e.tagName.toLowerCase()).padEnd(24) +
             String(Math.round(r.x)).padStart(5) + ' ' + Math.round(r.y) + ' ' +
             Math.round(r.width) + 'x' + Math.round(r.height) +
             '  texto="' + (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 16) + '"' +
             '  title=' + (e.title ? '"' + e.title.slice(0, 20) + '"' : '** SEM') +
             '  aria=' + (e.getAttribute('aria-label') ? '"' + String(e.getAttribute('aria-label')).slice(0, 20) + '"' : '** SEM'));
  }
  return out.join(String.fromCharCode(10));
})()`;

export const A_VITRINE_REPETIR = `(function(){
  var out = [];
  function estado(id, nome) {
    var b = document.getElementById(id);
    if (!b) return '    ** nao ha ' + nome;
    var r = b.getBoundingClientRect();
    return '    ' + nome.padEnd(16) + Math.round(r.width) + 'x' + Math.round(r.height) +
           '  aria-pressed=' + (b.getAttribute('aria-pressed') || '(sem)') +
           '  title=' + (b.title ? '"' + b.title.slice(0, 34) + '"' : '** SEM') +
           '  svgs=' + b.querySelectorAll('svg').length;
  }
  out.push(estado('player-repeat', '#player-repeat'));
  out.push(estado('vtr-repeat', '#vtr-repeat'));
  return out.join(String.fromCharCode(10));
})()`;
