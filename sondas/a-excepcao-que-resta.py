"""A excepcao que RESTA — *e o titulo estranho `Biblioteca —” Roquetify`.*

=============================================================================
DUAS PISTAS QUE A ULTIMA MEDICAO DEU
=============================================================================
***1. A contagem caiu de `2` para `1`*** — *a correccao da `L3041` fechou uma.*

***2. E o titulo das paginas tem um `”` colado ao travessao:***

    titulo="Biblioteca —**”** Roquetify"
    titulo="Recentes —**”** Roquetify"
    titulo="Roquetify —**”** musica publica, do seu jeito"

> ### ***"E `—”` NAO e o que o `index.html` escreve — *o certo seria ` — `."***

=============================================================================
E AS DUAS PODEM SER A MESMA COISA
=============================================================================
***Se houver um sitio que faz `document.title = ... .toLocaleDateString()`, *o
`RangeError` e o titulo estranho explicam-se juntos.***

***Esta sonda:***
   1. apanha a excepcao **com stack**, *pondo o gancho ANTES de a pagina arrancar*
   2. le o `document.title` e compara-o com o que o `index.html` diz
   3. procura no `app.js` quem escreve o `document.title`
"""
import json
import os
import re
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A EXCECAO QUE RESTA — e o titulo `—”`", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. NO FICHEIRO — *quem escreve o `document.title`*
# ===========================================================================
print("\n  === 1. quem escreve o `document.title` ===", flush=True)
for nome in ("src/app.js", "index.html"):
    caminho = os.path.join(APP, nome)
    if not os.path.exists(caminho):
        continue
    fonte = open(caminho, encoding="utf-8", errors="replace").read()
    for i, linha in enumerate(fonte.split("\n"), 1):
        if re.search(r"document\.title|<title>", linha):
            print(f"    {nome}:{i}  {linha.strip()[:80]}", flush=True)

# ===========================================================================
# 2. E NO NAVEGADOR — *o stack da excepcao, apanhado ANTES do arranque*
# ===========================================================================
print("\n  === 2. e no navegador ===", flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('about:blank', safe='')}"
try:
    req = urllib.request.Request(abrir, method="PUT")
    nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
except Exception as e:
    print(f"\n  ** nao consegui abrir a aba: {str(e)[:90]} **", flush=True)
    raise SystemExit(1)

alvo_id = nova.get("id")
ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
c = {"n": 0}
resp = {}
eventos = []


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m
        else:
            eventos.append(m)


threading.Thread(target=ler, daemon=True).start()


def cmd(met, **p):
    c["n"] += 1
    i = c["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 60
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        return "** " + str((e2.get("exception") or {}).get("description", ""))[:110]
    v = (res.get("result") or {}).get("value")
    return "** NONE" if v is None else v


cmd("Runtime.enable")
cmd("Page.enable")
cmd("Log.enable")

# ===========================================================================
# 3. O GANCHO — *posto ANTES de a pagina arrancar*
# ===========================================================================
# ***O ponto: *a excepcao acontece **ao carregar** — *logo o gancho tem de estar
# la **antes** do primeiro script da app.***
#
# > ### ***"E o `Page.addScriptToEvaluateOnNewDocument` corre exactamente nesse
# > ### momento: *antes de qualquer script da pagina."***
# ===========================================================================
GANCHO = r"""
(function(){
  window.__asExcepcoes = [];
  var nomes = ['toLocaleDateString','toLocaleTimeString','toLocaleString','toISOString','format'];
  // **O `Date.prototype`** - *onde o `RangeError: Invalid time value` nasce.*
  ['toLocaleDateString','toLocaleTimeString','toLocaleString','toISOString'].forEach(function(nome){
    var orig = Date.prototype[nome];
    Date.prototype[nome] = function(){
      try { return orig.apply(this, arguments); }
      catch (e) {
        window.__asExcepcoes.push({ onde: 'Date.' + nome, valor: String(this),
                                    tempo: String(this.getTime()), msg: String(e && e.message) });
        throw e;
      }
    };
  });
  // **E o `Intl.DateTimeFormat().format`** - *o outro que lanca.*
  if (window.Intl && Intl.DateTimeFormat) {
    var origFmt = Intl.DateTimeFormat.prototype.format;
    Intl.DateTimeFormat.prototype.format = function(d){
      try { return origFmt.call(this, d); }
      catch (e) {
        window.__asExcepcoes.push({ onde: 'Intl.format', valor: String(d),
                                    tempo: (d && d.getTime) ? String(d.getTime()) : '?',
                                    msg: String(e && e.message) });
        throw e;
      }
    };
  }
  // **E a excepcao global** - *com o stack.*
  window.addEventListener('error', function(ev){
    window.__asExcepcoes.push({ onde: 'window.onerror', msg: String(ev.message),
                                em: String(ev.filename).split('/').pop() + ':' + ev.lineno });
  });
  return 'posto';
})()
"""
cmd("Page.addScriptToEvaluateOnNewDocument", source=GANCHO)
cmd("Page.navigate", url="http://127.0.0.1:4173/#/library")
time.sleep(7)

print(f"    a pagina ......... ** {ev('document.readyState')} **", flush=True)
print(f"    o `document.title` ** {ev('document.title')} **", flush=True)
print(f"\n    e as excepcoes apanhadas pelo gancho:", flush=True)
r = ev("JSON.stringify(window.__asExcepcoes || 'o gancho nao sobreviveu')")
if r and r.startswith("["):
    lista = json.loads(r)
    if not lista:
        print("      ** nenhuma ** — *e o gancho chegou a correr*", flush=True)
    for item in lista:
        print(f"      ** {item.get('onde')} **  valor={item.get('valor')}  "
              f"tempo={item.get('tempo')}", flush=True)
        print(f"         msg: {item.get('msg')}", flush=True)
        if item.get("em"):
            print(f"         em:  {item['em']}", flush=True)
else:
    print(f"      {r}", flush=True)

# **E o que o `Log` do CDP diz** - *a fonte independente.*
print(f"\n    e o `Log` do CDP, sem filtro:", flush=True)
n = 0
for e in eventos:
    if e.get("method") == "Log.entryAdded":
        ent = (e.get("params") or {}).get("entry") or {}
        if ent.get("level") == "error":
            n += 1
            print(f"      ** {str(ent.get('text'))[:80]} **", flush=True)
            print(f"         em {ent.get('url')} linha {ent.get('lineNumber')}", flush=True)
if not n:
    print("      (nenhum erro no `Log`)", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o gancho envolve `Date` e `Intl`: *se a excepcao vier de `new Date(x)`", flush=True)
print("      e nao de um metodo, ela passa ao lado*", flush=True)
print("    - e o perfil esta VAZIO: o que depende do historico dele nao acontece aqui", flush=True)
