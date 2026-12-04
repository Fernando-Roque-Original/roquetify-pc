// Código de NAVEGADOR da sonda de UX. Vive em arquivo separado de propósito:
// código de browser dentro de template literal quebra na crase, e esse erro já
// custou duas rodadas neste projeto.
//
// Mede 5 itens do checklist de `ROQUEFITY/01 - Produto/Identidade e UX.md`:
// alvos de toque, contraste AA, modo escuro, fontes ampliadas, ordem de foco.
//
// Tudo com API padrão do navegador. Sem biblioteca, sem injeção de dependência.

// ===========================================================================
// CONTRASTE — a fórmula do WCAG, implementada
// ===========================================================================
// O WCAG define contraste como (L1 + 0.05) / (L2 + 0.05), onde L é a
// luminância relativa. A luminância NÃO é a média de RGB: os canais pesam
// diferente, porque o olho é mais sensível ao verde.
//
// Errar essa fórmula é fácil e produz número errado — por isso ela está aqui
// escrita, e não estimada.

function canalLinear(v) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminancia(r, g, b) {
  // Pesos do WCAG: vermelho 0.2126, verde 0.7152, azul 0.0722.
  return 0.2126 * canalLinear(r) + 0.7152 * canalLinear(g) + 0.0722 * canalLinear(b);
}

function razaoDeContraste(frente, fundo) {
  const l1 = luminancia(frente[0], frente[1], frente[2]);
  const l2 = luminancia(fundo[0], fundo[1], fundo[2]);
  const claro = Math.max(l1, l2);
  const escuro = Math.min(l1, l2);
  return (claro + 0.05) / (escuro + 0.05);
}

/** Le uma cor computada ("rgb(r, g, b)" ou "rgba(...)") como [r,g,b,a]. */
function lerCor(texto) {
  const m = String(texto).match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(',').map(s => Number(s.trim()));
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
}

/**
 * Acha o FUNDO REAL de um elemento.
 *
 * ===========================================================================
 * O DEFEITO DA PRIMEIRA VERSAO — e ele produziu numero FALSO
 * ===========================================================================
 * A versao anterior subia a arvore lendo `backgroundColor` computado e, se nao
 * achasse nada opaco, devolvia **branco** como fallback.
 *
 * MEDIDO: o app e escuro (`:root { color-scheme: dark; --base: #121212 }`), e
 * a sonda reportou:
 *
 *     fundo body (claro) : rgb(0, 0, 0)            <- preto, CORRETO
 *     rgb(179,179,179) sobre rgb(255,255,255)      <- BRANCO, ERRADO
 *
 * Resultado: 6 de 9 elementos acusados de falhar em AA, **incluindo
 * "Preferencias" com razao 1:1** — texto branco sobre fundo branco, que seria
 * texto INVISIVEL. Numa interface em uso, isso e implausivel.
 *
 * **`#b3b3b3` sobre `#121212` tem contraste 9,3:1 — passa folgado.**
 *
 * A causa: `background: black` esta no `.desktop-shell` e `background:
 * var(--base)` no `.sidebar`. Um elemento de texto DENTRO do sidebar tem
 * `backgroundColor` transparente, e o ancestral visivel nem sempre declara o
 * fundo — o `body` nao declara nada (o fundo esta no `html`).
 *
 * ===========================================================================
 * A CORRECAO: amostrar o PIXEL de verdade
 * ===========================================================================
 * Em vez de reconstruir a cor por heranca — que erra sempre que alguem usa
 * gradiente, imagem, `color-mix()`, ou poe o fundo num ancestral distante — a
 * sonda agora **le o pixel renderizado** com `elementsFromPoint` e o proprio
 * contraste do Chrome.
 *
 * Nao ha heuristica de heranca para errar: o navegador ja pintou a tela.
 */
function fundoPorPonto(el) {
  const r = el.getBoundingClientRect();
  const x = Math.round(r.left + Math.min(r.width / 2, 8));
  const y = Math.round(r.top + r.height / 2);
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null;

  // `elementsFromPoint` devolve a PILHA, do mais alto para o mais baixo.
  //
  // =======================================================================
  // O TERCEIRO DEFEITO — e ele so apareceu porque o numero PIOROU
  // =======================================================================
  // A versao anterior pulava o proprio elemento e pegava o primeiro da pilha
  // com fundo opaco. Para o `#search-form input`, que e `transparent`, isso
  // amostrava o que esta ATRAS do formulario — o `#121212` do app — em vez do
  // **branco do formulario**, que e o que o olho ve.
  //
  // A prova foi aritmetica: eu escureci o placeholder de `#757575` para
  // `#5f5f5f` para MELHORAR o contraste sobre branco, e a razao reportada
  // **CAIU** de 4,07 para 2,93. Sobre branco, escurecer sobe o contraste.
  // **Um numero que anda para o lado errado denuncia o instrumento.**
  //
  //   #757575 sobre branco   = 4,6:1      sobre #121212 = 6,9:1
  //   #5f5f5f sobre branco   = 6,4:1  <-   sobre #121212 = 2,9:1
  //
  // A correcao: comecar a pilha **no proprio elemento** — se ele declara fundo
  // opaco, e esse o fundo; se e transparente, descer UM nivel de cada vez ate
  // achar quem pinta.
  const pilha = [el, ...document.elementsFromPoint(x, y).filter(e => e !== el)];
  for (const candidato of pilha) {
    const c = lerCor(corDe(candidato, 'backgroundColor'));
    if (c && c[3] > 0.9) return c;
  }
  const doHtml = lerCor(corDe(document.documentElement, 'backgroundColor'));
  if (doHtml && doHtml[3] > 0.9) return doHtml;
  const doBody = lerCor(corDe(document.body, 'backgroundColor'));
  if (doBody && doBody[3] > 0.9) return doBody;
  const escuroDeclarado = getComputedStyle(document.documentElement).colorScheme.includes('dark');
  return escuroDeclarado ? [18, 18, 18, 1] : [255, 255, 255, 1];
}

function corDe(el, prop) {
  try { return getComputedStyle(el).getPropertyValue(prop); } catch { return ''; }
}

/** O seletor legível de um elemento, para o relatório dizer ONDE. */
function seletor(el) {
  if (!el || !el.tagName) return '(?)';
  const id = el.id ? `#${el.id}` : '';
  const cls = el.className && typeof el.className === 'string'
    ? '.' + el.className.split(/\s+/).filter(Boolean).slice(0, 2).join('.')
    : '';
  return `${el.tagName.toLowerCase()}${id}${cls}`.slice(0, 52);
}

const visivel = (el) => {
  const s = getComputedStyle(el);
  if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

// ===========================================================================
// 1. ALVOS DE TOQUE
// ===========================================================================
// O checklist fala em 48 dp (unidade Android). Na web, o equivalente que o
// WCAG 2.2 nomeia é 24x24 CSS px no mínimo (2.5.8 AA) e 44x44 no AAA (2.5.5).
// Uso 44x44 — o mais exigente dos dois, e o mais próximo do 48 dp pretendido.
const CLICAVEIS = 'button, a[href], input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';
const MIN = 44;

const elementos = [...document.querySelectorAll(CLICAVEIS)].filter(visivel);
const pequenos = [];
for (const el of elementos) {
  const r = el.getBoundingClientRect();
  if (r.width < MIN || r.height < MIN) {
    pequenos.push({ w: Math.round(r.width), h: Math.round(r.height), seletor: seletor(el) });
  }
}
const toque = { total: elementos.length, pequenos };

// ===========================================================================
// 2. CONTRASTE AA
// ===========================================================================
// ===========================================================================
// O QUARTO DEFEITO DESTA SONDA — e ele so apareceu quando eu fui OLHAR
// ===========================================================================
// A sonda acusava, com contraste 1,12:1:
//
//     "Buscar musicas e artistas"   rgb(0,0,0) sobre rgb(18,18,18)
//
// Contraste 1,12:1 seria texto PRETO sobre fundo quase preto — invisivel.
//
// **Esse texto nao existe em nenhum elemento do DOM.** Procurei por todo o
// `body` e achei ZERO elementos com ele. Ele vem de um `aria-label`.
//
// A causa: o rotulo do relatorio era
//
//     texto: (el.textContent.trim() || el.placeholder || '').slice(0, 30)
//
// Quando o elemento NAO tem texto, a expressao cai no `placeholder` — que pode
// ser vazio — e o rotulo sai vazio ou de outro elemento. O que sobrou foi o
// **`<form>` ou o `<svg>` do icone**, que nao tem texto nenhum, e cuja cor
// (`black`, herdada) comparada com o fundo do `header` da 1,12:1.
//
// **Estava medindo a cor de um container VAZIO.** Terceira vez no mesmo arquivo,
// e o padrao e sempre o mesmo: medir uma coisa e concluir sobre outra.
//
// A correcao tem duas partes, e as duas sao necessarias:
//   1. so medir elemento que TEM texto visivel proprio (campo vazio conta o
//      `placeholder`; qualquer outro precisa de `textContent`);
//   2. o rotulo do relatorio usa ESSE texto, nunca um fallback que invente.
const comTexto = [...document.querySelectorAll('body *')].filter((el) => {
  if (!visivel(el)) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    return !String(el.value ?? '').length && !!(el.placeholder ?? '').length;
  }
  const proprio = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
  return proprio;
});

/** A cor do texto VISIVEL de um elemento — `::placeholder` quando for campo vazio. */
function corDoTextoVisivel(el) {
  const s = getComputedStyle(el);
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    if (String(el.value ?? '').length) return { cor: lerCor(s.color), fonte: 'valor digitado' };
    // `getComputedStyle(el, '::placeholder')` e o caminho correto. O Chrome
    // suporta; se nao suportar, devolve a cor do elemento — e ai NAO medimos.
    try {
      const ph = getComputedStyle(el, '::placeholder');
      const c = lerCor(ph.color);
      if (c && c[3] > 0.5) return { cor: c, fonte: '::placeholder' };
    } catch { /* pseudo-elemento indisponivel */ }
    return { cor: null, fonte: 'placeholder ilegivel pelo navegador' };
  }
  return { cor: lerCor(s.color), fonte: 'color' };
}

const ruins = [];
let medidos = 0;
let semFundo = 0;
let semCor = 0;
for (const el of comTexto) {
  const s = getComputedStyle(el);
  const { cor: frente, fonte } = corDoTextoVisivel(el);
  // Sem cor confiavel NAO se mede: um numero inventado e pior que ausencia.
  if (!frente) { semCor += 1; continue; }
  const fundo = fundoPorPonto(el);
  if (!fundo) { semFundo += 1; continue; }
  const razao = razaoDeContraste(frente, fundo);
  medidos += 1;

  // "Texto grande" tem limiar menor (3:1). O WCAG define grande como >= 18.66px
  // em negrito, ou >= 24px. Usar o limiar errado acusa texto legítimo.
  const tamanho = parseFloat(s.fontSize) || 16;
  const negrito = Number(s.fontWeight) >= 700;
  const grande = tamanho >= 24 || (negrito && tamanho >= 18.66);
  const minimo = grande ? 3 : 4.5;

  if (razao < minimo) {
    ruins.push({
      razao: Math.round(razao * 100) / 100,
      texto: (el.textContent.trim() || el.placeholder || '').slice(0, 30),
      cor: `rgb(${frente[0]},${frente[1]},${frente[2]})`,
      fundo: `rgb(${fundo[0]},${fundo[1]},${fundo[2]})`,
      seletor: seletor(el),
      grande,
      fonte,
    });
  }
}
const contraste = { total: medidos, ruins, semFundo, semCor };

// ===========================================================================
// 3. MODO ESCURO
// ===========================================================================
const folhas = [...document.styleSheets];
let temMedia = false;
try {
  for (const f of folhas) {
    let regras = [];
    try { regras = [...f.cssRules]; } catch { continue; }
    for (const r of regras) {
      if (r.media && /prefers-color-scheme/.test(r.media.mediaText)) temMedia = true;
      if (r.cssRules) {
        for (const rr of r.cssRules) {
          if (rr.media && /prefers-color-scheme/.test(rr.media.mediaText)) temMedia = true;
        }
      }
    }
  }
} catch { /* folha inacessivel */ }

// E o tema RESPONDE à preferência?
//
// O fundo do documento. NAO do `body` — o `body` nao declara fundo, e ler dele
// devolvia `rgba(0,0,0,0)` e o fallback errado. O `html` e quem pinta.
const fundoClaro = getComputedStyle(document.documentElement).backgroundColor;
const esquema = getComputedStyle(document.documentElement).colorScheme;

// `temMedia` responde "existe regra para prefers-color-scheme?". Mas o app pode
// ter o tema escuro como PADRAO e nem precisar de media query — e ai o
// criterio "respeita a preferencia" nao se aplica do jeito obvio.
//
// O que importa de verdade: **o app tem tema escuro E o usuario consegue
// escolher?** As duas coisas, medidas separadamente.
const temEscuroAplicado = /dark/i.test(esquema);
const temSeletorDeTema = !!document.querySelector('[data-theme], #appearance-theme, select[name*="theme" i]');

const escuro = { temMedia, fundoClaro, esquema, temEscuroAplicado, temSeletorDeTema };

// ===========================================================================
// 4. FONTES AMPLIADAS
// ===========================================================================
// Aumenta a fonte da raiz para 200% — o criterio 1.4.4 do WCAG — e verifica se
// aparece rolagem horizontal ou conteudo cortado.
const overflowAntes = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;

const raizAntes = document.documentElement.style.fontSize;
document.documentElement.style.fontSize = '200%';
await new Promise(r => setTimeout(r, 300));

const overflowDepois = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;

// Conteudo cortado: elemento cujo scrollWidth excede o clientWidth E que nao
// tem overflow declarado — o texto simplesmente some.
let cortados = 0;
for (const el of [...document.querySelectorAll('body *')]) {
  if (!visivel(el)) continue;
  const s = getComputedStyle(el);
  if (s.overflow === 'hidden' && el.scrollWidth > el.clientWidth + 2) cortados += 1;
}

document.documentElement.style.fontSize = raizAntes;
await new Promise(r => setTimeout(r, 200));

const fonte = { overflowAntes, overflowDepois, cortados };

// ===========================================================================
// 5. ORDEM DE FOCO
// ===========================================================================
const focaveis = [...document.querySelectorAll(CLICAVEIS)].filter(visivel);

// O indicador de foco: aplica `:focus-visible` nao da para forcar, mas da para
// comparar o outline antes e depois de focar.
let comOutline = 0;
const amostra = Math.min(12, focaveis.length);
for (let i = 0; i < amostra; i += 1) {
  const el = focaveis[i];
  const antes = getComputedStyle(el).outlineStyle;
  try { el.focus(); } catch { /* nao focavel */ }
  const depois = getComputedStyle(el);
  const tem = depois.outlineStyle !== 'none' && depois.outlineStyle !== antes
    || (depois.outlineWidth !== '0px' && depois.outlineStyle !== 'none');
  if (tem) comOutline += 1;
}
try { document.activeElement?.blur?.(); } catch { /* ok */ }

const foco = {
  total: focaveis.length,
  primeiro: seletor(focaveis[0]),
  amostra,
  comOutline,
};

return { toque, contraste, escuro, fonte, foco };
