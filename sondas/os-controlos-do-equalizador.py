"""O `(5)` — O EQUALIZADOR NA VITRINE. *Controlo a controlo.*

***As palavras dele:***
    "verifique as coisas do equalizador ma vitrine"

***E o que eu ja sei:*** *eu fiz o anel DESENHAR-SE (tinta 5642, desvio 0,0).*
***Mas nao verifiquei se os CONTROLES mudam o desenho.***

***Os quatro, medidos em 22/10:***
    `#vtr-visual-ligar` ......... liga/desliga
    `#vtr-visual-estilo` ........ cicla o estilo
    `#vtr-visual-forma` ......... cicla a forma
    `#vtr-visual-sensibilidade` . a sensibilidade

> ***"Um controlo que nao muda NADA e um controlo quebrado - *e e isso que eu
> vou medir: *clico em cada um, e vejo se o canvas MUDA."***

***Esta sonda:***
    1. abre a vitrine com som a tocar
    2. tira uma IMPRESSAO DIGITAL do canvas
    3. clica em cada controlo, uma vez
    4. ** diz se a impressao MUDOU **
"""
import hashlib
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

# **A impressao digital do canvas** - *o que a tela mostra, resumido num numero.*
IMPRESSAO = """(function(){
  var c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 2) return '(sem canvas)';
  var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  // **A soma das tintas, e o numero de pixels pintados.**
  var soma = 0, pintados = 0, maxAlfa = 0;
  for (var i = 3; i < d.length; i += 4) {
    if (d[i] > 8) { pintados++; soma += d[i]; if (d[i] > maxAlfa) maxAlfa = d[i]; }
  }
  return JSON.stringify({ pintados: pintados, soma: soma, maxAlfa: maxAlfa,
                          canvas: c.width + 'x' + c.height,
                          display: getComputedStyle(c).display });
})()"""

ESTADO = """JSON.stringify((function(){
  var ids = ['vtr-visual-ligar','vtr-visual-estilo','vtr-visual-forma','vtr-visual-sensibilidade'];
  var out = {};
  ids.forEach(function(id){
    var b = document.getElementById(id);
    if (!b) { out[id] = '(nao existe)'; return; }
    out[id] = { texto: (b.textContent||'').trim().slice(0, 26),
                title: (b.getAttribute('title')||'').slice(0,50),
                aria: b.getAttribute('aria-label'),
                pressed: b.getAttribute('aria-pressed'),
                disabled: b.disabled,
                visivel: b.offsetParent !== null,
                value: b.value !== undefined ? b.value : '(sem value)',
                rect: Math.round(b.getBoundingClientRect().width)+'x'+Math.round(b.getBoundingClientRect().height) };
  });
  return { controlos: out, visualizador: document.body.dataset.visualizador || '(sem)' };
})())"""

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
    while time.time() - t0 < 60:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:110])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


def impressao():
    v = ev(IMPRESSAO)
    if isinstance(v, str) and v.startswith("{"):
        return json.loads(v)
    return {"erro": v}


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(9)

# **Som a tocar, e a vitrine aberta, com o disco redondo.**
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(5)
ev("(function(){ if (document.getElementById('vitrine').hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(1.5)
print("\n  o disco: " + str(ev("""JSON.stringify((function(){
  var b = document.getElementById('vtr-disco');
  for (var i = 0; i < 4 && document.body.dataset.disco !== 'redondo'; i++) b.click();
  return document.body.dataset.disco;
})())""")), flush=True)
time.sleep(3)

print("=" * 100, flush=True)
print("  O `(5)` — OS CONTROLES DO EQUALIZADOR, um a um", flush=True)
print("=" * 100, flush=True)

print("\n  1. o estado dos quatro controlos:", flush=True)
print(str(ev(ESTADO)), flush=True)

base = impressao()
print(f"\n  2. a impressao de PARTIDA: {base}", flush=True)

# **E clico em cada um, um a um, com espera e nova impressao.**
for ctrl in ("vtr-visual-estilo", "vtr-visual-forma", "vtr-visual-sensibilidade"):
    print(f"\n  3. clico no `#{ctrl}`:", flush=True)
    antes = impressao()
    texto = ev(f"""(function(){{
      var b = document.getElementById('{ctrl}');
      if (!b) return '(nao existe)';
      if (b.disabled) return '** DISABLED';
      var t = (b.textContent||'').trim();
      b.click();
      return 'cliquei (era: ' + t + ')';
    }})()""")
    print(f"     {texto}", flush=True)
    time.sleep(2.5)
    depois = impressao()
    mudou = antes.get("pintados") != depois.get("pintados") or antes.get("soma") != depois.get("soma")
    print(f"     antes:  pintados={antes.get('pintados')} soma={antes.get('soma')}", flush=True)
    print(f"     depois: pintados={depois.get('pintados')} soma={depois.get('soma')}", flush=True)
    print(f"     ** mudou o desenho? {'SIM' if mudou else '** NAO **'} **", flush=True)
    print(f"     e o texto agora: " + str(ev(f"""(function(){{
      var b = document.getElementById('{ctrl}'); return (b.textContent||'').trim().slice(0,30);
    }})()""")), flush=True)

# **E o `estilo` e a `forma` completam um ciclo?**
print("\n  4. e o CICLO de cada um (clico 4 vezes, e vejo se volta ao inicio):", flush=True)
for ctrl in ("vtr-visual-estilo", "vtr-visual-forma", "vtr-visual-sensibilidade"):
    valores = []
    for _ in range(4):
        v = ev(f"""(function(){{
          var b = document.getElementById('{ctrl}');
          var t = (b.textContent||'').trim().slice(0,24);
          b.click();
          return t;
        }})()""")
        valores.append(v)
        time.sleep(1.2)
    print(f"     {ctrl}: {valores}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a 'impressao' e a SOMA dos alfas: dois desenhos diferentes podem dar a mesma soma", flush=True)
print("    - e o canvas so muda se a musica ESTIVER a tocar", flush=True)
ws.close()
