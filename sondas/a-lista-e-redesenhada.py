"""A LISTA E REDESENHADA EM LACO? — e o scroll reposto a 0.

***MEDIDO em 22/10/2026:***

    o `scrollTo(0,500)` (ha duas rondas) .... 500   <<< FUNCIONAVA
    o `window.scrollBy(0,400)` (agora) ..... **0**  <<< ** NAO FUNCIONA **

    e o `scrollH` da pesquisa passou de 2641 -> **2864** (a correcao valeu)

> ***"Duas medicoes do mesmo scroll, com resultados opostos — *e a diferenca entre
> elas e o MOMENTO em que eu medi."***
>
> ***"Se a lista e redesenhada a cada segundo, *o scroll volta a `0` a cada
> segundo — e a roda nunca agarra."***

***Esta sonda vigia o scroll e o DOM durante 8 segundos, e conta as mudancas.***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

VIGIA = """(function(){
  // **Conto quantas vezes o scroll muda sozinho, e quantas vezes a lista e refeita.**
  globalThis.__roquetifyScroll = { mudancas: [], filhos: 0, mutacoes: 0, t0: Date.now() };
  var de = document.documentElement;
  var alvo = document.getElementById('results-content');
  globalThis.__roquetifyScroll.filhos = alvo ? alvo.children.length : -1;

  window.addEventListener('scroll', function(){
    globalThis.__roquetifyScroll.mudancas.push({
      ms: Date.now() - globalThis.__roquetifyScroll.t0,
      y: Math.round(window.scrollY)
    });
  }, { passive: true });

  if (alvo) {
    var mo = new MutationObserver(function(lista){
      globalThis.__roquetifyScroll.mutacoes += lista.length;
    });
    mo.observe(alvo, { childList: true, subtree: true });
    globalThis.__roquetifyScroll.mo = mo;
  }
  return 'a vigiar';
})()"""

LER = """JSON.stringify({
  y: Math.round(window.scrollY),
  scrollH: document.documentElement.scrollHeight,
  mudancas: (globalThis.__roquetifyScroll || {}).mudancas || [],
  mutacoes: (globalThis.__roquetifyScroll || {}).mutacoes ?? -1,
  filhos: document.getElementById('results-content').children.length
})"""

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

print("=" * 84)
print("  A LISTA E REDESENHADA EM LACO?")
print("=" * 84)

# **Fico na pesquisa onde ja estou, e vigio.**
print(f"\n  o hash: {ev('location.hash')}")
print("  " + str(ev(VIGIA)))

print()
print("  1. a vigiar 8 segundos, SEM eu tocar em nada:")
for i in (2, 4, 6, 8):
    time.sleep(2)
    d = ev(LER)
    try:
        o = json.loads(d)
    except Exception:
        o = {}
    print(f"     {i}s: y={o.get('y')}  scrollH={o.get('scrollH')}  "
          f"filhos={o.get('filhos')}  mutacoes={o.get('mutacoes')}  "
          f"mudancas de scroll={len(o.get('mudancas') or [])}")

print()
print("  2. e agora EU rolo, e vejo se fica:")
antes = ev("Math.round(window.scrollY)")
ev("window.scrollTo(0, 600)")
time.sleep(0.5)
meio = ev("Math.round(window.scrollY)")
time.sleep(3)
depois = ev("Math.round(window.scrollY)")
print(f"     pedi 600:  antes={antes}  logo depois={meio}  ** 3s depois={depois} **")
print(f"     {'FICOU' if depois == 600 else '** FOI REPOSTO a 0 (ou a outro valor)'}")

print()
print("  3. e o relatorio final de mudancas:")
d = ev(LER)
try:
    o = json.loads(d)
except Exception:
    o = {}
for m in (o.get("mudancas") or [])[:12]:
    print(f"     {m.get('ms'):>6}ms  y={m.get('y')}")
print(f"     ** ao todo: {len(o.get('mudancas') or [])} mudancas de scroll, "
      f"{o.get('mutacoes')} mutacoes no DOM da lista")

print()
print("  --- PROVA NEGATIVA ---")
print("    - vigiei apenas 8 segundos, e so a tela da pesquisa")
print("    - e nao testei com a musica a tocar (o campo fluido corre com a vitrine)")
ws.close()
