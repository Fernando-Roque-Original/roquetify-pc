"""
A NOSSA BARRA — medida com os NOSSOS selectores, e comparada com a do Spotify.

***A sonda anterior disse "sem barra"** porque procurou o
`data-testid="now-playing-bar"`, que e do Spotify e nao existe ca.*

> ***"Procurar o selector deles no nosso app nao e medir o nosso app."***
"""
import io
import json
import re
import threading
import time
import urllib.request

from websocket import create_connection

# **O NOSSO:** *a barra e o `.player-dock`, e ja o medi antes.*
LEITURA = """
(function(){
  var barra = document.querySelector('.player-dock') || document.querySelector('#player-dock');
  if (!barra) return '** sem `.player-dock`';
  var b = barra.getBoundingClientRect();
  var out = [];
  out.push('A NOSSA BARRA:  ' + Math.round(b.width) + 'x' + Math.round(b.height) +
           '   em y=' + Math.round(b.y) + '  (a janela tem ' + window.innerWidth + 'x' + window.innerHeight + ')');
  out.push('  centro da janela = ' + Math.round(window.innerWidth / 2));
  out.push('');
  out.push('  os botoes e os controlos, por posicao em x:');
  var itens = [];
  barra.querySelectorAll('button, input[type="range"], progress, [role="slider"]').forEach(function(e){
    var r = e.getBoundingClientRect();
    if (r.width === 0) return;
    itens.push({
      nome: (e.getAttribute('aria-label') || e.title || e.id || e.tagName).slice(0,32),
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


print("=" * 78)
print("  A NOSSA BARRA")
print("=" * 78)
ws, cmd, ev = ligar(9333)
cmd("Page.bringToFront")
time.sleep(1)
nossa = ev(LEITURA)
print(nossa)
ws.close()

print()
print("=" * 78)
print("  E O QUE O SPOTIFY FAZ DE DIFERENTE")
print("=" * 78)
print("""
  A DO SPOTIFY (medida na 9222, com a barra em `1904x96`):

    x=  16  56x56  a capa
    x= 178  16x32  Ocultar        <<< o `x` e o `+`, PEQUENOS, ao lado do titulo
    x= 206  16x32  Curtir
    x= 856  32x32  ⤨
    x= 896  32x32  ⏮   <<< OS CINCO, e o play comeca em 944
    x= 944  32x32  ⏸   <<< 944 + 16 = **960 = 1904/2** — CENTRADOS na janela
    x= 992  32x32  ⏭
    x=1032  32x32  ↻
    x=1619  32x32  Letra
    x=1651  32x32  Fila
    x=1683  32x32  Dispositivo
    x=1715  32x32  Mudo
    x=1848  32x32  Miniplayer
    x=1880  32x32  Tela cheia

  E A BARRA DE PROGRESSO DELES:
    um `input` de **129x16** em `y=1077` — a barra esta em `y=916` e tem `96`:
    *ou seja, o slider esta **ABAIXO** da barra visivel, numa faixa propria.*

> ***"No Spotify a barra de progresso nao vive DENTRO da barra: vive numa
> ***camada por cima, e ocupa a largura toda."***
""")
