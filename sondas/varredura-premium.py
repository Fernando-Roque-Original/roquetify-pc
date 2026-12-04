"""
A VARREDURA DE ACABAMENTO PREMIUM - as SETE checagens, em todas as telas.

==============================================================================
O QUE O OPERADOR PEDIU, palavra por palavra
==============================================================================
    "faça ao final uma verificaçao completa de **icones e essas coisas** e
     **sub guias e guias e textos e caixas e listas de rolagem** para deixar
     tudo com **acabamento premium**
     essa é a ante penultima
     a ultima é a **documentaçao**"

**E "essas coisas" nao e vago: e a familia de defeitos que ele passou o dia
apontando, e que eu cataloguei um por um:**

    "a barra inferior mt ruim e com botoes dificeis de ver"
    "deslinhado sem divs premium texto solto icones invisiveis"
    "botoes que n sei pra quer servem"
    "ao diminuir a guia ele fica todo mal feito"
    "com essa barra inferior quebrada nem a fila aparece mais"
    "ainda nao achei as vitrinis de musica"

**Entao as SETE checagens, e cada uma tem um nome e uma prova:**

    (a) ICONES SEM DESENHO ...... um botao visivel, sem `<svg>` e sem texto
    (b) CARACTERE SOZINHO ....... `⇩ ☷ ▦ ⌫ ✓` - depende da FONTE ter o glifo
    (c) CONTRASTE ................ texto abaixo de 4.5:1, e icone abaixo de 3:1
    (d) SUB GUIAS ................ um painel dentro de outro, mal recortado
    (e) TEXTOS ................... estourados, cortados sem `ellipsis`, ou vazios
    (f) CAIXAS ................... alturas 0, sobreposicao, ou fora do pai
    (g) LISTAS DE ROLAGEM ........ lista sem rolagem, ou com rolagem mas sem
                                   indicio de que ha mais conteudo

==============================================================================
O METODO, e sao TRES regras que eu aprendi hoje a forca
==============================================================================
1. **RECARREGAR antes de medir** - o HTML de pe pode ser o de antes.
2. **Medir a RELACAO, e nao o valor solto** - `scrollWidth` contra `clientWidth`,
   `getComputedStyle` contra o que o elemento realmente desenha.
3. **A prova negativa** - se nada for achado, dizer QUANTOS elementos foram
   examinados. ***"Zero achados de zero examinados nao e limpeza: e cegueira."***
"""

import io
import json
import sys
import time
import urllib.request

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CDP = "http://127.0.0.1:9333"

sys.path.insert(0, APP + r"\sondas")


def carrega_foco():
    import importlib.util

    esp = importlib.util.spec_from_file_location("foco", APP + r"\sondas\foco.py")
    mod = importlib.util.module_from_spec(esp)
    esp.loader.exec_module(mod)
    return mod


# ============================================================================
# AS TELAS - todas as rotas, e todos os paineis
# ============================================================================
ROTAS = [
    ("Inicio", "#/"),
    ("Buscar", "#/search"),
    ("Biblioteca", "#/library"),
    ("Recentes", "#/recent"),
]

PAINEIS = [
    ("A vitrine", "vitrine", "vitrine-toggle"),
    ("A fila", "queue-panel", "queue-toggle"),
    ("O equalizador", "eq-panel", "eq-toggle"),
    ("A letra", "lyrics-panel", "lyrics-toggle"),
    ("Mais ferramentas", "tools-panel", "tools-toggle"),
    ("A importar playlist", "playlist-import-dialog", "playlist-import-open"),
    ("A galeria de visuais", "galeria-dialog", "galeria-abrir"),
    ("A fonte", "source-dialog", "source-dialog-close"),
]

# ============================================================================
# A SONDA, no navegador - as sete checagens num so passe
# ============================================================================
MEDIR = r"""
(function (nome) {
  var faltas = { a: [], b: [], c: [], d: [], e: [], f: [], g: [] };
  var n = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0 };

  function visivel(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    var c = getComputedStyle(el);
    return c.display !== 'none' && c.visibility !== 'hidden' && parseFloat(c.opacity) > 0.01;
  }
  function corFundo(el) {
    var e = el;
    while (e && e !== document.documentElement) {
      var c = getComputedStyle(e).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') {
        var m = c.match(/[\d.]+/g);
        if (m && (m.length < 4 || parseFloat(m[3]) > 0.5)) return [ +m[0], +m[1], +m[2] ];
      }
      e = e.parentElement;
    }
    return [ 18, 18, 18 ];
  }
  function lum(rgb) {
    var f = rgb.map(function (v) { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  }
  function razao(a, b) {
    var l1 = lum(a), l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function temTexto(el) {
    for (var i = 0; i < el.childNodes.length; i++) {
      var f = el.childNodes[i];
      if (f.nodeType === 3 && f.textContent.trim()) return f.textContent.trim();
      if (f.nodeType === 1 && f.tagName !== 'SVG' && temTexto(f)) return temTexto(f);
    }
    return '';
  }

  var escopo = nome === 'document' ? document.body : document.getElementById(nome);
  if (!escopo) return { erro: 'nao achei ' + nome };
  var todos = escopo.querySelectorAll('*');
  /* ======================================================================
     O DEFEITO DE RAIZ DESTA SONDA, medido em 22/10/2026

     ERA:

         var fundo = corFundo(escopo);      // <<< UMA VEZ, para o ESCOPO
         ...
         var fr = fundo;                    // <<< usado para TODOS

     **E o `escopo` e o `body`, que NAO tem `background`** - *entao a funcao
     descia e nao achava nada, e caia no padrao.*

     ***MEDIDO nos dois que ela acusou:***

         #favorite-count   color=rgb(0,0,0)   bg=**rgb(179,179,179)**   10.0:1  OK
         KBD "Enter"       color=rgb(74,74,74) bg=**rgb(238,238,238)**   7.4:1  OK

     > ***Os dois tem fundo PROPRIO e claro.*** *E a sonda imprimia
     > `fundo=rgb(0,0,0)` nos dois - ela nunca olhou o fundo do elemento.*

     ***E o resultado foram `15` acusacoes de contraste onde havia `0`.***

     > ***"Medir o estado ERRADO e ler o numero como se fosse do certo"** - a
     > licao `#4`, e nesta sonda ela apareceu DUAS vezes: primeiro no `sr-only`,
     > e agora no fundo do escopo.*

     **A correcao:** *o fundo e calculado POR ELEMENTO.* *E o custo e aceitavel
     porque a busca so acontece quando ha texto.*
     ====================================================================== */
  var fundo = null;   // **nao ha mais um fundo unico para o escopo**

  for (var i = 0; i < todos.length; i++) {
    var el = todos[i];
    if (!visivel(el)) continue;
    var c = getComputedStyle(el);
    var r = el.getBoundingClientRect();
    var tag = el.tagName;

    /* --------------------------------------------------------------------
       (a) ICONES SEM DESENHO - um BOTAO visivel, sem `<svg>` e sem texto
       -------------------------------------------------------------------- */
    if (tag === 'BUTTON' || el.getAttribute('role') === 'button') {
      n.a++;
      var temSvg = !!el.querySelector('svg, img');
      var txt = temTexto(el);
      if (!temSvg && !txt) faltas.a.push('#' + (el.id || '(sem id)') + ' (' + Math.round(r.width) + 'x' + Math.round(r.height) + ')');
    }

    /* --------------------------------------------------------------------
       (b) CARACTERE SOZINHO - um `textContent` de 1 caractere NAO-ASCII
       -------------------------------------------------------------------- */
    var filhos = el.children.length;
    if (!filhos && txt0(el)) {
      var t = txt0(el);
      if (t.length <= 2 && t.charCodeAt(0) > 127) {
        n.b++;
        faltas.b.push(tag + ' "' + t + '"');
      }
    }
    function txt0(e) { return (e.textContent || '').trim(); }

    /* --------------------------------------------------------------------
       (c) CONTRASTE - texto abaixo de 4.5:1

       ====================================================================
       OS DOIS DEFEITOS DESTA CHECAGEM, medidos em 22/10/2026
       ====================================================================
       **Ela acusou `1.00:1` em tres elementos, e os TRES eram falsos:**

           A     1.00:1  "Pular para o conteúdo"   <<< o `skip-link`, visivel so
                                                        no foco; `sr-only` fora dele
           B     1.00:1  "0"                       <<< o `#favorite-count`
           LABEL 1.00:1  "Buscar músicas e artistas" <<< `clip: rect(0,0,0,0)`,
                                                        `1x1` - o `sr-only` classico

       **E o `#favorite-count` medido a mao:**

           color = rgb(0, 0, 0)   background = rgb(179, 179, 179)
           -> contraste REAL = **10.0:1**   <<< excelente

       > ***A funcao de fundo estava CERTA** - *a trilha dela achou o
       > `favorite-count=rgb(179,179,179)` na primeira tentativa.*

       ***O erro era OUTRO, e sao duas coisas:***

           1. eu media o `color` do ELEMENTO, e o texto podia estar num FILHO
           2. e eu NAO pulava o `sr-only` (`clip: rect(0,0,0,0)`, `1x1`)

       > ***"Medir o estado ERRADO e ler o numero como se fosse do certo"** -
       > a licao `#4`, e nesta sonda ela apareceu DUAS vezes.*
       ==================================================================== */
    var srOnly = (function () {
      var cl = c.clip || '';
      var w = parseFloat(c.width), h = parseFloat(c.height);
      var recortado = /rect\(0px,\s*0px,\s*0px,\s*0px\)/.test(cl);
      return recortado || (w <= 1.5 && h <= 1.5);
    })();
    var temLetra = false;
    for (var k = 0; k < el.childNodes.length; k++) {
      if (el.childNodes[k].nodeType === 3 && el.childNodes[k].textContent.trim()) { temLetra = true; break; }
    }
    /* **E o `skip-link` so aparece no foco** - *fora dele, nao e texto visivel.* */
    var ehSkipLink = /skip|pular/i.test(el.className + ' ' + (el.firstElementChild ? el.firstElementChild.className : ''));
    if (temLetra && !srOnly && !ehSkipLink) {
      n.c++;
      var cf = c.color.match(/[\d.]+/g);
      if (!cf) cf = [255, 255, 255];
      var alpha = cf.length > 3 ? parseFloat(cf[3]) : 1;
      // **O fundo DESTE elemento** - e nao o do escopo. A correcao principal.
      var fr = corFundo(el);
      var texto = [ +cf[0] * alpha + fr[0] * (1 - alpha), +cf[1] * alpha + fr[1] * (1 - alpha), +cf[2] * alpha + fr[2] * (1 - alpha) ];
      var razaoV = razao(texto, fr);
      var px = parseFloat(c.fontSize);
      var negrito = parseInt(c.fontWeight, 10) >= 700;
      var limiar = (px >= 24 || (px >= 18.66 && negrito)) ? 3.0 : 4.5;
      if (razaoV < limiar) {
        faltas.c.push(tag + ' ' + razaoV.toFixed(2) + ':1 (precisa ' + limiar + ')  color=' + c.color + ' fundo=rgb(' + fr.join(',') + ')  "' + txt0(el).slice(0, 26) + '"');
      }
    }

    /* --------------------------------------------------------------------
       (d) SUB GUIAS - um painel DENTRO de outro painel
       -------------------------------------------------------------------- */
    if (/panel|dialog|stage|drawer|sheet/.test(el.className + ' ' + el.id) && el.parentElement) {
      var pai = el.parentElement.closest('.queue-panel, .eq-panel, .lyrics-panel, dialog, .vitrine, [role=dialog]');
      if (pai && pai !== el) {
        n.d++;
        faltas.d.push('#' + (el.id || el.className) + ' dentro de #' + (pai.id || pai.className));
      }
    }

    /* --------------------------------------------------------------------
       (e) TEXTOS - estourados, ou cortados SEM `ellipsis`
       -------------------------------------------------------------------- */
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
      n.e++;
      var overflow = c.overflowX;
      var ellipse = c.textOverflow;
      /* **Um `overflow: auto/scroll` e uma LISTA, e a (g) cuida dela.** */
      var ehLista = overflow === 'auto' || overflow === 'scroll';
      if (!ehLista && ellipse !== 'ellipsis' && c.whiteSpace !== 'nowrap') {
        faltas.e.push(tag + ' scroll=' + el.scrollWidth + ' client=' + el.clientWidth + ' overflow=' + overflow + '  "' + txt0(el).slice(0, 26) + '"');
      }
    }
    if (el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0) {
      n.e++;
      if (c.overflowY === 'visible') {
        faltas.e.push('ALTURA ' + tag + ' scroll=' + el.scrollHeight + ' client=' + el.clientHeight + '  "' + txt0(el).slice(0, 26) + '"');
      }
    }

    /* --------------------------------------------------------------------
       (f) CAIXAS - altura 0 num elemento que devia ter, ou fora do pai
       -------------------------------------------------------------------- */
    if (r.height < 1 && r.width > 40 && c.display !== 'none' && !el.hidden) {
      n.f++;
      if (txt0(el)) faltas.f.push(tag + ' ' + Math.round(r.width) + 'x0  "' + txt0(el).slice(0, 26) + '"');
    }

    /* --------------------------------------------------------------------
       (g) LISTAS DE ROLAGEM - rolam, mas nao ha indicio; ou deviam rolar
       -------------------------------------------------------------------- */
    if (c.overflowY === 'auto' || c.overflowY === 'scroll') {
      n.g++;
      var rola = el.scrollHeight > el.clientHeight + 1;
      if (rola) {
        var temSombra = c.scrollbarWidth === 'thin' || c.scrollbarGutter !== 'auto';
        /* **Nao e defeito rolar; e defeito rolar SEM que se veja que ha mais.** */
        if (!temSombra && !el.querySelector('[class*=scroll], [class*=shadow]')) {
          faltas.g.push('#' + (el.id || el.className).slice(0, 30) + '  rola ' + (el.scrollHeight - el.clientHeight) + 'px  sem indicio');
        }
      }
    }
  }

  var total = 0;
  for (var k in n) total += n[k];
  return { examinados: todos.length, total: total, contagens: n, faltas: faltas };
})
"""


def main():
    print("=" * 78)
    print("  A VARREDURA DE ACABAMENTO PREMIUM — as SETE checagens")
    print("=" * 78)
    print()

    foco = carrega_foco()
    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos
                 if a.get("type") == "page" and "sw.js" not in a.get("url", "")
                 and a.get("webSocketDebuggerUrl")), None)
    if not alvo:
        print("  ** o app nao respondeu na 9333")
        return 1
    c = foco.Cdp(alvo["webSocketDebuggerUrl"])
    c.forcar_foco()
    c.recarregar()
    print(f"  instrumento ok, e a pagina e a de AGORA  ({c.versao_do_css()})")
    print()

    # ------------------------------------------------------------------------
    # AS TELAS
    # ------------------------------------------------------------------------
    total_geral = 0
    examinados_geral = 0
    for nome, rota in ROTAS:
        c.ev(f"location.hash = '{rota}'; 1")
        time.sleep(1.2)
        r = c.ev(f"({MEDIR})('document')")
        if not isinstance(r, dict) or r.get("erro"):
            print(f"  --- {nome} ---  ** {r}")
            continue
        examinados_geral += r["examinados"]
        print(f"  ===== {nome} =====   ({r['examinados']} elementos examinados)")
        mostra(r)
        total_geral += r["total"]

    # ------------------------------------------------------------------------
    # OS PAINEIS - abrir cada um, e medir DENTRO dele
    # ------------------------------------------------------------------------
    for nome, pid, botao in PAINEIS:
        if botao:
            c.ev(f"""(function(){{
              var b = document.getElementById('{botao}');
              if (b) b.click();
              return 1;
            }})()""")
            time.sleep(1.5)
        r = c.ev(f"({MEDIR})('{pid}')")
        if not isinstance(r, dict) or r.get("erro"):
            print(f"  ===== {nome} =====   ** AUSENTE ou fechado")
            print()
            continue
        examinados_geral += r["examinados"]
        print(f"  ===== {nome} =====   ({r['examinados']} elementos examinados)")
        mostra(r)
        total_geral += r["total"]
        # **Fecha o que abriu**, para o proximo medir limpo.
        if botao:
            c.ev(f"""document.body.dispatchEvent(new KeyboardEvent('keydown', {{key: 'Escape', bubbles: true}})); 1""")
            time.sleep(0.6)

    print("=" * 78)
    print(f"  RESUMO: {examinados_geral} elementos examinados, {total_geral} achados")
    if examinados_geral < 200:
        print("  ** POUCOS ELEMENTOS EXAMINADOS - a medicao pode estar cega")
    print("=" * 78)
    return 0


def mostra(r):
    """Imprime as sete, e SO as que tem falta - mais a contagem de examinados."""
    rotulos = {
        "a": "ICONES SEM DESENHO",
        "b": "CARACTERE SOZINHO",
        "c": "CONTRASTE ABAIXO",
        "d": "SUB GUIAS",
        "e": "TEXTOS ESTOURADOS",
        "f": "CAIXAS DE ALTURA 0",
        "g": "LISTAS DE ROLAGEM SEM INDICIO",
    }
    for k in ("a", "b", "c", "d", "e", "f", "g"):
        q = len(r["faltas"][k])
        marca = "  " if q == 0 else "**"
        print(f"    {marca} {rotulos[k]:<30} {q:>3}   (de {r['contagens'][k]} examinados)")
        if q:
            for linha in r["faltas"][k][:4]:
                print(f"         {linha}")
    print()


if __name__ == "__main__":
    sys.exit(main())
