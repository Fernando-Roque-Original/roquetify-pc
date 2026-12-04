// O DOCK e a CAPA — o JavaScript, fora do Python.
//
// ***E as crases saem dos comentarios:*** *elas vivem DENTRO de um template
// literal, e foi o que me apanhou tres vezes.*

export const O_DOCK = `(function(){
  var out = [];
  var barra = document.querySelector('.player-dock');
  if (!barra) return '    ** sem .player-dock';

  out.push('    ' + 'botao'.padEnd(30) + 'x      larg   alt    icone  title');
  out.push('    ' + '-'.repeat(96));

  var botoes = barra.querySelectorAll('button');
  for (var i = 0; i < botoes.length; i++) {
    var b = botoes[i];
    var r = b.getBoundingClientRect();
    var title = b.getAttribute('title') || '';
    var label = b.getAttribute('aria-label') || '';
    var temSvg = !!b.querySelector('svg');
    var id = b.id || '(sem id)';
    out.push('    ' + id.padEnd(30) +
             String(Math.round(r.x)).padStart(5) +
             String(Math.round(r.width)).padStart(7) +
             String(Math.round(r.height)).padStart(6) +
             '   ' + (temSvg ? 'sim' : '** NAO').padEnd(7) +
             (title ? '"' + title.slice(0, 26) + '"' : '** SEM TITLE') +
             (label && !title ? '   aria="' + label.slice(0, 24) + '"' : ''));
  }

  // =====================================================================
  // E o botao do DISCO — o que o operador circulou
  // =====================================================================
  out.push('');
  var disco = document.getElementById('disco-toggle');
  if (disco) {
    var rd = disco.getBoundingClientRect();
    out.push('    O BOTAO DO DISCO (#disco-toggle):');
    out.push('      rect: ' + Math.round(rd.width) + 'x' + Math.round(rd.height) +
             '  em x=' + Math.round(rd.x) + ' y=' + Math.round(rd.y));
    out.push('      title: ' + (disco.getAttribute('title') || '** SEM'));
    out.push('      visivel agora? ' + (rd.width > 0 ? 'SIM' : '** NAO'));
  } else {
    out.push('    ** nao ha #disco-toggle');
  }

  // **E a vitrine esta aberta?** - *e e isso que decide se o disco se ve.*
  var vitrine = document.getElementById('vitrine');
  out.push('      e a vitrine esta aberta? ' +
           (vitrine && !vitrine.hidden ? 'SIM' : '** NAO'));
  return out.join(String.fromCharCode(10));
})()`;

export const A_CAPA = `(function(){
  var out = [];
  // As capas de musica: o cartao, e o botao dos tres pontos.
  var capas = document.querySelectorAll('.track-more, [aria-label*="mais" i], [aria-label*="opções" i]');
  out.push('    os botoes "mais" encontrados: ' + capas.length);
  if (capas.length) {
    for (var i = 0; i < Math.min(3, capas.length); i++) {
      var b = capas[i];
      var r = b.getBoundingClientRect();
      out.push('      <' + b.tagName.toLowerCase() + (b.id ? '#' + b.id : '') +
               ' class="' + (b.className || '').toString().slice(0, 30) + '">');
      out.push('        title ....... ' + (b.getAttribute('title') || '** SEM TITLE'));
      out.push('        aria-label .. ' + (b.getAttribute('aria-label') || '** SEM'));
      out.push('        tem svg? .... ' + (b.querySelector('svg') ? 'sim' : '** NAO'));
      out.push('        rect ........ ' + Math.round(r.width) + 'x' + Math.round(r.height));
    }
  }
  return out.join(String.fromCharCode(10));
})()`;
