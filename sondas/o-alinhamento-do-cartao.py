"""O ALINHAMENTO VERTICAL DO CARTAO — *a capa contra o texto.*

=============================================================================
O `#159` — *as SEIS familias da auditoria eram de TIPOGRAFIA*
=============================================================================
***MEDIDO em 23/10/2026, com `sondas/os-tres-candidatos.py`:***

    `.playlist-card-name` «Musicas curtidas»
       caixa ** 147x20 **  ·  `clientW=147` `scrollW=147`  ->  ** CABE **
       `min-width: auto` — *mas o PAI e `BUTTON.playlist-card` com **`min-width: 0px`***

    `.file-picker-nome` e `.lyrics-line` ..... ** nao existem nesta tela **

> ### ***"E o `#157`: *o «sem `min-width: 0`» que a auditoria apontou **nao e
> ### defeito** — *o `min-width` esta no PAI, *que e onde ele faz efeito."***
>
> ### ***"E o `#158`: *das SEIS familias, **ZERO** defeitos confirmados."***
>
> ### ***"E o `#159`: *as familias eram de **tipografia**; *o defeito dele e de
> ### **layout** — *capa contra texto, *icone contra rotulo."***

=============================================================================
O QUE ELE DIZ, E O QUE ISSO QUER DIZER EM MEDIDA
=============================================================================
> ### ***"musicas curtidas estao **deslinhadas**"***   (*a foto 11: 246x72*)

***E na foto 1 ele mostra DUAS linhas:***
   *as «Musicas curtidas» com uma **capa quadrada GRANDE***
   *e a «Minha playlist» com uma **capa pequena a ESQUERDA***

> ### ***"Logo «deslinhado» e: *a capa de uma **nao tem o mesmo tamanho**
> ### *que a da outra — *e por isso os TEXTOS nao comecam no mesmo `x`."***

***Esta sonda mede, no cartao:***
   1. ** a CAPA: `x`, `y`, largura e altura **
   2. ** o NOME: o `x` dele, *e o `x` da capa **
   3. ** o `y` do nome contra o `y` da capa **  (*estao a mesma altura?*)
   4. ** e a META («Playlist · 1 faixa») contra os dois **
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  O ALINHAMENTO VERTICAL DO CARTAO", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
try:
    req = urllib.request.Request(abrir, method="PUT")
    nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
except Exception as e:
    print(f"\n  ** nao consegui abrir a aba: {str(e)[:90]} **", flush=True)
    raise SystemExit(1)

alvo_id = nova.get("id")
ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
c = {"n": 0}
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


def cmd(met, **p):
    c["n"] += 1
    i = c["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 60
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        return "** " + str((e2.get("exception") or {}).get("description", ""))[:110]
    v = (res.get("result") or {}).get("value")
    return "** NONE" if v is None else v


cmd("Runtime.enable")
cmd("Page.enable")

for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(3)
print(f"\n  a pagina ** {ev('document.readyState')} **", flush=True)

# ===========================================================================
# TODOS OS CARTOES DA BIBLIOTECA — *e nao so o primeiro*
# ===========================================================================
# ***O `#101` diz: *«ha N, e eu vi uma».* *Logo leio **todos**.*
# ===========================================================================
CARTOES = (
    "JSON.stringify((function(){"
    " var cartoes = document.querySelectorAll('.playlist-card');"
    " var out = [];"
    " Array.prototype.forEach.call(cartoes, function(card, i){"
    "   var art = card.querySelector('.playlist-card-art');"
    "   var nome = card.querySelector('.playlist-card-name');"
    "   var meta = card.querySelector('.playlist-card-meta');"
    "   var img = card.querySelector('img');"
    "   var svg = card.querySelector('svg');"
    "   function cx(e){ if (!e) return null; var r = e.getBoundingClientRect();"
    "     return { x: Math.round(r.x), y: Math.round(r.y),"
    "              w: Math.round(r.width), h: Math.round(r.height) }; }"
    "   var a = cx(art), n = cx(nome), m = cx(meta);"
    "   var cs = getComputedStyle(card);"
    "   var csa = art ? getComputedStyle(art) : null;"
    "   var csvg = svg ? getComputedStyle(svg) : null;"
    "   var cimg = img ? getComputedStyle(img) : null;"
    "   out.push({ i: i,"
    "     nome: (nome ? nome.textContent : '').slice(0, 20),"
    "     curtidas: card.className.indexOf('curtidas') >= 0,"
    "     capa: a, nomeCaixa: n, metaCaixa: m,"
    "     /** ** O `#164`: *o SVG e a `img` tem regras DIFERENTES. ** **/"
    "     temSvg: Boolean(svg), temImg: Boolean(img),"
    "     svgCaixa: cx(svg), imgCaixa: cx(img),"
    "     svgCss: csvg ? (csvg.width + ' x ' + csvg.height) : null,"
    "     imgCss: cimg ? (cimg.width + ' x ' + cimg.height) : null,"
    "     imgFit: cimg ? cimg.objectFit : null,"
    "     cardDisplay: cs.display, cardAlign: cs.alignItems, cardCols: cs.gridTemplateColumns,"
    "     cardPadding: cs.padding,"
    "     artLargura: csa ? csa.width : null, artAltura: csa ? csa.height : null,"
    "     artFlex: csa ? csa.flex : null,"
    "     /** ** E o `x` do NOME contra o `x` da CAPA: ** **/"
    "     folga: (a && n) ? (n.x - (a.x + a.w)) : null"
    "   }); });"
    " return { quantos: cartoes.length, cartoes: out };"
    " })())"
)
print(f"\n  === os cartoes da «Sua biblioteca», TODOS ===", flush=True)
r = ev(CARTOES)
if r and r.startswith("{"):
    d = json.loads(r)
    print(f"    ** {d['quantos']} cartao(oes) **", flush=True)
    for k in d["cartoes"]:
        print(f"\n    --- «{k['nome']}»  (curtidas: {k['curtidas']}) ---", flush=True)
        print(f"      o card: `display {k['cardDisplay']}` · `align-items {k['cardAlign']}`"
              f" · padding `{k['cardPadding']}`", flush=True)
        print(f"      colunas: {k['cardCols']}", flush=True)
        a = k["capa"]
        if a:
            print(f"      a CAPA: x={a['x']} y={a['y']} ** {a['w']}x{a['h']} **"
                  f"  (css {k['artLargura']} x {k['artAltura']}, flex {k['artFlex']})", flush=True)
        # ===================================================================
        # O `#164` — *a `img` e o `svg` tem regras DIFERENTES*
        # ===================================================================
        #     L5046  `.playlist-card-art svg { width: ** 46% **; height: 46% }`
        #     L5052  `.playlist-card-art img { width: ** 100% **; height: 100% }`
        #
        # > ### ***"Logo `46%` de `137` da **`63px`** — *e e isso que ele ve:
        # > ### *um coracao **pequeno** dentro de uma capa **grande**."***
        # ===================================================================
        print(f"      tem ** svg: {k['temSvg']} **  ·  ** img: {k['temImg']} **", flush=True)
        if k["svgCaixa"]:
            s = k["svgCaixa"]
            print(f"      o SVG: ** {s['w']}x{s['h']} **  (css `{k['svgCss']}`)", flush=True)
            if a:
                print(f"      ** o SVG ocupa {round(100 * s['w'] / a['w'])}% da capa **", flush=True)
        if k["imgCaixa"]:
            im = k["imgCaixa"]
            print(f"      a IMG: ** {im['w']}x{im['h']} **  (css `{k['imgCss']}`,"
                  f" object-fit `{k['imgFit']}`)", flush=True)
            if a:
                print(f"      ** a IMG ocupa {round(100 * im['w'] / a['w'])}% da capa **", flush=True)
        n = k["nomeCaixa"]
        if n:
            print(f"      o NOME: x={n['x']} y={n['y']} {n['w']}x{n['h']}", flush=True)
        m = k["metaCaixa"]
        if m:
            print(f"      a META: x={m['x']} y={m['y']} {m['w']}x{m['h']}", flush=True)
        print(f"      ** a folga capa->nome: {k['folga']}px **", flush=True)
else:
    print(f"    {r}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o perfil esta VAZIO: so o cartao das CURTIDAS existe (`#154`)", flush=True)
print("    - ** logo a comparacao entre DUAS capas nao e possivel aqui **", flush=True)
print("    - e a «Minha playlist» dele tem capa de ARTISTA, que eu nao tenho", flush=True)
