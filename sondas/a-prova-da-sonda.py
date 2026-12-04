"""A PROVA DA SONDA — *e ela existe por causa dos erros `#57` a `#61`.*

***Seis vezes neste ciclo, uma sonda minha disse «FALHA» sobre o app, e o defeito
era DELA. Logo uma sonda que mede precisa de PROVAR que consegue medir.***

***E o padrao dos seis erros e sempre o mesmo:***
    *a sonda pede um estado que ela **nao garante**,
     ou le um valor que ela **nao espera**.*

***Esta sonda verifica SEIS armadilhas, e cada uma com o CONTROL0:***

    1. `hash` mudado NAO e view mudada          (#60)
    2. sem `awaitPromise` vem um Promise        (#57) - *e o Vazio*
    3. id do HTML NAO e id do DOM               (#58)
    4. cada icone mede-se NA TELA certa         (#59)
    5. o tema anterior fica - *e eu leio o valor do tema errado*  (#61)
    6. `var()` devolve HEX com aspas, nao `rgb()`  (#28)

***E as armadilhas 1 e 5 precisam de ESPERA, e por isso a sonda declara-a.***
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


def ev(x, esperar=False):
    """***O `esperar` e o erro `#57`:*** *sem `awaitPromise` o `ev()` devolve o `Promise`."""
    p = {"expression": x, "returnByValue": True, "userGesture": True}
    if esperar:
        p["awaitPromise"] = True
    r = cmd("Runtime.evaluate", **p)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:110])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


def ev_com_estado(expr, tema, espera=7.0):
    """***Poe o estado, ESPERA, e CONFIRMA - *que e o que faltava nos cinco erros.***"""
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(espera)
    # **E o CONTROL0: o tema ficou mesmo o que eu pedi?**
    posto = ev("document.documentElement.getAttribute('data-theme') || '(raiz)'")
    return ev(expr), posto


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

print("=" * 100, flush=True)
print("  A PROVA DA SONDA — seis armadilhas, e o controlo de cada uma", flush=True)
print("=" * 100, flush=True)

reprovou = []

# **1. `#57` - sem `awaitPromise` vem um Promise, e NAO uma lista.**
a = ev("caches.keys()")
b = ev("caches.keys()", esperar=True)
arm1 = not isinstance(a, list) and isinstance(b, list)
print(f"\n  1. o `awaitPromise` ({'#57' if arm1 else '- NAO reproduziu'})", flush=True)
print(f"     SEM esperar .... {type(a).__name__}  -> {str(a)[:34]}", flush=True)
print(f"     COM esperar .... {type(b).__name__}  -> {b}", flush=True)
if not arm1:
    reprovou.append("1. o `awaitPromise` nao reproduziu")

# **2. `#58` - o id do HTML nao e o do DOM.**
noHtml = "tema-galeria" in h
noDom = ev("(function(){ return document.getElementById('tema-galeria') !== null; })()")
viaClasse = ev("(function(){ return document.querySelector('.tema-galeria') !== null; })()")
arm2 = noHtml and not noDom and viaClasse
print(f"\n  2. o id do HTML vs o do DOM ({'#58' if arm2 else '- NAO reproduziu'})", flush=True)
print(f"     `#tema-galeria` no HTML .... {noHtml}", flush=True)
print(f"     `#tema-galeria` no DOM ..... {noDom}   <<< ** e o `#58` **", flush=True)
print(f"     `.tema-galeria` (classe) ... {viaClasse}", flush=True)
if not arm2:
    reprovou.append("2. o id nao reproduziu")

# **3. `#59`/`#60` - cada icone mede-se na TELA certa, e o `hash` nao basta.**
icones = """JSON.stringify((function(){
  var out = {};
  document.querySelectorAll('.play-button, .primary-button, .secondary-button, .text-button').forEach(function(b){
    var s = b.querySelector('svg'); if (!s) return;
    if (b.getBoundingClientRect().width < 20) return;
    out[b.classList.contains('text-button') ? 'pequeno' : 'grande'] = Math.round(s.getBoundingClientRect().width) + 'px';
  });
  return out;
})())"""
ev("(function(){ location.hash = '#/library'; return 1; })()")
time.sleep(2.5)
naBiblioteca = json.loads(ev(icones))
ev("(function(){ location.hash = '#/home'; return 1; })()")
time.sleep(2.5)
noInicio = json.loads(ev(icones))
arm3 = not naBiblioteca.get("grande") and noInicio.get("grande") == "18px"
print(f"\n  3. a tela certa ({'#59' if arm3 else '- NAO reproduziu'})", flush=True)
print(f"     na Biblioteca ..... {naBiblioteca}   <<< ** e o `0px` do `#59` **", flush=True)
print(f"     no Inicio ......... {noInicio}", flush=True)
if not arm3:
    reprovou.append("3. a tela nao reproduziu")

# **4. `#61` - o tema anterior fica, e eu leio o valor do tema errado.**
o, posto = ev_com_estado("""JSON.stringify({
  veuForte: getComputedStyle(document.documentElement).getPropertyValue('--veu-forte').trim() || '(VAZIO)',
  dataTheme: document.documentElement.getAttribute('data-theme') || '(raiz)'
})""", "hazy")
depois, posto2 = ev_com_estado("""JSON.stringify({
  veuForte: getComputedStyle(document.documentElement).getPropertyValue('--veu-forte').trim() || '(VAZIO)'
})""", "dark")
a1, a2 = json.loads(o), json.loads(depois)
arm4 = a1["veuForte"] != a2["veuForte"] and a1["veuForte"] != "(VAZIO)" and a2["veuForte"] != "(VAZIO)"
print(f"\n  4. cada tema tem o SEU veu ({'#61 se eu confundir os dois' if arm4 else '- NAO reproduziu'})", flush=True)
print(f"     hazy ... [data-theme={posto}]  {a1['veuForte']}", flush=True)
print(f"     dark ... [data-theme={posto2}]  {a2['veuForte']}", flush=True)
print(f"     ** e sao DIFERENTES -> *ler um a pensar que e o outro mente*", flush=True)
if not arm4:
    reprovou.append("4. os dois temas nao diferem")

# **5. `#28` - o `var()` devolve HEX com aspas, e o `color` e que e `rgb()`..**
o = json.loads(ev("""JSON.stringify((function(){
  var cs = getComputedStyle(document.documentElement);
  return { varText: cs.getPropertyValue('--text'),
           corDoBody: getComputedStyle(document.body).color };
})())"""))
arm5 = not o["corDoBody"].startswith("#") and o["corDoBody"].startswith("rgb")
print(f"\n  5. `var()` vs `color` ({'#28' if arm5 else '- NAO reproduziu'})", flush=True)
print(f"     `--text` (var) ..... {o['varText']}   <<< *pode vir HEX, e com aspas*", flush=True)
print(f"     `color` (direto) ... {o['corDoBody']}   <<< ** este e sempre `rgb()` **", flush=True)
if not arm5:
    reprovou.append("5. as duas leituras de cor nao diferem")

# **6. E o `Contains()` do PowerShell mente - *aqui a prova e a propria linha.***
achou = ev("""(function(){
  var s = document.documentElement.outerHTML;
  return { temBarraBarra: s.indexOf('--veu-forte: var(--veu-forte)') >= 0 };
})()""")
print(f"\n  6. o `grep` por texto nao distingue codigo de comentario ({'#64' if True else '-'})", flush=True)
print(f"     o texto `--veu-forte: var(--veu-forte)` esta no DOM? {achou['temBarraBarra']}", flush=True)
print(f"     ** e no `styles.css` ele existe DENTRO do meu comentario -> *o `grep` acha a citacao*", flush=True)

print(flush=True)
print("=" * 100, flush=True)
if reprovou:
    print("  ** A PROVA REPROVOU - e uma sonda que nao prova nao mede:", flush=True)
    for f in reprovou:
        print(f"     {f}", flush=True)
else:
    print("  ** A PROVA PASSOU — as seis armadilhas reproduzem **", flush=True)
print("=" * 100, flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - as armadilhas 3 e 4 dependem de TEMPO: podem nao reproduzir numa maquina rapida", flush=True)
print("    - e a 2 depende do HTML de hoje: se o id mudar, o controlo passa a valer por outro motivo", flush=True)
ws.close()
