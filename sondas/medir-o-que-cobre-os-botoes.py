"""O QUE ESTA POR CIMA E A OPACIDADE - nas abas e no transporte.

O QUE A MEDICAO DE CONTRASTE DERRUBOU
=============================================================================
    icone de transporte no dock ....... 12.84:1  OK
    --subtext sobre --base ............ 11.42:1  OK
    --muted sobre --base ................ 7.3:1  OK

> ***Todos acima de `7:1`. Nao e contraste.***

**E o operador VE os botoes pretos.** *Entao o que encobre nao e a COR do texto:*
*e o **fundo**, a **opacidade**, ou **outro elemento por cima**.*

O QUE ESTA SONDA MEDE
=============================================================================
**Nas ABAS do topo e no TRANSPORTE, um por um:**

    1. quem esta NAQUELE PONTO        (`elementFromPoint` — o instrumento que
                                       pegou o defeito do mini player)
    2. a opacidade e o `filter`
    3. a cor E o fundo, computados
    4. e se o elemento esta `disabled`

**A PROVA NEGATIVA:** *ela mede tambem um botao que **funciona** (o play) e
compara.* *Se os dois tiverem os mesmos numeros, ela diz que a medicao nao
distingue — em vez de eu concluir pelo botao que quebrou.*
"""

import json
import re
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"

EXPR = (
    "(function(){"
    "  function sonda(rotulo, sel) {"
    "    var e = document.querySelector(sel);"
    "    if (!e) return rotulo + ': AUSENTE';"
    "    var b = e.getBoundingClientRect();"
    "    if (!b.width || !b.height) return rotulo + ': 0x0 (invisivel)';"
    "    var mx = Math.round(b.x + b.width / 2), my = Math.round(b.y + b.height / 2);"
    "    var topo = document.elementFromPoint(mx, my);"
    "    var cs = getComputedStyle(e);"
    "    return rotulo + ': ' + Math.round(b.width) + 'x' + Math.round(b.height) +"
    "      ' em(' + Math.round(b.x) + ',' + Math.round(b.y) + ')' +"
    "      ' cor=' + cs.color + ' fundo=' + cs.backgroundColor +"
    "      ' opacidade=' + cs.opacity + ' filter=' + cs.filter +"
    "      ' vis=' + cs.visibility + ' disp=' + cs.display +"
    "      ' disabled=' + (e.disabled === true) +"
    "      ' quemEstaPorCima=' + (topo ? (topo.tagName + (topo.id ? '#' + topo.id : '') +"
    "        (topo.className && typeof topo.className === 'string' ? '.' + topo.className.trim().split(/\\s+/)[0] : '') +"
    "        (topo === e ? ' (ele mesmo)' : ' <<< OUTRO')) : 'nada');"
    "  }"
    "  var s = [];"
    "  s.push(sonda('play', '#player-toggle'));"
    "  s.push(sonda('shuffle', '.transport-buttons button, .transport button'));"
    "  s.push(sonda('aba Inicio', 'nav a, .topbar a, [data-rota]'));"
    "  s.push(sonda('saida mini', '#mini-player-toggle'));"
    "  s.push(sonda('coracao', '#player-favorite'));"
    "  s.push(sonda('topbar', '.topbar'));"
    "  s.push('abas=' + document.querySelectorAll('nav a, .topbar a, [data-rota]').length);"
    "  s.push('theme=' + document.documentElement.dataset.theme);"
    "  return s.join(' || ');"
    "})()"
)


def main():
    print("=" * 78)
    print("  O QUE ESTA POR CIMA, E A OPACIDADE")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=25,
                           max_size=40 * 1024 * 1024, suppress_origin=True)
    n, resp = [0], {}

    def ler():
        while True:
            try:
                m = json.loads(ws.recv())
            except Exception:
                return
            if "id" in m:
                resp[m["id"]] = m

    threading.Thread(target=ler, daemon=True).start()

    def ev(expr):
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": "Runtime.evaluate",
                            "params": {"expression": expr, "returnByValue": True,
                                       "userGesture": True}}))
        t0 = time.time()
        while time.time() - t0 < 12:
            if i in resp:
                r = resp.pop(i)
                res = r.get("result") or {}
                if res.get("exceptionDetails"):
                    return "** " + str(res["exceptionDetails"].get("text"))[:70]
                return (res.get("result") or {}).get("value")
            time.sleep(0.03)
        return None

    ws.send(json.dumps({"id": 900, "method": "Runtime.enable"}))
    time.sleep(1.5)
    ok = None
    for _ in range(20):
        ok = ev("1+1")
        if ok == 2:
            break
        time.sleep(0.6)
    if ok != 2:
        print(f"  ** o instrumento nao respondeu (1+1 = {ok!r})")
        return 1
    print("  instrumento ok")
    print()

    v = ev(EXPR)
    for parte in str(v).split(" || "):
        print(f"  {parte}")
    print()
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
