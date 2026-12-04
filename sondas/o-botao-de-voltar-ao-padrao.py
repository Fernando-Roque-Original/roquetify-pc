"""O `(9)` — «VOLTAR AS CONFIGURAÇOES PADRAO», e o `#appearance-reset` que ja existe.

***As palavras do operador:***
    "nas preferencias adicionar botao para voltar para configuraçoes padroes de visual"

***E eu ja medi que existe um `#appearance-reset` com o texto «Restaurar padrao».***
*Logo a pergunta e exacta:* **ele faz o que o operador quer?**

***Esta sonda:***
    1. mede o botao: o texto, o tamanho, a posicao, e o `title`
    2. **E FAZ O QUE ELE DIZ:** *muda um tema, clica, e ve se VOLTOU*
    3. e mede o que ele repoe: o tema, o destaque, e a densidade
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

ESTADO = """(function(){
  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem('roquetify:appearance:v1') || '{}'); }
  catch (e) { prefs = { erro: String(e).slice(0, 40) }; }
  var b = document.getElementById('appearance-reset');
  var r = b ? b.getBoundingClientRect() : null;
  return JSON.stringify({
    temaNoHtml: document.documentElement.getAttribute('data-theme'),
    guardado: prefs,
    botao: b ? {
      existe: true,
      texto: (b.textContent || '').replace(/\\s+/g, ' ').trim(),
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      title: b.getAttribute('title') || '(sem)',
      aria: b.getAttribute('aria-label') || '(sem)',
      temSvg: !!b.querySelector('svg'),
      visivel: r.width > 2 && r.height > 2,
      alturaMin: getComputedStyle(b).minHeight
    } : { existe: false },
    // **E os selects, para eu ver se eles tambem voltam.**
    selects: ['appearance-theme', 'appearance-accent', 'appearance-density'].map(function(id){
      var s = document.getElementById(id);
      return s ? { id: id, valor: s.value, opcoes: s.options.length } : { id: id, valor: '(sem)' };
    })
  }, null, 1);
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

print("=" * 100)
print("  (9) O BOTAO DE VOLTAR AO PADRAO — ele faz o que diz?")
print("=" * 100)

print("\n  1. ANTES de mexer em nada:")
print(str(ev(ESTADO)))

print("\n  2. e agora eu MUDo tres coisas, pelo caminho do operador:")
print("     " + str(ev("""(function(){
  var t = document.getElementById('appearance-theme');
  var a = document.getElementById('appearance-accent');
  var d = document.getElementById('appearance-density');
  var out = [];
  if (t) { t.value = 'wine'; t.dispatchEvent(new Event('change', { bubbles: true })); out.push('tema -> wine'); }
  if (a) { a.value = a.options[Math.min(3, a.options.length - 1)].value;
           a.dispatchEvent(new Event('change', { bubbles: true })); out.push('destaque -> ' + a.value); }
  if (d) { d.value = d.options[d.options.length - 1].value;
           d.dispatchEvent(new Event('change', { bubbles: true })); out.push('densidade -> ' + d.value); }
  return out.join(' | ');
})()""")))
time.sleep(1.0)
print("     e agora: " + str(ev(ESTADO)).replace("\n", " ")[:400])

print("\n  3. e o CLIQUE no `#appearance-reset`:")
print("     " + str(ev("""(function(){
  var b = document.getElementById('appearance-reset');
  if (!b) return '** nao ha botao';
  if (b.disabled) return '** o botao esta DISABLED';
  b.click();
  return 'cliquei';
})()""")))
time.sleep(1.2)
estado = ev(ESTADO)
print("     e depois do clique:")
try:
    o = json.loads(estado)
    print(f"       o tema no html ....... ** {o.get('temaNoHtml')} **")
    print(f"       o guardado ........... {json.dumps(o.get('guardado'))}")
    for s in o.get("selects", []):
        print(f"       {s['id']:20} = {s['valor']}")
except Exception:
    print("     " + str(estado)[:600])

print()
print("  --- PROVA NEGATIVA ---")
print("    - mudei os selects por `change` sintetico: o caminho do operador e o clique real")
print("    - e nao recarreguei a pagina depois do reset (o app pode so gravar)")
ws.close()
