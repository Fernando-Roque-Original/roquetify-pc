"""
O QUADRADO DA COR ABRE O ESPECTRO? — o teste que conta para este defeito.

***Nao basta o `<input type="color">` existir.*** *Ele tem de **abrir** quando o
quadrado e clicado — *e o `click()` num input nao renderizado **nao faz nada**.*

> ***"Um controlo que precisa de existir para funcionar nao pode ser
> `display: none`."*** *E aqui mede-se se ele existe mesmo.*

**Como se mede sem um olho humano:** *o `showPicker()` existe, mas o dialogo e do
*sistema e o CDP nao o ve. O que se mede e o **caminho**):*
    - o clique chega ao `espectro`? (um contador no `click`)
    - e o `input` do espectro muda o campo do codigo?
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

INSTRUMENTAR = """
(function(){
  var q = document.querySelector('.cor-atual');
  var e = document.querySelector('.cor-espectro');
  var campo = document.getElementById('appearance-custom-accent');
  if (!q || !e || !campo) return '** faltam pecas: quadrado=' + !!q + ' espectro=' + !!e + ' campo=' + !!campo;

  // **Instrumenta: conta os cliques que chegam ao espectro.**
  globalThis.__cliquesNoEspectro = 0;
  globalThis.__espectroAbriu = false;
  e.addEventListener('click', function(){ globalThis.__cliquesNoEspectro++; });
  // **E o `showPicker` e o que abre o dialogo** - *marca se ele foi chamado.*
  var original = e.showPicker;
  if (typeof original === 'function') {
    e.showPicker = function(){
      globalThis.__espectroAbriu = true;
      // **NAO chama o original** - *o dialogo nativo bloquearia o CDP.*
    };
  }
  return 'instrumentado: showPicker=' + (typeof original);
})()
"""

CLICAR = """
(function(){
  var q = document.querySelector('.cor-atual');
  q.click();
  return JSON.stringify({
    cliquesNoEspectro: globalThis.__cliquesNoEspectro,
    espectroAbriu: globalThis.__espectroAbriu,
    valorDoEspectro: document.querySelector('.cor-espectro').value
  });
})()
"""

MUDAR_A_COR = """
(function(){
  var e = document.querySelector('.cor-espectro');
  var campo = document.getElementById('appearance-custom-accent');
  var antes = campo.value;
  // **Simula o arrasto no espectro** - *o `input` dispara a cada movimento.*
  e.value = '#ff8800';
  e.dispatchEvent(new Event('input', { bubbles: true }));
  return JSON.stringify({ antes: antes, depois: campo.value,
                          quadrado: getComputedStyle(document.querySelector('.cor-atual'))
                                    .getPropertyValue('--cor-atual') });
})()
"""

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
    while time.time() - t0 < 70:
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

# **Abrir as Preferencias e escolher o personalizado.**
ev("""(function(){
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal();
  var s = document.getElementById('appearance-accent');
  if (s) { s.value = 'custom'; s.dispatchEvent(new Event('change', {bubbles:true})); }
  return 1;
})()""")
time.sleep(3)

print("=" * 76)
print("  O QUADRADO ABRE O ESPECTRO?")
print("=" * 76)
print("  1. a instrumentar")
print("     " + str(ev(INSTRUMENTAR)))
print()
print("  2. a clicar no quadrado, com o `showPicker` espiado")
d = ev(CLICAR)
print(f"     {d}")
try:
    o = json.loads(d)
    if o["cliquesNoEspectro"] >= 1:
        print("     ok: o clique CHEGA ao espectro")
    else:
        print("     ** o clique NAO chega ao espectro")
    if o["espectroAbriu"]:
        print("     ok: o `showPicker` FOI chamado -> o dialogo abre")
    else:
        print("     -- o `showPicker` nao foi chamado (pode ser versao sem ele)")
except Exception:
    pass

print()
print("  3. e a cor do espectro chega ao campo?")
print("     " + str(ev(MUDAR_A_COR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `showPicker` foi SUBSTITUIDO por um espião: o dialogo nativo nao abriu")
print("    - a janela fica sem foco quando o dialogo do sistema abre: nao testado")
print("    - e nao testei o teclado (Enter/Espaco no quadrado)")
ws.close()
