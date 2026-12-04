"""O `(9)` — O RESET COBRE O VISUAL INTEIRO? Medido nos CINCO controlos.

***O que eu acrescentei, e o que falta provar:***

    o handler passa a limpar QUATRO chaves:
      roquetify:letra:v1 · roquetify:disco:v1
      roquetify:equalizador:v1 · roquetify:visualizador:v1
    e chama o `refletirDiscoEEqualizador()`.

> ***"E a sonda antiga so media o TEMA. *Agora tenho de medir o VISUAL - *que e
> o que eu acrescentei."***

***Esta sonda:***
    1. le os cinco controlos ANTES
    2. ** MUDA-OS pelo caminho do operador **
    3. clica no reset
    4. e le os cinco OUTRA VEZ - *e diz se voltaram*
    5. e le as chaves do `localStorage`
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css|qol-ui\.mjs)\?v=(\d+)", h))))

CHAVES = ["roquetify:letra:v1", "roquetify:disco:v1",
          "roquetify:equalizador:v1", "roquetify:visualizador:v1"]

LER = """(function(){
  function v(id) {
    var e = document.getElementById(id);
    if (!e) return '(sem)';
    return e.type === 'checkbox' ? (e.checked ? 'sim' : 'nao') : (e.value || '(vazio)');
  }
  var chaves = {};
  try {
    %s.forEach(function(k){ chaves[k] = localStorage.getItem(k) === null ? '(limpa)' : 'presente'; });
  } catch (e) { chaves = { erro: 'sem acesso' }; }
  return JSON.stringify({
    tema: document.documentElement.getAttribute('data-theme'),
    disco: v('pref-disco'),
    eqLigado: v('pref-eq-ligado'),
    eqEstilo: v('pref-eq-estilo'),
    eqForma: v('pref-eq-forma'),
    eqSensibilidade: v('pref-eq-sensibilidade'),
    chaves: chaves
  });
})()""" % json.dumps(CHAVES)


def curto(d):
    try:
        o = json.loads(d)
        ch = o.pop("chaves", {})
        return json.dumps(o, ensure_ascii=False) + "   chaves=" + json.dumps(ch, ensure_ascii=False)
    except Exception:
        return str(d)[:300]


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

ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(1.5)

print("=" * 104)
print("  (9) O RESET COBRE O VISUAL INTEIRO?")
print("=" * 104)

print("\n  1. os CINCO controlos, antes de eu mexer:")
print("     " + curto(ev(LER)))

print("\n  2. e eu MUDo tudo, pelo caminho do operador:")
print("     " + str(ev("""(function(){
  var out = [];
  function muda(id, valor) {
    var e = document.getElementById(id);
    if (!e) { out.push(id + ' ** sem'); return; }
    if (e.type === 'checkbox') { e.checked = valor; }
    else { e.value = valor; }
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
    out.push(id);
  }
  muda('pref-disco', 'quadrado');
  muda('pref-eq-ligado', false);
  muda('pref-eq-estilo', 'suave');
  muda('pref-eq-forma', 'anel');
  muda('pref-eq-sensibilidade', '2.5');
  return 'mudei: ' + out.join(' · ');
})()""")))
time.sleep(1.2)
print("     e agora: " + curto(ev(LER)))

print("\n  3. e o CLIQUE no `#appearance-reset`:")
print("     " + str(ev("(function(){ var b = document.getElementById('appearance-reset'); "
                        "if (!b) return '** sem botao'; b.click(); return 'cliquei'; })()")))
time.sleep(1.5)
print("     e DEPOIS: " + curto(ev(LER)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - mudei os controlos por `change` sintetico: o caminho do operador e o clique")
print("    - e nao recarreguei a pagina: o que o app gravar, grava agora")
ws.close()
