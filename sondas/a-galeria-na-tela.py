"""A GALERIA — os doze cartoes, medidos na #tema-grade.

***E a medicao anterior procurou `dialog[open]`, e a grade NAO esta la:***
    #tema-grade esta dentro do `#source-dialog` (L719)

> ***"Nao se pergunta «o que esta no dialogo X»: *pergunta-se «quantos cartoes tem
> a grade» — e a grade sabe onde esta."***

***E esta sonda mede os cartoes ONDE ELES ESTAO.***
"""
import base64
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
SAIDA = os.path.join(APP, "sondas", "prints")
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_BOOT = (re.search(r"theme-bootstrap\.js\?v=(\d+)", h) or [None, "?"])[1]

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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
    return (res.get("result") or {}).get("value")


GRADE = """(function(){
  var g = document.getElementById('tema-grade');
  if (!g) return JSON.stringify({erro: 'nao ha #tema-grade'});
  // **A grade esta visivel?** - *um cartao de um dialogo fechado mede 0x0.*
  var gr = g.getBoundingClientRect();
  var pecas = g.querySelectorAll('.tema-peca');
  var out = {
    total: pecas.length,
    grade: Math.round(gr.width) + 'x' + Math.round(gr.height),
    visivel: gr.width > 0,
    dialogo: (function(){
      var e = g;
      while (e && e.tagName !== 'DIALOG') e = e.parentElement;
      return e ? (e.id || '?') + (e.open ? ' [aberto]' : ' [fechado]') : '(sem dialogo)';
    })(),
    temas: []
  };
  for (var i = 0; i < pecas.length; i++) {
    var p = pecas[i], r = p.getBoundingClientRect();
    out.temas.push({
      id: p.dataset.tema || '?',
      texto: (p.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 46),
      w: Math.round(r.width), h: Math.round(r.height)
    });
  }
  return JSON.stringify(out);
})()"""

cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
print(f"  o index.html pede: theme-bootstrap.js?v={V_BOOT}")
cmd("Page.reload", ignoreCache=True)
time.sleep(14)

# =========================================================================
# E LER A GRADE *SEM* ABRIR DIALOGO NENHUM
# =========================================================================
print()
print("  1. a grade, com o dialogo fechado")
d = ev(GRADE)
try:
    o = json.loads(d)
except Exception:
    o = {}
print(f"     total de cartoes .. {o.get('total')}")
print(f"     a grade mede ...... {o.get('grade')}   visivel={o.get('visivel')}")
print(f"     e esta no ......... {o.get('dialogo')}")

# =========================================================================
# E AGORA ABRIR PELO CAMINHO CERTO
# =========================================================================
# **MEDIDO em 22/10/2026, e o primeiro clique foi no botao ERRADO:**
#
#     cliquei em **appearance-preset**  -> a grade continuou com 0 cartoes
#
# > ***"O `#appearance-preset` abre os VISUAIS guardados; a grade dos TEMAS
# > e preenchida pelo botao `#source-settings` (Preferencias)."***
#
# ***E o `app.js` diz isso, na `L6928`:***
#
#     sourceSettings.addEventListener("click", () => {
#       sourceDialog.showModal();
#       montarAGaleriaDeTemas();     <<< A GRADE E PREENCHIDA AQUI
#     });
#
# > ### ***"A minha sonda clicou no botao errado, e concluiu que a grade tinha
# > ### `0` cartoes — *quando ela so e preenchida quando o dialogo certo abre."***
# =========================================================================
print()
print("  2. a abrir pela FONTE SETTINGS (`#source-settings` = «Preferencias»)")
abriu = ev("""(function(){
  var b = document.getElementById('source-settings');
  if (!b) return '** nao ha #source-settings';
  b.click();
  return 'cliquei em #source-settings';
})()""")
print(f"     {abriu}")
time.sleep(3)
d = ev(GRADE)
try:
    o2 = json.loads(d)
except Exception:
    o2 = {}
print(f"     a grade mede ...... {o2.get('grade')}   visivel={o2.get('visivel')}")
print(f"     e esta no ......... {o2.get('dialogo')}")
print(f"     ** cartoes: {o2.get('total')} **")
for t in (o2.get("temas") or []):
    print(f"       {t['id']:11} {t['w']:>4}x{t['h']:<4} \"{t['texto']}\"")

# =========================================================================
# E o PRINT, porque a pergunta final e se PARECE uma galeria
# =========================================================================
if o2.get("visivel"):
    rc = ev("""(function(){
      var g = document.getElementById('tema-grade');
      var r = g.getBoundingClientRect();
      return JSON.stringify([Math.max(0, Math.round(r.x) - 12), Math.max(0, Math.round(r.y) - 12),
                             Math.round(r.width) + 24, Math.round(r.height) + 24]);
    })()""")
    try:
        rr = json.loads(rc)
        s = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=True,
                clip={"x": rr[0], "y": rr[1], "width": rr[2], "height": rr[3], "scale": 1})
        dd = (s.get("result") or {}).get("data") or ""
        if len(dd) > 800:
            p = os.path.join(SAIDA, "x-galeria-doze.png")
            with open(p, "wb") as f:
                f.write(base64.b64decode(dd))
            print(f"\n  PRINT {p}  ({os.path.getsize(p)} bytes)")
        else:
            print(f"\n  ** o capture devolveu {len(dd)} bytes")
    except Exception as e:
        print("  ** " + str(e)[:140])

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a contagem e o texto dos cartoes: nao cliquei em tema nenhum")
print("    - e nao medi se cada tema novo PINTA a tela (so o contraste das variaveis)")
ws.close()
