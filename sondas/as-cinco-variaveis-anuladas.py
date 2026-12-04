"""O `#62` — AS CINCO AUTO-REFERENCIAS DO `:root`. *E a medicao ANTES e DEPOIS.*

***O DEFEITO, medido:***

    `styles.css` L117-119 e L121-123:
        --veu:          var(--veu);            <<< ** circular **
        --veu-forte:    var(--veu-forte);
        --veu-suave:    var(--veu-suave);
        --icone-fraco:  var(--icone-fraco);
        --texto-suave:  var(--icone-fraco);    <<< e aponta para outro anulado

    e o `theme.css` L182 (o `:root`) declara os valores CERTOS -
    *e o `styles.css` carrega DEPOIS, logo ANULA-OS.*

***O ALCANCE, medido:*** *`39` usos das cinco variaveis, e **ZERO** com valor de recurso.*

> ***"Logo no tema `dark` - o tema por OMISSAO - os 39 usos leem VAZIO."***

***Esta sonda mede nos DOZE temas:***
    1. o valor resolvido de cada uma das cinco
    2. ** e o FUNDO real de um elemento que usa `var(--veu-forte)` **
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

CINCO = ["--veu", "--veu-forte", "--veu-suave", "--icone-fraco", "--texto-suave"]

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


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

TEMAS = ("dark", "black", "midnight", "soft", "fluent", "galaxy", "hazy", "retroblur", "ocean", "wine", "paper", "mint")
LER = """JSON.stringify((function(){
  var cs = getComputedStyle(document.documentElement);
  var out = { tema: document.documentElement.getAttribute('data-theme') || '(raiz)' };
  %s
  // **E o FUNDO real de um elemento que usa o veu** - *o `.text-button`.*
  var b = document.querySelector('.text-button');
  out.fundoDoTextButton = b ? getComputedStyle(b).backgroundColor : '(sem)';
  return out;
})())""" % "\n  ".join(
    f"out['{v}'] = cs.getPropertyValue('{v}').trim() || '(VAZIO)';" for v in CINCO
)

print("=" * 100, flush=True)
print("  O `#62` — AS CINCO VARIAVEIS, NOS DOZE TEMAS", flush=True)
print("=" * 100, flush=True)

vazios = 0
for tema in TEMAS:
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(7)
    try:
        o = json.loads(ev(LER))
        quantos = sum(1 for v in CINCO if o.get(v) == "(VAZIO)")
        vazios += 1 if quantos else 0
        marca = "** VAZIAS **" if quantos else "OK"
        print(f"  {tema:10} {marca:14} vazias={quantos}/5   "
              f"veu-forte={o.get('--veu-forte'):22} text-button={o.get('fundoDoTextButton')}", flush=True)
    except Exception as e:
        print(f"  {tema:10} ** {str(e)[:80]}", flush=True)

print(flush=True)
print(f"  ** temas com as cinco VAZIAS: ** {vazios} de {len(TEMAS)} **", flush=True)
print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - leio no `documentElement`: se o tema aplicar as variaveis noutro no, escapam", flush=True)
print("    - e o `text-button` e UM dos 39 usos: os outros 38 nao sao vistos aqui", flush=True)
ws.close()
