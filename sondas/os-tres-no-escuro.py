"""O `(12)` `(13)` `(14)` NO TEMA ESCURO — onde o defeito aparece.

***MEDIDO em 22/10/2026, nos 12 temas:*** *o pior contraste foi ** 9.96 **, e nenhum reprovou.*

> ***"Mas o operador DESCREVEU «fundo preto com nome preto», e os prints dele sao
> ESCUROS. *Logo o defeito aparece num tema que eu nao testei, ou num ESTADO que eu
> nao testei."***

***Esta sonda: ***
    1. poe o tema no `dark` (o dos prints)
    2. faz a pesquisa `djonga`
    3. ** e OLHA para o cartao que o operador viu
    4. e mede o menu de contexto ABERTO, com os itens a serio
    5. e a Biblioteca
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
PRINTS = os.path.join(APP, "sondas", "prints")
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

MEDIR = """(function(){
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
  var out = { tema: document.documentElement.getAttribute('data-theme'), itens: [] };

  // **(12) O CARTAO DA BUSCA — todos os textos dele.**
  var hero = document.querySelector('.hero-result');
  if (hero) {
    var r = hero.getBoundingClientRect();
    out.hero = { existe: true, rect: Math.round(r.width) + 'x' + Math.round(r.height),
                 fundoProprio: getComputedStyle(hero).backgroundColor,
                 temImagem: !!hero.querySelector('img') };
    hero.querySelectorAll('*').forEach(function(e, i){
      if (i > 12) return;
      var t = (e.textContent || '').trim();
      if (!t || e.children.length) return;
      var cs = getComputedStyle(e);
      out.itens.push({
        sitio: '(12) hero',
        quem: (e.id || e.className || e.tagName).toString().slice(0, 28),
        texto: t.slice(0, 22),
        cor: cs.color,
        fundo: fundoReal(e),
        razao: raz(cs.color, fundoReal(e))
      });
    });
  } else {
    out.hero = { existe: false };
  }

  // **(13) O MENU DE CONTEXTO — aberto a serio.**
  var menu = document.getElementById('track-context-menu');
  if (menu) {
    out.menu = { existe: true, hidden: menu.hidden,
                 fundo: getComputedStyle(menu).backgroundColor };
  }

  // **(14) A BIBLIOTECA.**
  var nav = document.querySelector('.primary-nav');
  if (nav) {
    var csn = getComputedStyle(nav);
    out.biblioteca = {
      fundo: csn.backgroundColor,
      cor: csn.color,
      itens: []
    };
    nav.querySelectorAll('a, button').forEach(function(e, i){
      if (i > 6) return;
      var cs = getComputedStyle(e);
      out.biblioteca.itens.push({
        quem: (e.textContent || '').trim().slice(0, 16),
        cor: cs.color,
        fundo: fundoReal(e),
        razao: raz(cs.color, fundoReal(e))
      });
    });
  }
  var lib = document.querySelector('.sidebar-library');
  if (lib) {
    var csl = getComputedStyle(lib);
    out.sidebarBiblioteca = { fundo: csl.backgroundColor, cor: csl.color };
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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
    return (res.get("result") or {}).get("value")


def print_de(nome):
    s = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=False)
    d = (s.get("result") or {}).get("data") or ""
    if len(d) > 1000:
        p = os.path.join(PRINTS, nome)
        with open(p, "wb") as f:
            f.write(base64.b64decode(d))
        return f"PRINT {nome} ({os.path.getsize(p)} bytes)"
    return f"** 0 bytes (a janela nao esta a capturar)"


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

# **O tema dos prints: o `dark`.**
ev("document.documentElement.setAttribute('data-theme', 'dark')")
time.sleep(0.5)

ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(11)

print("=" * 100)
print("  OS (12) (13) (14) NO TEMA ESCURO")
print("=" * 100)
d = ev(MEDIR)
try:
    o = json.loads(d)
    print(f"\n  o tema: ** {o.get('tema')} **")
    h2 = o.get("hero") or {}
    print(f"  o cartao: existe={h2.get('existe')}  rect={h2.get('rect')}  "
          f"temImagem={h2.get('temImagem')}  fundoProprio={h2.get('fundoProprio')}")
    print(f"\n  {'sitio':12} {'quem':26} {'texto':22} {'cor':22} {'fundo':22} razao")
    print("  " + "-" * 96)
    for it in o.get("itens", []):
        r = it.get("razao")
        aviso = "  ** ILEGIVEL" if (r is not None and r < 3) else ("  (fraco)" if (r is not None and r < 4.5) else "")
        print(f"  {it['sitio']:12} {it['quem']:26} {it['texto']:22} {str(it['cor']):22} "
              f"{str(it['fundo']):22} {str(r):>6}{aviso}")
    print()
    print("  e o menu: " + json.dumps(o.get("menu")))
    print("  e a biblioteca: " + json.dumps(o.get("biblioteca"), ensure_ascii=False)[:300])
    print("  e a sidebar: " + json.dumps(o.get("sidebarBiblioteca")))
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:1200])

print()
print("  " + print_de("z-busca-no-escuro.png"))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so o tema `dark`, na tela da pesquisa")
print("    - e o menu de contexto ficou FECHADO nesta medicao")
ws.close()
