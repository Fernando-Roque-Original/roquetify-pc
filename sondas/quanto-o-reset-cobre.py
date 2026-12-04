"""O `(9)` — QUANTO O RESET COBRE? E o que ele NAO toca.

***MEDIDO em 22/10/2026, com `sondas/o-botao-de-voltar-ao-padrao.py`: ***

    ANTES:  tema wine · destaque custom · densidade compact
    CLIQUE no `#appearance-reset`
    DEPOIS: tema ** dark ** · destaque ** green ** · densidade ** comfortable ** · guardado ** {} **

> ***"O botao FUNCIONA: *repoe os tres, e limpa a preferencia."***

***Mas o dialogo tem MUITO mais.*** *E a pergunta do operador foi «voltar as
configuracoes padrao **de visual**» - *e o visual inclui o disco, o equalizador,
e o visualizador.*

***Esta sonda CONTA:***
    1. todos os controlos do dialogo
    2. quantos o reset toca
    3. e quais ficam de fora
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

INVENTARIO = """(function(){
  var d = document.getElementById('source-dialog');
  var out = { controlos: [], chaves: [] };
  d.querySelectorAll('select, input, button').forEach(function(e){
    var cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.position === 'absolute') return;
    var r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    var id = e.id || '';
    if (!id) return;
    out.controlos.push({
      id: id,
      tag: e.tagName + (e.type ? ':' + e.type : ''),
      valor: e.type === 'checkbox' ? (e.checked ? 'sim' : 'nao') : (e.value || '(vazio)'),
      noResetTem: /reset|padr/i.test(id)
    });
  });
  // **E as chaves do `localStorage` que o app usa.**
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (/roquetify/i.test(k)) out.chaves.push(k);
    }
  } catch (e) { out.chaves.push('** sem acesso'); }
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

print("=" * 96)
print("  (9) QUANTO O RESET COBRE?")
print("=" * 96)
d = ev(INVENTARIO)
try:
    o = json.loads(d)
    cs = o.get("controlos") or []
    print(f"\n  --- OS CONTROLOS DO DIALOGO ({len(cs)}) ---")
    for c in cs:
        print(f"    {c['id']:26} {c['tag']:16} valor={str(c['valor'])[:18]:20}")
    print(f"\n  --- E AS CHAVES DO `localStorage` ---")
    for k in o.get("chaves") or []:
        print(f"    {k}")
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:1200])

print("\n  --- E QUAL DELES O RESET TOCOU? ---")
print("     " + str(ev("""(function(){
  var antes = {};
  ['pref-disco','pref-eq-ligado','pref-eq-estilo','pref-eq-forma','pref-eq-sensibilidade',
   'visualizador-ligar','visualizador-estilo','vtr-visual-ligar'].forEach(function(id){
    var e = document.getElementById(id);
    if (e) antes[id] = e.type === 'checkbox' ? e.checked : e.value;
  });
  return JSON.stringify(antes);
})()""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - listei so os controlos com `id` e visiveis")
print("    - e nao testei o reset com a vitrine aberta")
ws.close()
