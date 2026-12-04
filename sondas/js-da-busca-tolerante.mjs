// A BUSCA TOLERANTE NA TELA — o JavaScript, num ficheiro proprio.
//
// ***Por que isto e um ficheiro e nao uma string dentro do Python:***
// *eu quebrei o "tres-aspas" aninhado QUATRO vezes hoje.*
//
//   > ***"O instrumento que eu estrago a escrever nao mede nada."***
//
// ***E as crases saem TODAS dos comentarios:*** *elas vivem DENTRO de um
// template literal, e uma crase aqui fecha-o. **Foi o que me apanhou tres vezes.**
//
// ***Regra desta sonda:*** *dentro dos template literals, so aspas.*

export const BUSCAR = (consulta) => `(function(){
  // =====================================================================
  // E EU TENHO DE BUSCAR COMO O UTILIZADOR BUSCA
  // =====================================================================
  // MEDIDO em 22/10/2026, e foram TRES tentativas ate eu ver a causa:
  //
  //     1. location.hash = "#/search?q=..."   -> a app ficou na INICIO
  //     2. form.requestSubmit()               -> idem
  //     3. e o hash NAO mudava:
  //
  //          o hash ANTES:  #/search?q=crazy%20diamond%20pink%20floyd
  //          o hash DEPOIS: #/search?q=crazy%20diamond%20pink%20floyd
  //
  // > O "navigateSearch" escreve "#/search/<query>" — e eu tinha deixado o
  // > hash em "#/search?q=<query>", que e OUTRA forma.
  // >
  // > ### "O hash ja era o mesmo, entao o navigateSearch fez runRoute() — e o
  // > ### parseRoute leu o que eu tinha escrito, e nao a consulta."
  //
  // ### "Eu deixei o hash num estado que o app nao sabe ler — e depois medi
  // ### o app a falhar por causa disso."
  //
  // E a licao da ronda inteira, na forma mais pura: o instrumento avariou o
  // alvo, e depois acusou-o.
  //
  // A CORRECCAO: limpar o hash ANTES, para partir do estado que o app escreve.
  // =====================================================================
  if (location.hash && location.hash.indexOf('#/search') === 0) {
    location.hash = '#/home';
  }
  var campo = document.getElementById('search-input') || document.querySelector('#search-form input');
  var form = document.getElementById('search-form');
  if (campo && form) {
    campo.value = ${JSON.stringify(consulta)};
    if (typeof form.requestSubmit === 'function') form.requestSubmit();
    else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return 'busquei pelo formulario: ' + campo.value + '   (hash: ' + location.hash + ')';
  }
  location.hash = '#/search/' + encodeURIComponent(${JSON.stringify(consulta)});
  return 'sem formulario: usei o hash na forma do app';
})()`;

export const MEDIR = `(function(){
  var out = [];
  var caixa = document.querySelector('.sugestao-de-grafia');
  out.push('    a caixa da sugestao: ' + (caixa ? 'APARECEU' : 'NAO APARECEU'));
  if (caixa) {
    var r = caixa.getBoundingClientRect();
    var cs = getComputedStyle(caixa);
    out.push('      texto: "' + caixa.textContent.trim().slice(0, 80) + '"');
    out.push('      tamanho: ' + Math.round(r.width) + 'x' + Math.round(r.height) +
             '  em y=' + Math.round(r.y));
    out.push('      cor=' + cs.color + '  borda-esquerda=' + cs.borderLeftColor);
    var b = caixa.querySelector('button');
    if (b) out.push('      e o botao diz: "' + b.textContent + '"');
  }
  out.push('');
  var itens = document.querySelectorAll('#results-content li, #results-content .track, #results-content article');
  out.push('    e a lista tem ' + itens.length + ' item(ns)');
  var titulos = [];
  document.querySelectorAll('#results-content h3, #results-content strong').forEach(function(t){
    var x = t.textContent.trim().slice(0, 34);
    if (x) titulos.push(x);
  });
  out.push('      os primeiros: ' + titulos.slice(0, 4).join(' | '));
  out.push('    e o sourceStatus diz: "' + (document.getElementById('source-status') || {}).textContent + '"');
  out.push('    e o hash: ' + location.hash);
  return out.join(String.fromCharCode(10));
})()`;

export const TEM_SUGESTAO = `(function(){
  var caixa = document.querySelector('.sugestao-de-grafia');
  return caixa ? 'APARECEU (e NAO devia!)' : 'NAO apareceu  OK';
})()`;
