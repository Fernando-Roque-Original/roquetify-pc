"""O `(12)` — O TEXTO BRANCO NOS TEMAS CLAROS. Medido, e agora sobre o `h1`.

***MEDIDO em 22/10/2026, com `sondas/os-doze-temas-com-recarga-a-serio.py`: ***

    hazy ....... h1/corpo = ** 1.29 **   <<< INVISIVEL
    paper ...... h1/corpo = ** 1.46 **
    mint ....... h1/corpo = ** 1.31 **

    e as cores:
      hazy   h1 = ** rgb(255,255,255) **  sobre o corpo ** rgb(223,227,234) **
      paper  h1 = ** rgb(255,255,255) **  sobre ** rgb(221,213,198) **
      mint   h1 = ** rgb(255,255,255) **  sobre ** rgb(210,229,224) **

> ***"O `<h1>` e **BRANCO PURO** nos tres temas CLAROS. *E e literalmente o `(12)`
> que o operador descreveu — «fundo preto com o nome preto» — *a mesma doenca,
> ao contrario."***

***Esta sonda diz QUAL regra o pinta de branco, e QUEM ganha.***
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

# **A CADEIA DE HERANCA** - *quem declara a cor, e quem a herda.*
CADEIA = """(function(){
  var h1 = document.querySelector('h1') || document.querySelector('.topbar h2');
  if (!h1) return JSON.stringify({ erro: 'sem h1' });
  var out = { h1: { seletor: h1.tagName + (h1.className ? '.' + h1.className.split(' ')[0] : ''),
                    texto: (h1.textContent || '').trim().slice(0, 30),
                    cor: getComputedStyle(h1).color },
              cadeia: [] };
  var n = h1;
  var nivel = 0;
  while (n && nivel < 8) {
    var cs = getComputedStyle(n);
    var ident = n.tagName + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : '');
    out.cadeia.push({
      nivel: nivel,
      quem: ident.slice(0, 34),
      cor: cs.color,
      fundo: cs.backgroundColor,
      // **A cor vem declarada ou herdada?** *Nao ha API directa; uso a pista do `all`.*
      temPropria: cs.color !== getComputedStyle(n.parentElement || document.body).color
    });
    n = n.parentElement;
    nivel++;
  }
  // **E as regras de CSS que tocam no h1** - *lidas do `document.styleSheets`.*
  out.regrasDoH1 = [];
  try {
    for (var i = 0; i < document.styleSheets.length; i++) {
      var folha = document.styleSheets[i];
      var regras;
      try { regras = folha.cssRules; } catch (e) { continue; }
      for (var j = 0; j < regras.length; j++) {
        var r = regras[j];
        if (!r.selectorText) continue;
        // **So as regras que podem apanhar o h1.**
        if (!/(^|,|\\s)h1(\\s|,|\\.|:|$)/.test(r.selectorText) && r.selectorText.indexOf('h1') < 0) continue;
        if (!r.style || !r.style.color) continue;
        out.regrasDoH1.push({
          folha: (folha.href || '(inline)').split('/').pop().slice(0, 24),
          seletor: r.selectorText.slice(0, 90),
          cor: r.style.color
        });
      }
    }
  } catch (e) { out.regrasDoH1 = ['** ' + String(e).slice(0, 60)]; }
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
    while time.time() - t0 < 90:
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

print("=" * 96)
print("  O TEXTO BRANCO NOS TEMAS CLAROS — quem o pinta?")
print("=" * 96)

for tema in ("hazy", "mint"):
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(6.0)
    print(f"\n  === o tema ** {tema} ** ===")
    print(str(ev(CADEIA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - a lista de regras so ve as folhas ACESSIVEIS: uma folha externa bloqueada escapa")
print("    - e o `temPropria` compara com o pai: um valor igual por coincidencia parece herdado")
ws.close()
