"""A PAGINA CARREGA SEM EXCECAO? — o teste que o `node --check` nao faz.

***MEDIDO em 22/10/2026, e este foi o defeito mais caro da ronda:***

    [EXCECAO] Uncaught ReferenceError: **async is not defined**
              at http://127.0.0.1:41730/src/app.js?v=107:**2949:1**

***O `node --check` passou, porque `async // comentario` seguido de `function`
E SINTAXE VALIDA.*** *O `async` qualificava a funcao seguinte — a minha — e a
`renderCollection` ficava por definir.*

> ### ***"Um `--check` de sintaxe nao ve um `async` orfao: *para o parser, ele e uma palavra-chave valida a qualificar a proxima funcao."***

> ### ***"E eu passei QUATRO RONDAS a acusar o meu instrumento, quando o defeito era meu, no codigo que eu escrevi."***

***Esta sonda faz o que o `--check` nao faz:*** *carrega a pagina, e escuta as
excepcoes.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
resp = {}
erros = []


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m
        elif m.get("method") == "Runtime.exceptionThrown":
            d = ((m.get("params") or {}).get("exceptionDetails") or {})
            desc = (d.get("exception") or {}).get("description") or d.get("text") or "?"
            erros.append({"linha": d.get("lineNumber"), "url": str(d.get("url"))[-40:],
                          "texto": str(desc).split("\n")[0][:140]})


threading.Thread(target=ler, daemon=True).start()


def cmd(met, **p):
    n[0] += 1
    i = n[0]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    t0 = time.time()
    while time.time() - t0 < 75:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

print("=" * 78)
print("  A PAGINA CARREGA SEM EXCECAO?")
print("=" * 78)

cmd("Page.reload", ignoreCache=True)
time.sleep(14)

print()
if erros:
    print(f"  ** {len(erros)} EXCECAO(OES) ao carregar:")
    for e in erros[:8]:
        print(f"     L{e['linha']}  {e['url']}")
        print(f"       {e['texto']}")
else:
    print("  ** 0 excecoes ao carregar **  OK")

# =========================================================================
# 2. E AS ROTAS NAVEGAM?
# =========================================================================
print()
print("  --- e as rotas: elas navegam? ---")
for rota, esperado in (("#/library", "Biblioteca"), ("#/history", "Recentes"), ("#/home", "Roquetify")):
    ev(f"(function(){{ location.hash = '{rota}'; return 1; }})()")
    time.sleep(4)
    t = ev("document.title")
    ok = esperado.lower() in str(t).lower()
    print(f"    {rota:12} -> titulo=\"{str(t)[:40]}\"  {'OK' if ok else '** NAO NAVEGOU'}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - so o carregamento e tres rotas: as accoes nao entraram")
ws.close()
