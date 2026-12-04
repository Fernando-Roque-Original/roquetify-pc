// O (4) — O ALINHAMENTO. O JavaScript, fora do Python.
//
// ***E as crases saem dos comentarios:*** *elas vivem DENTRO de um template
// literal, e foi o que me apanhou tres vezes.*

export const NA_INICIO = `(function(){
  var out = [];
  function px(v){ return Math.round(v * 10) / 10; }

  // =====================================================================
  // A SIDEBAR — o retangulo VAZIO que o operador viu no print
  // =====================================================================
  // O print dele mostra um retangulo BRANCO no lugar do primeiro item da
  // navegacao. E no tema claro, o item ACTIVO tem fundo claro e texto claro.
  // =====================================================================
  var nav = document.querySelectorAll('.primary-nav a, .primary-nav button, nav a, nav button');
  out.push('    os itens da navegacao: ' + nav.length);
  if (nav.length) {
    out.push('    ' + 'item'.padEnd(18) + 'x      y      larg   alt    cor do texto        fundo');
    out.push('    ' + '-'.repeat(88));
    for (var i = 0; i < Math.min(8, nav.length); i++) {
      var a = nav[i];
      var r = a.getBoundingClientRect();
      var cs = getComputedStyle(a);
      var svg = a.querySelector('svg');
      var cor = svg ? getComputedStyle(svg).fill : cs.color;
      var ativo = a.getAttribute('aria-current') === 'page' || a.getAttribute('aria-pressed') === 'true';
      out.push('    ' + (a.textContent.trim().slice(0, 16) || '(vazio)').padEnd(18) +
               String(Math.round(r.x)).padStart(5) +
               String(Math.round(r.y)).padStart(7) +
               String(Math.round(r.width)).padStart(7) +
               String(Math.round(r.height)).padStart(6) +
               '   ' + String(cor).slice(0, 18).padEnd(20) +
               String(cs.backgroundColor).slice(0, 20) +
               (ativo ? '   <<< ACTIVO' : ''));
    }
  }
  out.push('');

  // =====================================================================
  // E o RODAPE da sidebar — onde a versao do app vive
  // =====================================================================
  var versao = document.querySelector('.desktop-version');
  if (versao) {
    var rv = versao.getBoundingClientRect();
    out.push('    a versao do app: ' + px(rv.width) + 'x' + px(rv.height) +
             '  em x=' + Math.round(rv.x) + ' y=' + Math.round(rv.y));
  }
  return out.join(String.fromCharCode(10));
})()`;

export const NA_BIBLIOTECA = `(function(){
  var out = [];
  function px(v){ return Math.round(v * 10) / 10; }

  // =====================================================================
  // A BIBLIOTECA — e o "Ordenar" que parece fora da linha
  // =====================================================================
  // O operador: "o 'Ordenar' e o seletor de vista parecem desalinhados com o
  // 'Importar playlist'/'Nova playlist'".
  //
  // A pergunta e a unica que decide: os quatro estao no MESMO y?
  // =====================================================================
  var alvos = [];
  function procura(seletor, rotulo) {
    var e = document.querySelector(seletor);
    if (e) alvos.push({ rotulo: rotulo, el: e });
  }
  procura('#playlist-import', 'Importar playlist');
  procura('#playlist-create', 'Nova playlist');
  procura('.library-sort-label', 'Ordenar (label)');
  procura('.library-sort-label select', 'Ordenar (select)');
  procura('.library-view-switch', 'Seletor de vista');
  procura('.library-filter', 'Filtro');
  procura('.library-heading', 'Cabecalho');

  out.push('    ' + 'o controlo'.padEnd(22) + 'x      y      larg   alt    centro(y)');
  out.push('    ' + '-'.repeat(74));
  var ys = [];
  for (var i = 0; i < alvos.length; i++) {
    var a = alvos[i];
    var r = a.el.getBoundingClientRect();
    var centro = r.y + r.height / 2;
    out.push('    ' + a.rotulo.padEnd(22) +
             String(Math.round(r.x)).padStart(5) +
             String(Math.round(r.y)).padStart(7) +
             String(Math.round(r.width)).padStart(7) +
             String(Math.round(r.height)).padStart(6) +
             '   ' + px(centro).toString().padStart(7));
    ys.push({ rotulo: a.rotulo, centro: centro, altura: r.height, y: r.y });
  }

  // =====================================================================
  // E OS DESALINHAMENTOS, em numero
  // =====================================================================
  if (ys.length > 1) {
    out.push('');
    var base = ys[0];
    out.push('    e a diferenca de CENTRO contra "' + base.rotulo + '":');
    for (var k = 1; k < ys.length; k++) {
      var d = ys[k].centro - base.centro;
      var marca = Math.abs(d) < 2 ? '  ALINHADO' : '  ** FORA DA LINHA';
      out.push('      ' + ys[k].rotulo.padEnd(22) + px(d).toString().padStart(7) + 'px' + marca);
    }
  }
  return out.join(String.fromCharCode(10));
})()`;
