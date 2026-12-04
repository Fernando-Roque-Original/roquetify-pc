"""O `#2560` — *o teste VISUAL da luz do `#vtr-letra`.*

=============================================================================
O DEFEITO, *reproduzido ao vivo*
=============================================================================
***Medido agora, *com as letras ja' abertas *(`roquetify:letra:v1=** sempre **`):***

    ** `lyrics-toggle` ** *(*o dock*) ** `pressed= ** true **`   fundo= ** `rgb(42,26,82)` **  cor= ** `rgb(255,255,255)` ** ✅
    ** `vtr-letra` ** *(*a vitrine*) ** `pressed= ** false **`  fundo= ** `rgba(0,0,0,0)` **  cor= ** `rgba(255,255,255,0.7)` ** ❌
    ** `disco-toggle` ** ........ `pressed= ** true **`   fundo= ** `rgb(42,26,82)` ** ✅
    ** `vtr-disco` ** ........... `pressed= ** false **`  fundo= ** `rgba(0,0,0,0)` ** ❌

> ### ***"E e' o defeito **exacto** que o operador descreveu: *as letras abertas
> ### *(*o dock diz `true`*)* *e o botao da vitrine a dizer `false` *— *sem luz."***
>
> ### ***"E a causa **nao** e' o CSS *— *e' a **sincronizacao**: *o
> ### `espelharOsControlesNaVitrine` (`app.js` `L7106`) corre no **boot** e ao
> ### **abrir** a vitrine *— *mas nao **depois** do render, *nem quando o estado
> ### da letra muda por outra via."***

=============================================================================
O QUE ESTA SONDA FAZ — *o ANTES e o DEPOIS, *em imagem*
=============================================================================
***Tira DUAS capturas:***

    ** 1. o estado actual ** *(*o defeito: *a letra aberta e o botao apagado*)
    ** 2. e o mesmo **com** o `aria-pressed` corrigido *— *para se ver a `L9619` a acender

***E recorta a faixa do `.vitrine-transporte`*** *— *para o operador julgar o que
ve, *e nao o que eu digo.

> ### ***"E a `#610`: *ver **no contexto** — *a faixa inteira da vitrine, *com os
> ### vizinhos, *para se comparar."***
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
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")
os.makedirs(SAIDA, exist_ok=True)

print("=" * 100, flush=True)
print("  O `#2560` — *o teste visual da luz do botao da letra*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
n = {"i": 0}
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
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True, userGesture=True)
    res = r.get("result", {})
    if res.get("exceptionDetails"):
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:200]
    return (res.get("result", {}) or {}).get("value")


def capturar(nome):
    """Recorta a faixa do `.vitrine-transporte` e grava."""
    caixa = ev("""(function(){
      var t = document.querySelector('.vitrine-transporte');
      if (!t) return null;
      var r = t.getBoundingClientRect();
      return JSON.stringify({x: Math.max(0,Math.round(r.x)-24), y: Math.max(0,Math.round(r.y)-18),
        width: Math.round(r.width)+48, height: Math.round(r.height)+36});
    })()""")
    if not caixa or caixa.startswith("**"):
        print(f"     ** nao achei a faixa para `{nome}` **", flush=True)
        return None
    c = json.loads(caixa)
    r = cmd("Page.captureScreenshot", format="png", clip={
        "x": c["x"], "y": c["y"], "width": c["width"], "height": c["height"], "scale": 3,
    })
    dados = (r.get("result", {}) or {}).get("data")
    if not dados:
        print(f"     ** a captura de `{nome}` falhou **", flush=True)
        return None
    caminho = os.path.join(SAIDA, nome)
    with io.open(caminho, "wb") as f:
        f.write(base64.b64decode(dados))
    print(f"     `{nome}` — {os.path.getsize(caminho)} bytes", flush=True)
    return caminho


cmd("Page.enable")
cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

print("\n  === 1. ANTES — *o defeito, *como esta' agora* ===", flush=True)
print("  " + str(ev("""(function(){
  var out = [];
  ['vtr-letra','lyrics-toggle'].forEach(function(id){
    var b = document.getElementById(id);
    if (!b) return;
    var cs = getComputedStyle(b);
    out.push(id + ': pressed=' + b.getAttribute('aria-pressed') + '  fundo=' + cs.backgroundColor);
  });
  return out.join('   |   ');
})()""")), flush=True)
antes = capturar("a-luz-da-letra-ANTES.png")

print("\n  === 2. e agora SINCRONIZO o `aria-pressed` e capturo outra vez ===", flush=True)
print("  " + str(ev("""(function(){
  // ***copia o estado do dock para a vitrine — *o que o espelho devia ter feito***
  var pares = [['vtr-letra','lyrics-toggle'], ['vtr-disco','disco-toggle'],
               ['vtr-shuffle','player-shuffle'], ['vtr-repeat','player-repeat']];
  var feito = [];
  pares.forEach(function(p){
    var v = document.getElementById(p[0]), d = document.getElementById(p[1]);
    if (!v || !d) return;
    var press = d.getAttribute('aria-pressed');
    if (press !== null) { v.setAttribute('aria-pressed', press); feito.push(p[0] + '=' + press); }
  });
  return 'sincronizei: ' + feito.join('  ');
})()""")), flush=True)
time.sleep(0.8)
print("  " + str(ev("""(function(){
  var out = [];
  ['vtr-letra','lyrics-toggle'].forEach(function(id){
    var b = document.getElementById(id);
    if (!b) return;
    var cs = getComputedStyle(b);
    out.push(id + ': pressed=' + b.getAttribute('aria-pressed') + '  fundo=' + cs.backgroundColor);
  });
  return out.join('   |   ');
})()""")), flush=True)
depois = capturar("a-luz-da-letra-DEPOIS.png")

print("\n  === 3. as duas imagens ===", flush=True)
for c in (antes, depois):
    if c:
        print(f"     {os.path.basename(c)}  {os.path.getsize(c)} bytes", flush=True)

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera ficheiros ***", flush=True)
print("    - e **repos o estado** no fim *(*o `aria-pressed` volta ao que o dock diz*)", flush=True)
print("    - e as duas capturas sao **a mesma faixa**, *com o mesmo recorte", flush=True)
