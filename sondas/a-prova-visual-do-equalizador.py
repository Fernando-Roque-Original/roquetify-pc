"""A PROVA VISUAL DO EQUALIZADOR - COM SOM DE VERDADE.

O que faz:
  1. recarrega a pagina (o processo antigo pode ter codigo velho)
  2. abre a vitrine e liga o equalizador
  3. toca uma faixa por um clique verdadeiro e confirma `currentTime` a andar
     (o `paused: false` sozinho NAO e prova: ver o erro #18)
  4. para cada estilo x forma: aplica, espera, captura o PNG e mede a tinta
  5. mede se o campo Modo so aparece na curva

Se nao houver som, a sonda DIZ que a prova do desenho nao vale.
"""
import base64
import io
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
SAIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "prints")
os.makedirs(SAIDA, exist_ok=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
pagina = [a for a in alvos if a.get("type") == "page"][0]
ws = create_connection(pagina["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
resp = {}
n = {"i": 0}


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m


threading.Thread(target=ler, daemon=True).start()


def cmd(metodo, **params):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
    limite = time.time() + 60
    while time.time() < limite:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(expressao):
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True,
            userGesture=True, awaitPromise=True)
    res = r.get("result", {})
    if res.get("exceptionDetails"):
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:250]
    return (res.get("result", {}) or {}).get("value")


def captura(nome):
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        print(f"  ** a captura {nome} FALHOU **", flush=True)
        return None
    p = os.path.join(SAIDA, nome)
    with io.open(p, "wb") as f:
        f.write(base64.b64decode(d))
    print(f"  {nome} - {os.path.getsize(p)} bytes", flush=True)
    return p


SOM = """JSON.stringify((function(){
  var a = document.getElementById('audio-player');
  if (!a) return { erro: 'sem #audio-player' };
  return { currentTime: a.currentTime, paused: a.paused, readyState: a.readyState,
           src: (a.currentSrc || a.src || '').slice(0, 60) };
})())"""

cmd("Page.enable")
cmd("Runtime.enable")

print("=== 1. recarregar ===", flush=True)
cmd("Page.reload", ignoreCache=True)
time.sleep(5)

print("=== 2. vitrine aberta e equalizador ligado ===", flush=True)
print(" ", ev("""(function(){
  var v = document.getElementById('vitrine');
  if (v && v.hidden !== false) { var b = document.getElementById('vitrine-toggle'); if (b) b.click(); }
  return JSON.stringify({vitrineAberta: v ? v.hidden === false : null});
})()"""), flush=True)
time.sleep(2)
ev("globalThis.definirOEqualizador({ligado: true})")

print("=== 3. tocar uma faixa de verdade ===", flush=True)
print("  antes:", ev(SOM), flush=True)
print("  ", ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (!b) return '** nao achei botao';
  b.click();
  return 'cliquei em ' + (b.id || b.className);
})()"""), flush=True)
time.sleep(6)
ant = json.loads(ev(SOM) or "{}")
time.sleep(3)
dep = json.loads(ev(SOM) or "{}")
hasom = (dep.get("currentTime") or 0) > (ant.get("currentTime") or 0) + 1.0 and (dep.get("currentTime") or 0) > 0.5
print(f"  currentTime {ant.get('currentTime')} -> {dep.get('currentTime')}  => HA SOM: {hasom}", flush=True)

MEDIR = """(function(){
  var c = document.getElementById('vitrine-visualizador');
  var modo = document.getElementById('pref-eq-modo');
  var rot = modo ? modo.closest('label') : null;
  var tinta = 0;
  if (c && c.width > 0) {
    var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (var k = 0; k < d.length; k += 4) { if (d[k+3] > 12) tinta++; }
  }
  return JSON.stringify({ canvas: c ? c.width + 'x' + c.height : null, tinta: tinta,
    modoVisivel: rot ? getComputedStyle(rot).display !== 'none' : null });
})()"""

print("=== 4. as combinacoes ===", flush=True)
resultados = []
for estilo in ["circular", "normal", "curva"]:
    for forma in (["barras", "onda"] if estilo != "curva" else ["barras"]):
        ev("globalThis.definirOEqualizador(%s)" % json.dumps(
            {"ligado": True, "estilo": estilo, "forma": forma}))
        time.sleep(1.5)
        m = json.loads(ev(MEDIR) or "{}")
        captura(f"eq-som-{estilo}-{forma}.png")
        print(f"    {estilo}/{forma}: canvas {m.get('canvas')}, tinta {m.get('tinta')}, "
              f"modo visivel: {m.get('modoVisivel')}", flush=True)
        resultados.append((estilo, m))

print("=== 5. veredito ===", flush=True)
falhas = 0
for estilo, m in resultados:
    ok = m.get("modoVisivel") == (estilo == "curva")
    falhas += 0 if ok else 1
    print(f"    Modo em {estilo}: {'OK' if ok else 'FALHOU'}", flush=True)
if not hasom:
    print("  ** SEM SOM: a tinta nao prova o desenho. So o campo Modo ficou provado. **", flush=True)
elif all((m.get("tinta") or 0) == 0 for _, m in resultados):
    print("  ** COM SOM e tinta 0 em tudo: o desenho nao esta a pintar (defeito real) **", flush=True)

print("\n--- PROVA NEGATIVA ---", flush=True)
print("  - a sonda mede tinta e visibilidade; se esta premium e com o olho nos PNG", flush=True)
ws.close()
raise SystemExit(1 if falhas else 0)
