"""O `(4)` — QUEM ROLA O DIALOGO PARA 643?

***MEDIDO em 22/10/2026:***

    o dialogo: 560x977  y=24  ** scrollTop: 643 **  scrollHeight=3090  clientHeight=975
    o `dialog-heading` (o `^` de fechar) .. y=** -594 **   <<< fora do ecra, por cima

> ***"Ninguem escreve `scrollTop` nem chama `focus` — *o dialogo abre ja rolado."***
>
> ***"E num `<dialog>`, isso so acontece por uma razao: *algo la dentro recebe o FOCO,
> e o navegador ROLA ate ele."***

***Esta sonda mede:***
    1. o `document.activeElement` no instante em que o dialogo abre
    2. ** e se o `scrollTop` volta a `0` se eu o poser a mao e fechar/abrir
    3. e o `scrollTop` de cada um dos dois dialogos, para comparar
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
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js)\?v=(\d+)", h))))

QUEM = """(function(){
  var a = document.activeElement;
  function nome(e){ return e ? (e.id || e.className || e.tagName).toString().slice(0, 40) : '(nulo)'; }
  var d = document.getElementById('source-dialog');
  return JSON.stringify({
    ativo: nome(a),
    ativoDentroDoDialogo: d ? d.contains(a) : null,
    ativoTag: a ? a.tagName : null,
    ativoTipo: a && a.type ? a.type : null,
    scrollTop: d ? Math.round(d.scrollTop) : null,
    temAutofocus: d ? d.querySelectorAll('[autofocus]').length : null
  });
})()"""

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
cmd("Page.reload", ignoreCache=True)
time.sleep(15)

print("=" * 88)
print("  O (4) — QUEM ROLA O DIALOGO?")
print("=" * 88)

print("\n  1. ANTES de abrir:")
print("     " + str(ev(QUEM)))

print("\n  2. abro o dialogo, e leio LOGO:")
ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(0.15)
print("     " + str(ev(QUEM)))
time.sleep(1.2)
print("     e 1.2s depois: " + str(ev(QUEM)))

print("\n  3. ponho o `scrollTop` a 0 a mao — e ele fica?")
print("     " + str(ev("(function(){ var d = document.getElementById('source-dialog'); "
                        "d.scrollTop = 0; return 'scrollTop agora = ' + d.scrollTop; })()")))
time.sleep(0.6)
print("     e 0.6s depois: " + str(ev("Math.round(document.getElementById('source-dialog').scrollTop)")))

print("\n  4. fecho e abro outra vez — o `643` volta?")
ev("(function(){ document.getElementById('source-dialog-close').click(); return 1; })()")
time.sleep(0.8)
print("     depois de fechar: " + str(ev(QUEM)))
ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(1.0)
print("     e depois de reabrir: " + str(ev(QUEM)))

print("\n  --- PROVA NEGATIVA ---")
print("    - nao instrumentei os `focus()` para ver quem chama primeiro")
print("    - e nao testei noutra resolucao")
ws.close()
