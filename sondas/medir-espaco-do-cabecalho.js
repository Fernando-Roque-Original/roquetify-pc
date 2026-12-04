// Código de NAVEGADOR: mede o espaço do cabeçalho em TRÊS arranjos.
//
// Arquivo separado de propósito — código de browser dentro de template literal
// quebra na crase, e esse erro já custou duas rodadas neste projeto.
//
// Mede altura do cabeçalho, se o texto corta, e largura da busca em cada
// arranjo. Aplica e DESFAZ cada um, para o próximo medir o estado original.

const status = document.querySelector('#source-status');
const busca = document.querySelector('#search-form');
const cabecalho = document.querySelector('.topbar') ?? status.parentElement.parentElement;

if (!status || !busca || !cabecalho) return { __erro: 'nao achei status/busca/cabecalho' };

/** Uma medida do estado ATUAL, sem alterar nada. */
function medir(rotulo) {
  const rCab = cabecalho.getBoundingClientRect();
  const rSt = status.getBoundingClientRect();
  const rBu = busca.getBoundingClientRect();
  // "cortado" = o texto nao cabe na caixa que o contem.
  const cortado = status.scrollWidth > status.clientWidth + 1
    || status.scrollHeight > status.clientHeight + 1;
  return {
    rotulo,
    alturaCabecalho: Math.round(rCab.height),
    alturaStatus: Math.round(rSt.height),
    larguraStatus: Math.round(rSt.width),
    larguraBusca: Math.round(rBu.width),
    cortado,
  };
}

const guardado = {
  maxWidth: status.style.maxWidth,
  whiteSpace: status.style.whiteSpace,
  overflow: status.style.overflow,
  textOverflow: status.style.textOverflow,
  lineClamp: status.style.webkitLineClamp,
  display: status.style.display,
  boxOrient: status.style.webkitBoxOrient,
};

const restaurar = () => {
  for (const [k, v] of Object.entries(guardado)) status.style[k] = v;
};

await new Promise(r => requestAnimationFrame(r));

// A) como esta hoje
const a = medir('hoje');

// B) quebrando linha, sem limite
status.style.maxWidth = '300px';
status.style.whiteSpace = 'normal';
status.style.overflow = 'visible';
status.style.textOverflow = 'clip';
await new Promise(r => requestAnimationFrame(r));
const b = medir('quebra');

// C) quebra com no maximo 2 linhas (o meio-termo)
status.style.overflow = 'hidden';
status.style.display = '-webkit-box';
status.style.webkitBoxOrient = 'vertical';
status.style.webkitLineClamp = '2';
await new Promise(r => requestAnimationFrame(r));
const c = medir('2 linhas');

// D) sem max-width nenhum, para saber quanto o texto quer de verdade
status.style.webkitLineClamp = '';
status.style.display = '';
status.style.overflow = 'visible';
status.style.maxWidth = 'none';
await new Promise(r => requestAnimationFrame(r));
const rD = status.getBoundingClientRect();
const d = {
  larguraNatural: Math.round(rD.width),
  alturaNatural: Math.round(rD.height),
};

restaurar();
await new Promise(r => requestAnimationFrame(r));

return {
  texto: status.textContent.trim(),
  caracteres: status.textContent.trim().length,
  a, b, c, d,
  cabecalhoTemIrmaos: !!cabecalho,
};
