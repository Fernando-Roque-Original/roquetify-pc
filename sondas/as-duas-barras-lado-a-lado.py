"""
A NOSSA BARRA vs A DO SPOTIFY — os mesmos numeros, lado a lado.

***A regua e a 9222.*** *E o que se compara nao e o tamanho: e a ORDEM e a CAIXA
de cada grupo.*
"""
import io
import json
import threading
import time
import urllib.request

from websocket import create_connection


def ligar(porta):
    alvos = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{porta}/json/list", timeout=8).read())
    alvo = next(a for a in alvos if a.get("type") == "page")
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
            return "** " + str((e.get("exception") or {}).get("description", ""))[:120]
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    return ws, cmd, ev


LEITURA = """
(function(){
  var barra = document.querySelector('[data-testid="now-playing-bar"]') || document.querySelector('footer');
  if (!barra) return '** sem barra';
  var b = barra.getBoundingClientRect();
  var out = [];
  out.push('A BARRA:  ' + Math.round(b.width) + 'x' + Math.round(b.height) +
           '   em y=' + Math.round(b.y) + '  (a janela tem ' + window.innerWidth + 'x' + window.innerHeight + ')');
  out.push('');
  out.push('  os grupos e os botoes, por posicao em x:');
  var itens = [];
  barra.querySelectorAll('button, [role="slider"], input[type="range"], progress').forEach(function(e){
    var r = e.getBoundingClientRect();
    if (r.width === 0) return;
    itens.push({
      nome: (e.getAttribute('aria-label') || e.title || e.getAttribute('data-testid') || e.tagName).slice(0,30),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)
    });
  });
  itens.sort(function(a, b){ return a.x - b.x; });
  itens.forEach(function(i){
    out.push('    x=' + String(i.x).padStart(5) + '  y=' + String(i.y).padStart(4) +
             '  ' + String(i.w + 'x' + i.h).padEnd(9) + ' ' + i.nome);
  });
  return out.join(String.fromCharCode(10));
})()
"""

print("=" * 78)
print("  A NOSSA BARRA (9333)")
print("=" * 78)
ws, cmd, ev = ligar(9333)
cmd("Page.bringToFront")
time.sleep(1)
nossa = ev(LEITURA)
print(nossa)
ws.close()

print()
print("=" * 78)
print("  A DO SPOTIFY (9222) — a regua")
print("=" * 78)
ws, cmd, ev = ligar(9222)
cmd("Page.bringToFront")
time.sleep(1)
deles = ev(LEITURA)
print(deles)
ws.close()

# **E o que interessa: a barra de progresso.**
print()
print("=" * 78)
print("  E A BARRA DE PROGRESSO, que e a diferenca maior")
print("=" * 78)
for nome, texto in (("o nosso", nossa), ("o Spotify", deles)):
    linhas = [l for l in str(texto).split("\n") if "slider" in l or "range" in l or "progress" in l]
    print(f"  {nome}:")
    for l in linhas:
        print("  " + l)
    if not linhas:
        print("    (nao achei um `role=slider` ou `input[type=range]` na barra)")
