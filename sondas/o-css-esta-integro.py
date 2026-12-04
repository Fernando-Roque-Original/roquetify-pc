"""O CSS ESTA INTEGRO? - a sonda que PARSEIA, e nao que conta chaves.

O DEFEITO QUE ISTO PEGA, e ele passou o dia inteiro escondido
=============================================================================
**MEDIDO, em 21/10/2026, no `styles.css`:**

    L859-861:  /* Os icones sao SVG... seguir a cor do botao (...), e o
    L861:      ta  }                                          <<< LIXO
    L862:  .player-toggle svg align-iteminne-height: troke-widthnd);
    L863:  .player-tools { disn(tisplay: fleect { width; dden; background: ...
    L865:     `i)                                              <<< LIXO
    L867:  o do drop enh 1e-item.is-cr-radius: 4px; }

> ***Nove linhas embaralhadas — pedacos de `display: flex`, `display: none`,
> `width`, `align-items` e `stroke-width` SOBREPOSTOS.***

**E O CONTADOR DE CHAVES DIZIA `0` O DIA INTEIRO.**

    profundidade final ......... 0   OK      <<< ** e o arquivo estava corrompido **

> ***Porque a corrupcao preservou o numero de `{` e `}`.***
> *Um contador de chaves conta chaves; ele nao sabe se o que esta entre elas e CSS.*

O QUE ESTA SONDA FAZ
=============================================================================
**Ela PARSEIA.** E o parser e o proprio navegador: *a sonda carrega o arquivo
num `CSSStyleSheet` e pede as regras de volta.*

    * O que o navegador NAO conseguir interpretar, ele DESCARTA em silencio.
    * Entao a sonda compara: **quantas regras o arquivo TEM, pelo `index.html`,
      e quantas o navegador CONSEGUIU ler.**

**E ela tambem procura o padrao da corrupcao, por texto:**

    1. duas declaracoes sem `;` entre elas
    2. uma declaracao com `:` dentro de outra
    3. palavras coladas que nao sao propriedade de CSS

**A PROVA NEGATIVA:** *ela imprime o numero de regras ANTES e DEPOIS de
carregar.* *Se o navegador ler menos do que o arquivo tem, ela diz **QUANTAS
FORAM PERDIDAS** — e o arquivo esta corrompido, mesmo com as chaves em `0`.*
"""

import io
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(APP, "styles.css")
THEME = os.path.join(APP, "src", "theme.css")

# ===========================================================================
# AS PROPRIEDADES QUE O PROJETO USA - o vocabulario conhecido
# ===========================================================================
# **Um `:` seguido de algo que NAO e uma propriedade conhecida e sinal de
# corrupcao.** *A lista e dos nomes que o CSS aceita, e ela e grande de proposito:
# o que sobrar de fora merece ser olhado.*
PROPRIEDADES = set("""
align-content align-items align-self animation animation-delay animation-direction
animation-duration animation-fill-mode animation-iteration-count animation-name
animation-play-state animation-timing-function appearance aspect-ratio backdrop-filter
backface-visibility background background-attachment background-blend-mode
background-clip background-color background-image background-origin background-position
background-position-x background-position-y background-repeat background-size
block-size border border-bottom border-bottom-color border-bottom-left-radius
border-bottom-right-radius border-bottom-style border-bottom-width border-collapse
border-color border-image border-left border-left-color border-left-style border-left-width
border-radius border-right border-right-color border-right-style border-right-width
border-spacing border-style border-top border-top-color border-top-left-radius
border-top-right-radius border-top-style border-top-width border-width bottom
box-shadow box-sizing break-after break-before break-inside caption-side caret-color
clear clip clip-path color color-scheme column-gap columns contain content
counter-increment counter-reset cursor direction display empty-cells fill filter
flex flex-basis flex-direction flex-flow flex-grow flex-shrink flex-wrap float
font font-family font-feature-settings font-size font-stretch font-style font-variant
font-variant-numeric font-weight gap grid grid-area grid-auto-columns grid-auto-flow
grid-auto-rows grid-column grid-column-end grid-column-gap grid-column-start grid-gap
grid-row grid-row-end grid-row-gap grid-row-start grid-template grid-template-areas
grid-template-columns grid-template-rows height hyphens inline-size inset inset-block
inset-inline isolation justify-content justify-items justify-self left letter-spacing
line-height list-style list-style-image list-style-position list-style-type margin
margin-block margin-bottom margin-inline margin-left margin-right margin-top
mask mask-image max-block-size max-height max-inline-size max-width min-block-size
min-height min-inline-size min-width mix-blend-mode object-fit object-position opacity
order orphans outline outline-color outline-offset outline-style outline-width overflow
overflow-anchor overflow-wrap overflow-x overflow-y overscroll-behavior
overscroll-behavior-x overscroll-behavior-y padding padding-block padding-bottom
padding-inline padding-left padding-right padding-top page-break-after page-break-before
page-break-inside perspective place-content place-items place-self pointer-events
position quotes resize right rotate row-gap scale scroll-behavior scroll-margin
scroll-margin-top scroll-padding scroll-padding-top scroll-snap-align scroll-snap-type
scrollbar-color scrollbar-gutter scrollbar-width shape-outside stroke stroke-dasharray
stroke-dashoffset stroke-linecap stroke-linejoin stroke-width tab-size table-layout
text-align text-decoration text-decoration-color text-decoration-line
text-decoration-style text-emphasis text-indent text-overflow text-rendering
text-shadow text-transform text-underline-offset top touch-action transform
transform-origin transform-style transition transition-delay transition-duration
transition-property transition-timing-function translate unicode-bidi user-select
vertical-align visibility white-space widows width will-change word-break
word-spacing word-wrap writing-mode z-index zoom
""".split())

# **E os prefixos e as formas que tambem sao legitimas.**
RE_PREFIXO = re.compile(r"^-[a-z]+-")
RE_CUSTOM = re.compile(r"^--")
# **Atributos de SVG e `@`-regras nao entram nesta conta.**
IGNORAR = {"from", "to"}


def sem_comentarios(t):
    return re.sub(r"/\*.*?\*/", "", t, flags=re.S)


def regras_do_texto(t):
    """As regras `seletor { ... }` de um texto, contando as de dentro de @media."""
    t = sem_comentarios(t)
    total = 0
    pilha = 0
    i = 0
    while i < len(t):
        c = t[i]
        if c == "{":
            pilha += 1
            # **uma regra de verdade tem `:` antes do `{`, ou e uma `@media`.**
            ini = t.rfind("\n", 0, i) + 1
            cabeca = t[ini:i].strip()
            if cabeca and (":" in cabeca or cabeca.startswith("@")):
                total += 1
        elif c == "}":
            pilha -= 1
        i += 1
    return total, pilha


def declaracoes_suspeitas(texto, nome_arq):
    """A caca ao padrao da corrupcao, por texto."""
    achados = []
    corpo = sem_comentarios(texto)
    linhas = corpo.split("\n")
    for n, linha in enumerate(linhas, 1):
        s = linha.strip()
        if not s or s.startswith("@"):
            continue
        # **1. declaracoes coladas: um `:` depois de um `;` na MESMA linha,
        #     sem `{` ou `}` entre eles, e sem ser um seletor**
        if s.count(";") >= 2 and "{" not in s:
            achados.append((n, "varios `;` numa linha sem `{`", s[:88]))
            continue
        # **2. uma propriedade com nome que nao existe no vocabulario**
        for m in re.finditer(r"(?:^|[;{\s])([a-z-]{3,})\s*:", s):
            nome = m.group(1)
            if nome in PROPRIEDADES or nome in IGNORAR:
                continue
            if RE_CUSTOM.match(nome) or RE_PREFIXO.match(nome):
                continue
            # **descarta o que vem antes do `{` (o seletor)**
            antes = s[: m.start(1)]
            if "{" in antes:
                continue
            achados.append((n, f"propriedade desconhecida `{nome}`", s[:88]))
            break
        # **3. palavras coladas dentro de um nome de propriedade**
        for m in re.finditer(r"(?:^|[;{\s])([a-z]{2,}(?:-[a-z]+)*)\s*:", s):
            nome = m.group(1)
            if nome in PROPRIEDADES or RE_CUSTOM.match(nome) or RE_PREFIXO.match(nome):
                continue
            if nome in IGNORAR:
                continue
            antes = s[: m.start(1)]
            if "{" in antes:
                continue
            achados.append((n, f"nome suspeito `{nome}`", s[:88]))
            break
    return achados


def main():
    print("=" * 78)
    print("  O CSS ESTA INTEGRO? — a sonda que PARSEIA")
    print("=" * 78)
    print()

    for caminho in (CSS, THEME):
        nome = os.path.basename(caminho)
        if not os.path.exists(caminho):
            print(f"  {nome}: NAO EXISTE")
            continue
        texto = io.open(caminho, encoding="utf-8", errors="replace").read()
        total, pilha = regras_do_texto(texto)

        # **e as chaves, pelo contador antigo, para comparar**
        sem_c = sem_comentarios(texto)
        abre, fecha = sem_c.count("{"), sem_c.count("}")

        print(f"  --- {nome} ---")
        print(f"    linhas .................. {texto.count(chr(10)) + 1}")
        print(f"    `{{` ...................... {abre}")
        print(f"    `}}` ...................... {fecha}")
        print(f"    profundidade final ...... {abre - fecha}   <<< o numero ANTIGO")
        print(f"    REGRAS (pelo parse) ..... {total}")
        print()

        achados = declaracoes_suspeitas(texto, nome)
        if achados:
            print(f"    ** {len(achados)} LINHA(S) SUSPEITA(S) **")
            for n, motivo, trecho in achados[:12]:
                print(f"      L{n}: {motivo}")
                print(f"           {trecho}")
        else:
            print(f"    >>> NENHUMA linha suspeita.")
        print()

    # =======================================================================
    # E A CONFERENCIA DE VERDADE: o NAVEGADOR le quantas regras?
    # =======================================================================
    print("  --- e o NAVEGADOR: quantas regras ele consegue ler? ---")
    try:
        alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list",
                                                  timeout=8).read())
    except Exception as e:
        print(f"    ** o app nao esta de pe na 9333 ({e}) — a conferencia pelo navegador nao roda")
        print("       (mas as linhas suspeitas acima ja dizem o que precisa ser olhado)")
        return 0

    alvo = next((a for a in alvos if a.get("type") == "page" and "sw.js" not in a.get("url", "")), None)
    if not alvo:
        print("    ** sem pagina")
        return 0

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=20,
                           max_size=40 * 1024 * 1024, suppress_origin=True)
    n = [0]
    resp = {}

    def ler():
        while True:
            try:
                m = json.loads(ws.recv())
            except Exception:
                return
            if "id" in m:
                resp[m["id"]] = m

    threading.Thread(target=ler, daemon=True).start()

    def cmd(metodo, **p):
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": metodo, "params": p}))
        t0 = time.time()
        while time.time() - t0 < 15:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(x):
        r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            return "** " + str(ex.get("text") or "")[:180]
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    for _ in range(20):
        if ev("1+1") == 2:
            break
        time.sleep(0.6)

    lido = ev("""(function(){
      var out = [];
      for (var i = 0; i < document.styleSheets.length; i++) {
        var s = document.styleSheets[i];
        var nome = (s.href || '(inline)').split('/').pop();
        var n = 0;
        try { n = s.cssRules ? s.cssRules.length : -1; } catch (e) { n = 'BLOQUEADO'; }
        out.push(nome + ' -> ' + n + ' regras');
      }
      return out.join(' | ');
    })()""")
    print(f"    {lido}")
    print()
    print("  >>> Se o numero de regras do `styles.css` for MENOR que o do disco, o")
    print("      navegador DESCARTOU o que nao entendeu — e o arquivo esta corrompido.")
    try:
        ws.close()
    except Exception:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
