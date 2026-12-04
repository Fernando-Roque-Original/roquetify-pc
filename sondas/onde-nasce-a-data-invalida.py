"""O `RangeError: Invalid time value` — *onde, exactamente?*

=============================================================================
O QUE A SONDA DE CARREGAMENTO JA DIZ
=============================================================================
> ### ***"** 2 EXCECAO(OES) ao carregar: RangeError: Invalid time value **"***

***E o cofre ja nomeia a familia:***

> ### ***"o defeito medido no navegador — `RangeError: Invalid time value` — nao veio
> ### do que o app grava hoje. Veio de algo que ele LEU e nao conferiu."***

***E o `recordPlayback` grava `playedAt: Date.now()` — *um numero.***

***Logo ha um sitio que faz `new Date(algo)` *sem conferir* — *e o `algo` e `undefined`
ou uma string que o `Date` nao aceita.*

=============================================================================
COMO — *sem adivinhar*
=============================================================================
***Esta sonda instala um `Error.prepareStackTrace` e um gancho no `Date`, *para
apanhar o **stack** da excepcao.***

> ***"E a pergunta certa nao e «qual e a mensagem» — *e «qual e a **linha**»."***

***E ela tambem procura no `app.js` os sitios que constroem datas — *para eu ver
quais NAO tem guarda.***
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
print("  O `RangeError: Invalid time value` — ONDE ELE ACONTECE", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. PRIMEIRO, NO FICHEIRO — *os sitios que constroem datas*
# ===========================================================================
print("\n  === 1. os sitios que constroem datas, no `app.js` ===", flush=True)
fonte = open(os.path.join(APP, "src", "app.js"), encoding="utf-8", errors="replace").read()
linhas = fonte.split("\n")
n = 0
for i, linha in enumerate(linhas, 1):
    if re.search(r"new Date\(|toISOString|toLocaleDate|toLocaleTime|Intl\.DateTimeFormat", linha):
        # **E digo se ha uma guarda na mesma linha ou nas 3 acima.**
        volta = "\n".join(linhas[max(0, i - 4):i])
        guarda = bool(re.search(r"Number\.isFinite|isNaN|Number\.isInteger|\?\?|\|\||try\b", volta))
        n += 1
        marca = "  protegido" if guarda else "** SEM guarda visivel **"
        print(f"    L{i:<5} {linha.strip()[:74]}", flush=True)
        print(f"           {marca}", flush=True)
print(f"    ** {n} sitio(s) **", flush=True)

# ===========================================================================
# 2. E no NAVEGADOR — *o stack da excepcao*
# ===========================================================================
print("\n  === 2. e no navegador, o stack ===", flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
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
# **E o `Log` apanha as excepcoes que o `Runtime` nao conta como nossas.**
cmd("Log.enable")

# ===========================================================================
# 3. E RE-CARREGO com o gancho posto — *para apanhar o stack no acto*
# ===========================================================================
# ***O ponto: *a excepcao acontece **ao carregar** — *logo tenho de estar a ouvir
# ANTES de a pagina arrancar.***
GANCHO = """
(function(){
  if (window.__aPanharDatas) return 'ja posto';
  window.__aPanharDatas = [];
  // **Apanha o `toLocaleDateString` e companhia** - *que e onde o `RangeError` nasce.*
  var nomes = ['toLocaleDateString','toLocaleTimeString','toLocaleString','toISOString'];
  nomes.forEach(function(nome){
    var orig = Date.prototype[nome];
    Date.prototype[nome] = function(){
      try { return orig.apply(this, arguments); }
      catch (e) {
        window.__aPanharDatas.push({
          metodo: nome, valor: String(this), valido: String(this.getTime()),
          stack: (new Error('x')).stack.split('\\n').slice(1, 5).join(' | ')
        });
        throw e;
      }
    };
  });
  // **E o construtor `new Date(x)` com `x` invalido.** - *nao lanca, da `Invalid Date`.*
  return 'posto';
})()
"""
print(f"    o gancho: ** {ev(GANCHO)} **", flush=True)

# **Recarrego com o gancho ja posto** - *e o `Page.addScriptToEvaluateOnNewDocument`
# e a forma certa: *ele corre ANTES de qualquer script da pagina.*
cmd("Page.addScriptToEvaluateOnNewDocument", source=GANCHO)
cmd("Page.reload", ignoreCache=True)
time.sleep(6)

print(f"\n    e depois de recarregar, as datas invalidas apanhadas:", flush=True)
APANHADAS = ev("JSON.stringify(window.__aPanharDatas || 'o gancho nao sobreviveu')")
print(f"      {APANHADAS}", flush=True)

# **E os eventos de `Log`** - *que trazem a excepcao com a linha.*
print(f"\n    e as excepcoes do `Log`, com a linha:", flush=True)
achou = 0
for e in eventos:
    if e.get("method") in ("Log.entryAdded", "Runtime.exceptionThrown"):
        p = e.get("params") or {}
        entrada = p.get("entry") or {}
        det = p.get("exceptionDetails") or {}
        texto = entrada.get("text") or det.get("text") or ""
        if "time value" in texto or "Invalid" in texto:
            achou += 1
            url = entrada.get("url") or det.get("url") or ""
            linha = entrada.get("lineNumber") or det.get("lineNumber")
            print(f"      ** {texto[:70]} **", flush=True)
            print(f"         em {url} linha {linha}", flush=True)
            pilha = det.get("stackTrace") or {}
            for f in (pilha.get("callFrames") or [])[:5]:
                print(f"           {f.get('functionName') or '(anon)'} "
                      f"{f.get('url','').split('/')[-1]}:{f.get('lineNumber')}", flush=True)
if not achou:
    print("      (nenhuma nos eventos de `Log` desta vez)", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o perfil do Chrome esta VAZIO: pode nao haver historico para sanear", flush=True)
print("    - e a excepcao pode vir de dado que so existe no perfil do Electron", flush=True)
print("    - ** e o gancho so apanha os metodos `Date.prototype` — *nao o `new Date(x)`**", flush=True)
