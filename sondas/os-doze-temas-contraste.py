"""OS CONTRASTES NOS `12` TEMAS — porque o defeito depende do tema.

***MEDIDO em 22/10/2026, com o tema `mint` (claro):***

    (12) o cartao da busca ... contraste ** 12.62 **  ok
    (13) o menu .............. contraste ** 14.74 **  ok
    (14) o topo .............. contraste ** 14.03 **  ok

> ***"Os tres sitios que o operador apontou estao LEGIVEIS no `mint` - *e ele
> descreveu «fundo preto com nome preto», que e o OPOSTO."***
>
> ***"Logo: o defeito depende do TEMA. *E medir num tema so foi como o `(8)` me
> escapou - *eu media o `mint` e o defeito era um `#f5f5f5` cravado."***

***Esta sonda percorre os 12 temas, e REPROVA qualquer contraste abaixo de 4.5.***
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

TEMAS = ["dark", "black", "midnight", "soft", "fluent", "galaxy",
         "hazy", "retroblur", "ocean", "wine", "paper", "mint"]

CONTRASTES = """(function(){
  function lum(cor) {
    var m = String(cor).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    var p = m[1].split(',').map(parseFloat);
    if (p.length > 3 && p[3] === 0) return null;
    function c(v){ v = v/255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }
    return 0.2126*c(p[0]) + 0.7152*c(p[1]) + 0.0722*c(p[2]);
  }
  function raz(f, b) {
    var a = lum(f), c = lum(b);
    if (a === null || c === null) return null;
    return Math.round(((Math.max(a,c)+0.05)/(Math.min(a,c)+0.05))*100)/100;
  }
  function fundoReal(e) {
    var n = e;
    while (n) {
      var c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
      n = n.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor;
  }
  function t(sel) {
    var e = document.querySelector(sel);
    if (!e) return null;
    return raz(getComputedStyle(e).color, fundoReal(e));
  }
  return JSON.stringify({
    tema: document.documentElement.getAttribute('data-theme'),
    fonte: getComputedStyle(document.body).color,
    fundo: getComputedStyle(document.body).backgroundColor,
    amostras: {
      '12 cartao': t('.hero-result') ?? t('.album-card') ?? t('.result-card'),
      '12 nome': t('.hero-result h2, .hero-result h3, .album-card strong, .result-card strong'),
      '10 player': t('.now-playing strong, #player-title'),
      '8 dialogo': t('.tema-peca'),
      '8 select': t('#appearance-accent'),
      '14 topo': t('.topbar'),
      'menu': t('#track-context-menu'),
      'fila': t('.queue-panel, #queue-panel, .queue-list'),
      'corpo': t('body'),
      'sidebar': t('.sidebar, .primary-nav a')
    }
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

# **A pesquisa, para o cartao do `(12)` existir, e o dialogo aberto para o `(8)`.**
ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(10)

print("=" * 108)
print("  OS CONTRASTES NOS 12 TEMAS")
print("=" * 108)

roda = 0
falhas = []
for tema in TEMAS:
    roda += 1
    # **Troco o tema pelo `data-theme`, que e o que o CSS le.**
    ev(f"document.documentElement.setAttribute('data-theme', '{tema}')")
    time.sleep(0.35)
    d = ev(CONTRASTES)
    try:
        o = json.loads(d)
    except Exception:
        print(f"  ** {tema}: nao consegui ler")
        continue
    amostras = o.get("amostras") or {}
    partes = []
    for nome, valor in amostras.items():
        if valor is None:
            partes.append(f"{nome}:--")
            continue
        marca = ""
        if valor < 3:
            marca = "**"
            falhas.append((tema, nome, valor))
        elif valor < 4.5:
            marca = "~"
            falhas.append((tema, nome, valor))
        partes.append(f"{nome}:{valor}{marca}")
    claridade = "CLARO" if tema in ("hazy", "paper", "mint") else "escuro"
    print(f"  {tema:10} ({claridade:6}) " + "  ".join(partes))

print()
print("  legenda:  ** = abaixo de 3 (ilegivel)   ~ = abaixo de 4.5 (fraco)   -- = nao medi")
print()
if falhas:
    print(f"  ** {len(falhas)} CONTRASTES REPROVADOS:")
    vistos = set()
    for tema, nome, valor in falhas:
        chave = (nome, valor)
        if chave in vistos:
            continue
        vistos.add(chave)
        n_temas = sum(1 for t, nn, _ in falhas if nn == nome)
        print(f"     {nome:12} = {valor:6}  (em {n_temas} tema(s))")
else:
    print("  ** nenhum contraste reprovado")

# **Devolvo o tema que estava.**
ev("document.documentElement.setAttribute('data-theme', 'mint')")

print()
print("  --- PROVA NEGATIVA ---")
print("    - troquei o `data-theme` a mao: nao passei pelo seletor do app")
print("    - e a razao 4.5 e a do WCAG para texto normal; titulos grandes toleram 3")
ws.close()
