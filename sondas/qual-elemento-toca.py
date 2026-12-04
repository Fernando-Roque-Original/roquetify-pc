"""O `(10)` — QUAL ELEMENTO TOCA A MUSICA DO YOUTUBE?

***MEDIDO em 22/10/2026:***

    #audio-player ...... src ** "" **   paused ** true **
    #audio-player-b .... src ** "" **   paused ** true **
    -> ** os dois do MOTOR DE CROSSFADE estao vazios **

    e eu medi `paused=false` antes, noutro `<audio>`

> ***"A musica do YouTube toca por OUTRO elemento. *E o motor de crossfade olha
> para os DOIS dele - *que estao vazios, logo o `createMediaElementSource` nunca
> corre, e o `contexto` fica `null`."***

***Esta sonda encontra o elemento que TOCA, e diz como ele se chama.***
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

PROCURA = """(function(){
  var out = { todos: [], aTocar: [], media: [] };
  // **1. TODOS os elementos de media da pagina.**
  document.querySelectorAll('audio, video').forEach(function(a, i){
    out.todos.push({
      i: i, tag: a.tagName, id: a.id || '(sem)',
      src: String(a.currentSrc || a.src || '').slice(0, 70),
      paused: a.paused, muted: a.muted,
      currentTime: Math.round(a.currentTime * 10) / 10,
      duration: isFinite(a.duration) ? Math.round(a.duration) : '(infinito)',
      readyState: a.readyState
    });
    if (!a.paused) out.aTocar.push(a.id || a.tagName + '#' + i);
  });
  // **2. E o que o app usa como o `audio` principal.**
  out.mediaDoApp = {
    existeAudioPlayer: !!document.getElementById('audio-player'),
    existeAudioPlayerB: !!document.getElementById('audio-player-b'),
    // **E se ha um elemento do YouTube, ou um iframe.**
    iframes: document.querySelectorAll('iframe').length,
    iframesComYoutube: Array.prototype.filter.call(document.querySelectorAll('iframe'), function(f){
      return /youtube|ytimg/i.test(String(f.src || ''));
    }).length,
    // **E o `youtube-audio` que a sonda antiga mencionou.**
    youtubeAudio: !!document.getElementById('youtube-audio')
  };
  // **3. E os Web Audio: quantas fontes ja foram criadas?**
  out.temAudioContext = typeof AudioContext !== 'undefined';
  return JSON.stringify(out, null, 1);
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

# **Ponho a musica a tocar, e espero mesmo.**
print("  a por a musica a tocar:")
print("  " + str(ev("""(function(){
  var a = document.querySelector('audio');
  if (!a) return '** sem audio';
  a.muted = true;
  var p = a.play();
  if (p && p.catch) p.catch(function(e){});
  return 'pedi play no #' + (a.id || '(sem id)');
})()""")))
time.sleep(4.0)

print()
print("=" * 96)
print("  (10) QUAL ELEMENTO TOCA?")
print("=" * 96)
print()
print(str(ev(PROCURA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `play()` pode ter falhado sem gesto: nesse caso `aTocar` fica vazio")
print("    - e o YouTube pode usar um <video> escondido, que eu conto em `todos`")
ws.close()
