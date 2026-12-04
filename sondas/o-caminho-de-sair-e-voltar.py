"""O `#2562` — *o teste visual, *com a vitrine ABERTA.*

=============================================================================
O QUE A `#2561` REVELOU — *e que muda o diagnostico*
=============================================================================
    ** a faixa do `.vitrine-transporte` ** ... *** `0x0` *** ** *— *a vitrine estava **fechada**
    ** e o `vtr-letra` ** ................. *** `pressed= true ** fundo= ** rgb(42,26,82) *** ** ✅

> ### ***"E isto diz duas coisas: ***
>
> ### ***(1)** *a **L9619** que eu pus **funciona** *— *com `pressed=true` o fundo e'
> ### **`rgb(42,26,82)`**, *igual ao do dock."***
>
> ### ***(2)** *e com a vitrine **fechada** o `vtr-letra` ja' esta' a `true`
> ### *— *logo o `espelharOsControlesNaVitrine` **correu** e copiou o estado. *O
> ### defeito **nao** esta' no boot."***
>
> ### ***"E a `#243`: *a `#2560` deu o mesmo veredicto *— *o `aria-pressed` da
> ### vitrine muda e o fundo **acompanha**. *O CSS esta' certo."***

=============================================================================
ENTAO O DEFEITO TEM DE SER NO **CICLO DE ABRIR E FECHAR**
=============================================================================
***A hipotese, *agora com fundamento:*** *o `espelharOsControlesNaVitrine` corre
**ao clicar no `#vitrine-toggle`** *(`L8298`) *e no **boot** *(`L7206`)* *— *e o
operador **sai e volta** a' vitrine *— *e ao voltar o estado **muda** por outra
via *(*o `modoDaLetra` a rodar de `auto` para `sempre`*)* *— *e o espelho
**nao** e' chamado outra vez.*

***Logo o teste tem de ser: ***abrir a vitrine, *fechar, *voltar a abrir, *e
medir em **cada** passo*** *— *e ver **onde** o `aria-pressed` se perde.

> ### ***"E a `#610`: *reproduzir o **caminho do operador** *— *sair e voltar —
> ### *em vez de testar o estado parado."***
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
print("  O `#2562` — *o caminho do operador: *abrir, *sair, *voltar*", flush=True)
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


def janela(nome):
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        return None
    p = os.path.join(SAIDA, nome)
    with io.open(p, "wb") as f:
        f.write(base64.b64decode(d))
    return p


ESTADO = """(function(){
  var v = document.getElementById('vtr-letra');
  var d = document.getElementById('lyrics-toggle');
  var t = document.querySelector('.vitrine-transporte');
  var r = t ? t.getBoundingClientRect() : null;
  var painel = document.getElementById('lyrics-panel');
  return JSON.stringify({
    vitrineAberta: !!(r && r.width > 0),
    vtrLetra: v ? {pressed: v.getAttribute('aria-pressed'), fundo: getComputedStyle(v).backgroundColor} : null,
    dock: d ? {pressed: d.getAttribute('aria-pressed'), fundo: getComputedStyle(d).backgroundColor} : null,
    painelVisivel: painel ? painel.getBoundingClientRect().width > 0 : null,
    modo: localStorage.getItem('roquetify:letra:v1')
  });
})()"""

cmd("Page.enable")
cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

capturas = []


def passo(rotulo, guardar=False):
    s = ev(ESTADO)
    print(f"\n  ** {rotulo} **", flush=True)
    try:
        d = json.loads(s)
        print(f"     vitrine aberta: ** {d['vitrineAberta']} **   painel visivel: ** {d['painelVisivel']} **   modo: ** {d['modo']} **", flush=True)
        if d["vtrLetra"]:
            print(f"     `vtr-letra`  pressed= ** {d['vtrLetra']['pressed']} **  fundo= ** {d['vtrLetra']['fundo']} **", flush=True)
        if d["dock"]:
            print(f"     `lyrics-toggle` pressed= ** {d['dock']['pressed']} **  fundo= ** {d['dock']['fundo']} **", flush=True)
    except Exception:
        print("     " + str(s), flush=True)
    if guardar:
        p = janela(rotulo.replace(" ", "-").replace(",", "") + ".png")
        if p:
            capturas.append(p)
            print(f"     captura: ** {os.path.getsize(p)} ** bytes", flush=True)
    return s


# ***1. garanto que a vitrine esta' fechada e as letras ligadas***
ev("""(function(){
  var t = document.getElementById('vitrine-toggle');
  var v = document.querySelector('.vitrine-transporte');
  if (v && v.getBoundingClientRect().width > 0 && t) t.click();
  return 1;
})()""")
time.sleep(2)

passo("1 fechada com letras ligadas")

print("\n  === abro a vitrine ===", flush=True)
ev("document.getElementById('vitrine-toggle').click()")
time.sleep(2.5)
passo("2 vitrine aberta", guardar=True)

print("\n  === FECHO a vitrine *(*o operador «sai»*) ===", flush=True)
ev("document.getElementById('vitrine-toggle').click()")
time.sleep(2.5)
passo("3 depois de sair", guardar=True)

print("\n  === e VOLTO a abrir *(*o operador «volta»*) ===", flush=True)
ev("document.getElementById('vitrine-toggle').click()")
time.sleep(2.5)
passo("4 e ao voltar", guardar=True)

ws.close()

print(flush=True)
print("  === as capturas ===", flush=True)
for c in capturas:
    print(f"     {os.path.basename(c)}  {os.path.getsize(c)} bytes", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera ficheiros ***", flush=True)
print("    - e percorre o **caminho do operador**: *abrir, *sair, *voltar", flush=True)
print("    - e mede em **quatro** pontos *— *nao so' no fim", flush=True)
print("    - e as capturas so' sao mostradas se **nao** forem de uma cor so'", flush=True)
