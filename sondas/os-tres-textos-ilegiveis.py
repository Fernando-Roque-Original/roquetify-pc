"""OS `(12)` `(13)` `(14)` — o texto sobre fundos fixos, em TRES sitios.

***As palavras do operador:***

    (12) "black background + black name no cartao de busca `djonga`"
    (13) "menu de contexto ilegivel"
    (14) "cabecalho da Biblioteca azul com texto preto"

***E a sonda que provou o `(8)` serve para os tres:***
    *subir o DOM no a no, e ver QUEM declara a cor e QUEM declara o fundo.*

> ***"A regra, provada ha uma ronda: *quem tem fundo do tema tem de ter texto
> do tema. *O par partido ao meio e o defeito."***

***Esta sonda mede, em cada um dos tres sitios:***
    - a cor do texto, e o fundo
    - ** e a CADEIA: quem declara cada um
    - e a RAZAO DE CONTRASTE, que diz se se le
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

MEDIR = """(function(){
  function luminancia(cor) {
    var m = String(cor).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    var p = m[1].split(',').map(function(x){ return parseFloat(x); });
    if (p.length > 3 && p[3] === 0) return null;
    function canal(v){ v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * canal(p[0]) + 0.7152 * canal(p[1]) + 0.0722 * canal(p[2]);
  }
  function contraste(frente, fundo) {
    var a = luminancia(frente), b = luminancia(fundo);
    if (a === null || b === null) return null;
    var maior = Math.max(a, b), menor = Math.min(a, b);
    return Math.round(((maior + 0.05) / (menor + 0.05)) * 100) / 100;
  }
  // **Sobe ate achar um fundo que nao seja transparente.**
  function fundoReal(e) {
    var n = e;
    while (n) {
      var c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return { cor: c, quem: (n.id || n.className || n.tagName).toString().slice(0, 26) };
      n = n.parentElement;
    }
    var b = getComputedStyle(document.body).backgroundColor;
    return { cor: b, quem: 'body' };
  }
  function ficha(sel, nome) {
    var e = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!e) return { nome: nome, existe: false };
    var cs = getComputedStyle(e);
    var f = fundoReal(e);
    return {
      nome: nome, existe: true,
      quem: (e.id || e.className || e.tagName).toString().slice(0, 30),
      cor: cs.color,
      fundoDoPai: f.cor, quemTemOFundo: f.quem,
      contraste: contraste(cs.color, f.cor),
      fonte: cs.fontSize, peso: cs.fontWeight
    };
  }
  var out = { sitios: [] };
  // **(12) O cartao da busca**
  out.sitios.push(ficha('.hero-result', '(12) o cartao da busca'));
  out.sitios.push(ficha('.hero-result h2, .hero-result h3, .hero-result strong', '(12) o NOME'));
  out.sitios.push(ficha('.hero-result p, .hero-result span', '(12) o subtitulo'));
  // **(13) O menu de contexto**
  var menu = document.getElementById('track-context-menu');
  if (menu) menu.hidden = false;
  out.sitios.push(ficha('#track-context-menu', '(13) o menu'));
  out.sitios.push(ficha('#track-context-menu button', '(13) um item do menu'));
  if (menu) menu.hidden = true;
  // **(14) A Biblioteca**
  out.sitios.push(ficha('.topbar', '(14) o topo'));
  out.sitios.push(ficha('.topbar h1, .topbar h2, .route-title', '(14) o titulo'));
  // **E o tema, para eu saber qual e o par certo.**
  var cs = getComputedStyle(document.documentElement);
  out.tema = document.documentElement.getAttribute('data-theme');
  out.variaveis = {
    '--text': cs.getPropertyValue('--text').trim(),
    '--raised': cs.getPropertyValue('--raised').trim(),
    '--base': cs.getPropertyValue('--base').trim()
  };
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

# **Faco uma pesquisa, para o cartao do `(12)` existir.**
ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(12)

print("=" * 100)
print("  OS (12) (13) (14) — O TEXTO SOBRE FUNDOS FIXOS")
print("=" * 100)
d = ev(MEDIR)
try:
    o = json.loads(d)
    print(f"\n  o tema activo: ** {o.get('tema')} **   e as variaveis: {o.get('variaveis')}")
    print(f"\n  {'sitio':28} {'cor do texto':20} {'fundo':22} {'quem tem':22} contraste")
    print("  " + "-" * 96)
    for s in o.get("sitios", []):
        if not s.get("existe"):
            print(f"  {s['nome']:28} ** nao existe")
            continue
        c = s.get("contraste")
        aviso = ""
        if c is not None:
            aviso = "  ** ILEGIVEL" if c < 3 else ("  (fraco)" if c < 4.5 else "  ok")
        print(f"  {s['nome']:28} {str(s['cor']):20} {str(s['fundoDoPai']):22} "
              f"{str(s['quemTemOFundo']):22} {str(c):>6}{aviso}")
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:1200])

print()
print("  --- PROVA NEGATIVA ---")
print("    - a razao de contraste e a do WCAG, mas o alvo aqui e 4.5 (texto normal)")
print("    - e medi so tres sitios: os outros do `(12)(13)(14)` podem diferir")
ws.close()
