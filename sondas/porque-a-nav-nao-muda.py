"""PORQUE A NAV NAO MUDA DE COR COM O TEMA?

***MEDIDO em 22/10/2026:***

    tema `mint`:  --subtext ** #2c4a43 **   nav = ** rgb(44,74,67) **   (casa)
    attr `dark`:  --subtext ** #b3b3b3 **   nav = ** rgb(44,74,67) **   ** NAO mudou **

> ***"A variavel mudou e o link nao: *logo o `color` dele esta preso em algum
> sitio - *um `style` em linha, ou uma regra com valor proprio."***

***Esta sonda diz-me:***
    1. o `style` em linha do link
    2. **TODAS as regras que casam** com ele, por ordem, e o `color` de cada uma
    3. e o `--subtext` **resolvido no proprio link**
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

PERGUNTA = """(function(){
  var a = document.querySelector('.primary-nav a');
  if (!a) return JSON.stringify({ erro: 'sem link' });
  var out = {
    texto: (a.textContent || '').trim().slice(0, 20),
    styleEmLinha: a.getAttribute('style') || '(nenhum)',
    corDele: getComputedStyle(a).color,
    subtextNoLink: getComputedStyle(a).getPropertyValue('--subtext').trim(),
    subtextNaRaiz: getComputedStyle(document.documentElement).getPropertyValue('--subtext').trim(),
    attr: document.documentElement.getAttribute('data-theme'),
    regras: []
  };
  // **TODAS as regras que casam, com o `color` de cada.**
  for (var i = 0; i < document.styleSheets.length; i++) {
    var ss = document.styleSheets[i];
    var regras;
    try { regras = ss.cssRules; } catch (e) { continue; }
    for (var j = 0; j < regras.length; j++) {
      var r = regras[j];
      if (!r.selectorText) {
        // **Dentro de um @media?**
        if (r.cssRules) {
          for (var k = 0; k < r.cssRules.length; k++) {
            var r2 = r.cssRules[k];
            if (!r2.selectorText) continue;
            try {
              if (a.matches(r2.selectorText) && r2.style.color) {
                out.regras.push({ folha: String(ss.href||'').split('/').slice(-1)[0],
                  media: r.conditionText || '', sel: r2.selectorText.slice(0, 60),
                  color: r2.style.color });
              }
            } catch (e) {}
          }
        }
        continue;
      }
      try {
        if (a.matches(r.selectorText) && r.style.color) {
          out.regras.push({ folha: String(ss.href||'').split('/').slice(-1)[0], media: '',
            sel: r.selectorText.slice(0, 60), color: r.style.color });
        }
      } catch (e) {}
    }
  }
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
cmd("Page.reload", ignoreCache=True)
time.sleep(15)

print("=" * 96)
print("  PORQUE A NAV NAO MUDA DE COR COM O TEMA?")
print("=" * 96)

print("\n  1. no tema que veio (`mint`):")
print(str(ev(PERGUNTA)))

print("\n  2. e depois de trocar para `dark`:")
ev("document.documentElement.setAttribute('data-theme', 'dark')")
time.sleep(0.6)
print(str(ev(PERGUNTA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - listei so as regras com `color` declarado, e nao as herdadas")
print("    - e nao testei o `:hover` nem o `[aria-current]`")
ws.close()
