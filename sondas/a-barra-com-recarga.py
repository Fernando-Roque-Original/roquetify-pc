"""O `(2)` MEDIDO A SERIO — com a RECARGA FORCADA e os PSEUDO-ELEMENTOS.

***Os meus tres erros de instrumento, e o que cada um escondia:***

    1. o `python -c` que falhou em silencio ....... eu filtrei a saida, e nao vi o erro
    2. o `viewBox` contado ao contrario (2x) ...... `19` e ALTURA, e nao o fim
    3. ** e a sonda que NAO recarregava a pagina ** .. eu media o `?v=` antigo

> ***"E a regra #4 do operador diz: *«confere o `?v=` da pagina contra o do disco
> ANTES de medir, e RECARREGA». *E eu li `179 -> 180` no disco, e medi a pagina velha."***

***Esta sonda:***
    1. compara o `?v=` do disco com os ficheiros que a PAGINA carregou
    2. RECARREGA
    3. le os PSEUDO-ELEMENTOS (`::-webkit-slider-thumb`), e nao so o elemento
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

# =========================================================================
# 1. O `?v=` DO DISCO
# =========================================================================
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
doDisco = dict(re.findall(r"(styles\.css|app\.js)\?v=(\d+)", h))
print("  o DISCO pede: " + json.dumps(doDisco))

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

# =========================================================================
# 2. O `?v=` DA PAGINA, ANTES DA RECARGA
# =========================================================================
print("  a PAGINA (antes de recarregar):")
print("    " + str(ev("JSON.stringify(Array.from(document.styleSheets).map(function(s){"
                    "return String(s.href).split('/').pop()}).filter(Boolean))")))

# =========================================================================
# 3. A RECARGA FORCADA — a regra #4
# =========================================================================
cmd("Page.reload", ignoreCache=True)
time.sleep(15)
print("  a PAGINA (depois de recarregar, com ignoreCache):")
print("    " + str(ev("JSON.stringify(Array.from(document.styleSheets).map(function(s){"
                    "return String(s.href).split('/').pop()}).filter(Boolean))")))

# =========================================================================
# 4. E OS NUMEROS, com os PSEUDO-ELEMENTOS
# =========================================================================
print()
print("  --- A NOSSA BARRA, agora ---")
print("  " + str(ev("""JSON.stringify({
  aparencia: getComputedStyle(document.getElementById('player-progress')).appearance,
  alturaDoInput: getComputedStyle(document.getElementById('player-progress')).height,
  colunasDoTempo: getComputedStyle(document.querySelector('.timeline')).gridTemplateColumns,
  tempoRect: (function(){var r=document.getElementById('player-current').getBoundingClientRect();
    return Math.round(r.width)+'x'+Math.round(r.height);})(),
  faixa: (function(){var t=getComputedStyle(document.getElementById('player-progress'),'::-webkit-slider-runnable-track');
    return t.height+' / '+t.backgroundColor;})(),
  polegar: (function(){var t=getComputedStyle(document.getElementById('player-progress'),'::-webkit-slider-thumb');
    return t.width+'x'+t.height+' opacidade='+t.opacity;})(),
  barraRect: (function(){var r=document.getElementById('player-progress').getBoundingClientRect();
    return Math.round(r.width)+'x'+Math.round(r.height);})()
})""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao testei o hover (o polegar so aparece com rato por cima)")
print("    - e nao testei o arrasto")
ws.close()
