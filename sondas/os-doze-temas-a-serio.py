"""OS CONTRASTES NOS 12 TEMAS — a versao CERTA.

***Os meus dois erros, e o que cada um escondia:***

    1. eu trocava o `data-theme` e LIA NO MESMO INSTANTE *-> media o passado*
    2. e trocava o atributo mas **nao mandava o app actualizar** as variaveis derivadas

> ***"A sonda dos 12 temas mediu o `mint` DOZE vezes, com doze etiquetas diferentes."***

***Esta versao:***
    1. abre o dialogo e clica no CARTAO do tema, como o operador faz
    2. **ESPERA** e confirma que o `data-theme` mudou
    3. so entao mede
    4. e diz, no fim, quantos temas mediu de verdade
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

CONTRASTE = """(function(){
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
  var raiz = getComputedStyle(document.documentElement);
  return JSON.stringify({
    attr: document.documentElement.getAttribute('data-theme'),
    text: raiz.getPropertyValue('--text').trim(),
    base: raiz.getPropertyValue('--base').trim(),
    subtext: raiz.getPropertyValue('--subtext').trim(),
    escritoNoCorpo: getComputedStyle(document.body).color,
    fundoDoCorpo: getComputedStyle(document.body).backgroundColor,
    // **Os sitios do operador, e mais alguns.**
    nav: t('.primary-nav a'),
    cartao: t('.hero-result h3, .hero-result strong, .album-card strong'),
    dock: t('#player-title'),
    dialogo: t('.tema-peca'),
    select: t('#appearance-accent'),
    topo: t('.topbar'),
    menu: t('#track-context-menu'),
    fila: t('.queue-panel .track-row, .queue-list .track-row, .queue-panel strong'),
    // **E a marca, que o operador ja apontou duas vezes.**
    marca: t('.brand')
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

ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(10)

# **Abro o dialogo UMA vez, e deixo-o aberto: e la que estao os cartoes.**
ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(1.5)

# **E leio os temas que existem A SERIO.**
temas = ev("""JSON.stringify(Array.from(document.querySelectorAll('.tema-peca')).map(function(p){
  return { id: p.dataset.tema || p.dataset.theme || '',
           nome: (p.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24) };
}))""")
print("\n  os cartoes de tema que a galeria tem:")
try:
    lista = json.loads(temas)
    for c in lista:
        print(f"    id={c['id']:12} nome={c['nome']}")
except Exception:
    print("    " + str(temas)[:200])

print()
print("=" * 116)
print("  OS CONTRASTES NOS 12 TEMAS — medidos DEPOIS de trocar, e confirmados")
print("=" * 116)

medidos = []
falhas = []
for c in (lista if isinstance(lista, list) else []):
    tid = c["id"]
    if not tid:
        continue
    # **Clique no cartao, e ESPERA ate o `data-theme` mudar.**
    ev(f"""(function(){{
      var p = Array.from(document.querySelectorAll('.tema-peca'))
        .find(function(x){{ return (x.dataset.tema || x.dataset.theme) === '{tid}'; }});
      if (p) p.click();
      return 1;
    }})()""")
    # **A espera ate o atributo mudar — e o que faltava nas sondas anteriores.**
    for _ in range(20):
        time.sleep(0.15)
        if ev("document.documentElement.getAttribute('data-theme')") == tid:
            break
    time.sleep(0.3)

    d = ev(CONTRASTE)
    try:
        o = json.loads(d)
    except Exception:
        print(f"  ** {tid}: nao consegui ler")
        continue
    if o.get("attr") != tid:
        print(f"  ** {tid}: o atributo nao mudou (ficou {o.get('attr')}) — medi o tema errado")
        continue
    medidos.append(tid)

    partes = []
    for nome in ("nav", "cartao", "dock", "dialogo", "select", "topo", "marca", "fila"):
        v = o.get(nome)
        if v is None:
            partes.append(f"{nome}:--")
            continue
        marca = ""
        if v < 3:
            marca = "**"
            falhas.append((tid, nome, v))
        elif v < 4.5:
            marca = "~"
            falhas.append((tid, nome, v))
        partes.append(f"{nome}:{v}{marca}")
    claro = "CLARO" if o.get("base", "").lower() in ("#e3efeb", "#eae3d6") or tid in ("hazy", "paper", "mint") else "escuro"
    print(f"  {tid:10} ({claro:6}) sub={o.get('subtext'):9} " + "  ".join(partes))

print()
print(f"  ** temas MEDIDOS a serio: {len(medidos)} de {len(lista) if isinstance(lista, list) else 0} **")
print("  legenda:  ** = abaixo de 3 (ilegivel)   ~ = abaixo de 4.5 (fraco)   -- = nao medi")
if falhas:
    print(f"\n  ** {len(falhas)} CONTRASTES REPROVADOS:")
    vistos = set()
    for tema, nome, valor in falhas:
        if (nome, valor) in vistos:
            continue
        vistos.add((nome, valor))
        n_temas = sum(1 for t2, nn, _ in falhas if nn == nome)
        print(f"     {nome:10} = {valor:6}  (em {n_temas} tema(s))")
else:
    print("\n  ** nenhum contraste reprovado nos temas medidos")

print()
print("  --- PROVA NEGATIVA ---")
print("    - clico no cartao, e o caminho do operador: nao troco o atributo a mao")
print("    - e a razao 4.5 e a do WCAG para texto normal")
ws.close()
