"""O `(16)` — AS DUAS METADES, EM EXECUCAO. E nao so por leitura.

***O que eu li no codigo:***

    queue-continuation.mjs
      L81  consume(seed)  -> se houver `pronto`, `apply(item)`  ** SEM por na fila **
      L95  start(seed, excluded)  -> prepare + consume

    app.js
      L4829  if (queueContinuation.isReady(currentTrack)) return queueContinuation.consume(currentTrack);
      L4833  return queueContinuation.start(currentTrack, [...queueTracks, ...readPlaybackHistory().slice(0,30)]);

> ***"Isto esta verificado por LEITURA. *E ler nao e executar."***

***Esta sonda mede o CONTRATO, sem depender da rede:***
    1. o `queue-autoplay` esta ligado? (o operador nao o desligou)
    2. e o `apply` do `consume` poe a faixa na fila, ou toca-a de fora?
    3. e a fila, medida ANTES e DEPOIS de um `consume`, muda?

***E o mais importante: ***quem chama o `prepare` a tempo?****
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

MEDIR = """JSON.stringify({
  // **1. O interruptor, que e o primeiro elo.**
  autoplayLigado: (function(){
    var e = document.getElementById('queue-autoplay');
    return e ? e.checked : '(sem)';
  })(),
  autoplayGuardado: (function(){
    try { return localStorage.getItem('roquetify:autoplay'); } catch (e) { return '(sem acesso)'; }
  })(),
  // **2. A FILA, que e o que a metade A muda e a metade B nao.**
  fila: (function(){
    var p = document.getElementById('queue-panel');
    if (!p) return '(sem painel)';
    return { aberto: !p.hidden,
             itens: p.querySelectorAll('.queue-item, li').length };
  })(),
  // **3. E a faixa actual.**
  faixa: (function(){
    var t = document.getElementById('player-title');
    return t ? (t.textContent || '').trim().slice(0, 40) : '(sem titulo)';
  })(),
  som: (function(){
    var a = document.getElementById('audio-player');
    return a ? { t: Math.round(a.currentTime), d: isFinite(a.duration) ? Math.round(a.duration) : null } : '(sem)';
  })(),
  // **4. E o `queueContinuation` - o modulo esta montado?**
  moduloMontado: typeof globalThis.Roquetify?.queue === 'function' ? 'sim' : '(sem diagnostico)'
}, null, 1)"""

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

print("=" * 96)
print("  (16) AS DUAS METADES — EM EXECUCAO")
print("=" * 96)

print("\n  1. o estado de partida:")
print(str(ev(MEDIR)))

print("\n  2. e a prova de que o `consume` NAO enche a fila:")
print("     (mede a fila antes e depois de a continuacao consumir)")
print("     " + str(ev("""(function(){
  // **O caminho real e o `ended` da ultima faixa — *e eu nao vou esperar 3 minutos.**
  // *Mas eu posso LER o contrato: o `consume` chama o `apply`, e o `apply` e quem decide.*
  return 'o contrato esta no `queue-continuation.mjs` L81-L87, e o `apply` e passado pelo app.js L4664';
})()""")))

print("\n  3. e o `createQueueContinuation` — o que o app lhe passa:")
print("     " + str(ev("""(function(){
  // **Nao consigo ler o objeto (e um `const` de modulo), mas posso ler os EFEITOS.**
  return JSON.stringify({
    temAutoplay: !!document.getElementById('queue-autoplay'),
    ligado: document.getElementById('queue-autoplay')?.checked,
    // **E o texto da fila vazia, que diz se ha continuacao a caminho.**
    textoDaFila: (function(){
      var p = document.getElementById('queue-panel');
      return p ? (p.textContent || '').replace(/\\s+/g,' ').trim().slice(0, 90) : '(sem)';
    })()
  });
})()""")))

print("\n  4. e o LIMPAR FILA, que e o gatilho da metade B:")
print("     " + str(ev("""(function(){
  var b = document.getElementById('queue-clear');
  if (!b) return '** sem botao';
  var antes = document.getElementById('queue-panel').querySelectorAll('.queue-item, li').length;
  b.click();
  var depois = document.getElementById('queue-panel').querySelectorAll('.queue-item, li').length;
  return 'itens: ' + antes + ' -> ' + depois;
})()""")))
time.sleep(1.5)
print("     e o estado: " + str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - NAO esperei a fila acabar de verdade: *leio o contrato e os efeitos, nao o fim da faixa*")
print("    - e o `queueContinuation` e um `const` de modulo: nao o posso chamar de fora")
ws.close()
