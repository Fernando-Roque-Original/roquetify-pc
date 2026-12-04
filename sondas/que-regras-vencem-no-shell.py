"""O `#2177` — *perguntar ao Chromium QUE REGRAS vencem no `.desktop-shell`.*

=============================================================================
E O `#2176` — *quatro teorias, *quatro medicoes, *e o `55` imovel*
=============================================================================
    ** `#2157` ** *`height: calc(100vh - 34)`* ...... *altura mudou, *`y` **`55`**
    ** `#2169` ** *`min-height: calc(100vh + 34)`* .. *body `1066`, *`y` **`55`**
    ** `#2172` ** *`grid-area: 1 / 1`* .............. *linhas iguais, *`y` **`55`**
    ** e agora ** *esconder a `sidebar` com `display: none`* ...... *`y` **`55`**

> ### ***"E o `#2176`: *a quarta teoria caiu — *a `sidebar` **nao** ocupa linha."***

=============================================================================
O QUE ESTA SONDA FAZ — *e porque e o instrumento certo*
=============================================================================
***Em vez de eu derivar a cascata a mao*** *(e ja errei isso quatro vezes)*,
*pergunta-se ao **Chromium**, *pelo CDP:*

    `DOM.getDocument` .............. achar o `nodeId` do `.desktop-shell`
    `CSS.enable` + `CSS.getMatchedStylesForNode`
        *— *todas as regras que lhe tocam, *por ordem de vitoria,
        *com a origem (ficheiro + linha) *e as declaracoes

***E de onde vem o `55` sai dai*** *— *com o `padding`/`margin`/`height` que
**cada** regra aplica, *e sem eu adivinhar nada.*

> ### ***"E o `#2177`: *e isto e o que eu devia ter usado ha **dez** rondas —
> ### *a ferramenta que responde, *em vez de a reformular."***

***Prova negativa:*** *se a lista de regras nao explicar o `55`, *di-lo — *e
nao inventa uma quinta teoria.*
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  O `#2177` — *que regras vencem no `.desktop-shell`*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if not aba:
    print("  ** o Electron nao esta a responder **", flush=True)
    raise SystemExit(1)

ws = create_connection(aba["webSocketDebuggerUrl"], timeout=45,
                       max_size=32 * 1024 * 1024, suppress_origin=True)
n = {"i": 0}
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


def cmd(metodo, **params):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
    limite = time.time() + 40
    while time.time() < limite:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


cmd("Runtime.enable")
cmd("DOM.enable")
cmd("CSS.enable")
time.sleep(1.0)

# ===========================================================================
# 1. O `nodeId` do `.desktop-shell`
# ===========================================================================
doc = cmd("DOM.getDocument", depth=1)
raiz = (doc.get("result", {}) or {}).get("root", {}).get("nodeId")
consulta = cmd("DOM.querySelector", nodeId=raiz, selector=".desktop-shell")
nodeId = (consulta.get("result", {}) or {}).get("nodeId")
print(f"\n  === 1. o `.desktop-shell` — nodeId ** {nodeId} ** ===", flush=True)
if not nodeId:
    print("    ** nao achei o `.desktop-shell` **", flush=True)
    ws.close()
    raise SystemExit(1)

# ===========================================================================
# 2. AS REGRAS QUE O CHROMIUM DIZ QUE VENCEM
# ===========================================================================
estilos = cmd("CSS.getMatchedStylesForNode", nodeId=nodeId)
res = estilos.get("result", {}) or {}

print("\n  === 2. as regras que lhe tocam, na ordem em que o Chromium as da ===", flush=True)
for entrada in res.get("matchedCSSRules", []):
    regra = entrada.get("rule", {}) or {}
    seletor = (regra.get("selectorList", {}) or {}).get("text", "?")
    origem = regra.get("origin", "?")
    fonte = regra.get("style", {}).get("range", {}) or {}
    estilo = regra.get("style", {}) or {}
    props = []
    for p in estilo.get("cssProperties", []):
        if p.get("name") in ("height", "min-height", "padding", "padding-top",
                             "margin", "margin-top", "display", "grid-template-rows",
                             "box-sizing", "position", "align-content"):
            props.append(f"{p.get('name')}: {p.get('value')}{' !important' if p.get('important') else ''}")
    if not props:
        continue
    ficheiro = (regra.get("media", []) or [{}])
    print(f"\n    ** {seletor} **   *({origem})*", flush=True)
    for p in props:
        print(f"        {p}", flush=True)

# ===========================================================================
# 3. AS PROPRIEDADES EM LINHA E AS HERDADAS
# ===========================================================================
print("\n  === 3. as propriedades que o Chromium diz que VENCEM ===", flush=True)
inline = res.get("inlineStyle", {}) or {}
if inline.get("cssProperties"):
    for p in inline["cssProperties"]:
        print(f"    (inline) {p.get('name')}: {p.get('value')}", flush=True)
else:
    print("    (sem estilo em linha)", flush=True)

# ===========================================================================
# 4. E O `y` REAL, *para cruzar*
# ===========================================================================
pos = cmd("Runtime.evaluate", expression="""(function(){
  var s = document.querySelector('.desktop-shell').getBoundingClientRect();
  return JSON.stringify({y: Math.round(s.top), altura: Math.round(s.height),
    pai: (function(){ var p = document.querySelector('.desktop-shell').parentElement;
      var r = p.getBoundingClientRect();
      return p.tagName.toLowerCase() + ' y=' + Math.round(r.top) + ' h=' + Math.round(r.height); })()});
})()""", returnByValue=True)
print(f"\n  === 4. e o `y` real: {(pos.get('result', {}) or {}).get('result', {}).get('value')} ===", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *mostra as regras que o Chromium aplica ***", flush=True)
print("    - e se a lista nao explicar o `y`, *di-lo* *— *nao inventa teoria nova*", flush=True)

ws.close()
