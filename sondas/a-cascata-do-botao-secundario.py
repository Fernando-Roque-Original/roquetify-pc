"""A CASCATA NO VIVO — *quem ganha o `background` do `.secondary-button`?*

***O que eu medi, no tema `hazy`:***

    o CSS do `.secondary-button` DECLARA ... fundo = ** rgba(0, 0, 0, 0.1) **
    e o PIXEL do botao ..................... ** rgb(40, 40, 40) **   <<< cinza ESCURO

> ***"`rgba(0,0,0,.1)` sobre `rgb(223,227,234)` devia dar `rgb(201,205,211)`.
> *Da `rgb(40,40,40)` - *logo ha OUTRA regra a ganhar."***

***E eu ja sei que `devicePixelRatio` e `1` e a escala do print e `1.0`** - *logo o clip esta certo.*

***Esta sonda pergunta a CASCATA, e nao ao ficheiro:***
    - todas as regras que tocam no elemento, **por ordem de prioridade**
    - quem declara o `background`, e com que especificidade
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

CASCATA = """(function(){
  var b = document.querySelector('.secondary-button');
  if (!b) return { erro: 'sem .secondary-button' };
  var cs = getComputedStyle(b);
  var out = {
    quem: (b.id || b.className).slice(0, 40),
    texto: (b.textContent || '').trim().slice(0, 24),
    // **O que a CASCATA decidiu.**
    decidido: { fundo: cs.backgroundColor, cor: cs.color, borda: cs.boxShadow,
                display: cs.display, filtro: cs.filter, opacidade: cs.opacity,
                backdrop: cs.backdropFilter },
    // **E TODAS as regras que apontam para este elemento, por folha.**
    regras: []
  };
  for (var i = 0; i < document.styleSheets.length; i++) {
    var folha = document.styleSheets[i];
    var nomeFolha = (folha.href || '(inline)').split('/').pop().split('?')[0];
    var regras;
    try { regras = folha.cssRules; } catch (e) { continue; }
    for (var j = 0; j < regras.length; j++) {
      var r = regras[j];
      if (!r.selectorText) continue;
      // **Esta regra pode apanhar o botao?**
      var pode = false;
      try { pode = b.matches(r.selectorText); } catch (e) { pode = false; }
      if (!pode) continue;
      if (!r.style || (!r.style.background && !r.style.backgroundColor && !r.style.color)) continue;
      out.regras.push({
        folha: nomeFolha,
        seletor: r.selectorText.slice(0, 80),
        fundo: r.style.backgroundColor || r.style.background || '(nao declara)',
        cor: r.style.color || '(nao declara)'
      });
    }
  }
  return out;
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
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
    while time.time() - t0 < 40:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:100])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

for tema in ("hazy", "dark"):
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    ev("(function(){ location.hash = '#/home'; return 1; })()")
    time.sleep(0.3)
    cmd("Page.reload", ignoreCache=True)
    time.sleep(7)
    print(f"\n{'=' * 98}\n  O TEMA ** {tema} ** — quem ganha o fundo do `secondary-button`?\n{'=' * 98}", flush=True)
    try:
        o = ev(CASCATA)
        if not isinstance(o, dict):
            o = json.loads(o)
        if o.get("erro"):
            print("  ** " + o["erro"], flush=True)
            continue
        print(f"  o botao: {o['texto']!r}   ({o['quem']})", flush=True)
        print(f"  ** a CASCATA decidiu: ** {json.dumps(o['decidido'])}", flush=True)
        print(f"\n  e as regras que o apanham ({len(o['regras'])}):", flush=True)
        for r_ in o["regras"]:
            print(f"    {r_['folha']:14} {r_['seletor'][:56]:56} fundo={r_['fundo'][:24]:24} cor={r_['cor'][:16]}", flush=True)
    except Exception as e:
        print("  ** " + str(e)[:110], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `b.matches(seletor)` falha em seletores com `:has()`: uma regra dessas escapa", flush=True)
print("    - e so listo as regras que declaram `background` ou `color`", flush=True)
ws.close()
