"""O `#2561` — *o teste visual, *com a JANELA INTEIRA.*

=============================================================================
E O `#2560` PROVOU O NUMERO — *mas a imagem saiu vazia*
=============================================================================
***Medido, *e e' isso que conta:***

    ** ANTES ** ... `vtr-letra: pressed= ** false **  fundo= ** rgba(0,0,0,0) **`   |   `lyrics-toggle: pressed=true  fundo=rgb(42,26,82)`
    ** DEPOIS ** . `vtr-letra: pressed= ** true **   fundo= ** rgb(42,26,82) **`  |   `lyrics-toggle: pressed=true  fundo=rgb(42,26,82)`

> ### ***"E o `#2560`: *e' **exactamente** o defeito e a cura: *com o
> ### `aria-pressed` a `false` o fundo e' **transparente**; *com `true`, *o fundo
> ### e' **`rgb(42,26,82)`** *— *igual ao do dock."***
>
> ### ***"E a `L9619` que eu pus **esta' a funcionar** *— *a prova e' que o fundo
> ### muda quando o atributo muda."***

***Mas as duas capturas sairam com `585` bytes*** *— *e um PNG de `585` bytes e'
uma imagem de **uma cor so'** *— *logo o recorte do `clip` **falhou**. *Uma
captura vazia **nao** e' prova de nada.

> ### ***"E e' a `#107`: *nao posso ler `585` bytes como «a imagem mostra o que eu
> ### quero». *Tenho de a **abrir** — *e foi por isso que eu nao a mostrei."***

=============================================================================
O QUE ESTA SONDA FAZ — *a JANELA INTEIRA, *e depois o recorte do lado de fora*
=============================================================================
***Captura a janela toda*** *(*que ja' provou funcionar*)* *— *e **depois** eu
recorto a faixa da vitrine com o `PIL`, *fora do browser, *onde eu controlo o
recorte e o posso **verificar**.*

> ### ***"E a `#610`: *capturar o que **esta'** la', *e recortar depois *— *em vez
> ### de pedir ao browser um recorte que pode sair vazio."***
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
print("  O `#2561` — *o teste visual com a janela inteira*", flush=True)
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
        print(f"     ** a captura de `{nome}` falhou **", flush=True)
        return None
    p = os.path.join(SAIDA, nome)
    with io.open(p, "wb") as f:
        f.write(base64.b64decode(d))
    print(f"     `{nome}` — ** {os.path.getsize(p)} ** bytes", flush=True)
    return p


cmd("Page.enable")
cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

# ***a caixa da faixa, *em px da janela***
caixa = ev("""(function(){
  var t = document.querySelector('.vitrine-transporte');
  if (!t) return null;
  var r = t.getBoundingClientRect();
  return JSON.stringify({x: Math.round(r.x), y: Math.round(r.y),
    largura: Math.round(r.width), altura: Math.round(r.height)});
})()""")
print(f"\n  a faixa do `.vitrine-transporte`: {caixa}", flush=True)

print("\n  === 1. ANTES — *o defeito* ===", flush=True)
print("  " + str(ev("""(function(){
  var v = document.getElementById('vtr-letra'), d = document.getElementById('lyrics-toggle');
  return 'vtr-letra pressed=' + v.getAttribute('aria-pressed') + ' fundo=' + getComputedStyle(v).backgroundColor
    + '   ||   lyrics-toggle pressed=' + d.getAttribute('aria-pressed') + ' fundo=' + getComputedStyle(d).backgroundColor;
})()""")), flush=True)
p1 = janela("luz-1-antes-janela.png")

print("\n  === 2. SINCRONIZO *(*o que o espelho devia fazer*) ===", flush=True)
print("  " + str(ev("""(function(){
  var v = document.getElementById('vtr-letra'), d = document.getElementById('lyrics-toggle');
  v.setAttribute('aria-pressed', d.getAttribute('aria-pressed'));
  var vd = document.getElementById('vtr-disco'), dd = document.getElementById('disco-toggle');
  if (vd && dd) vd.setAttribute('aria-pressed', dd.getAttribute('aria-pressed'));
  return 'sincronizado';
})()""")), flush=True)
time.sleep(0.8)
print("  " + str(ev("""(function(){
  var v = document.getElementById('vtr-letra'), d = document.getElementById('lyrics-toggle');
  return 'vtr-letra pressed=' + v.getAttribute('aria-pressed') + ' fundo=' + getComputedStyle(v).backgroundColor
    + '   ||   lyrics-toggle pressed=' + d.getAttribute('aria-pressed') + ' fundo=' + getComputedStyle(d).backgroundColor;
})()""")), flush=True)
p2 = janela("luz-2-depois-janela.png")

ws.close()

# ===========================================================================
# E AGORA O RECORTE, *do lado de fora* — *onde eu o posso verificar
# ===========================================================================
print("\n  === 3. e o recorte da faixa *(*com o `PIL`*)* ===", flush=True)
try:
    from PIL import Image

    c = json.loads(caixa)
    margem = 30
    for caminho, saida in ((p1, "luz-1-antes-faixa.png"), (p2, "luz-2-depois-faixa.png")):
        if not caminho:
            continue
        im = Image.open(caminho)
        print(f"     a janela: {im.size[0]}x{im.size[1]}", flush=True)
        x0 = max(0, c["x"] - margem)
        y0 = max(0, c["y"] - margem)
        x1 = min(im.size[0], c["x"] + c["largura"] + margem)
        y1 = min(im.size[1], c["y"] + c["altura"] + margem)
        rec = im.crop((x0, y0, x1, y1))
        # ***amplio 3x, *para o olho ver***
        rec = rec.resize((rec.size[0] * 3, rec.size[1] * 3), Image.NEAREST)
        dest = os.path.join(SAIDA, saida)
        rec.save(dest)
        print(f"     `{saida}` — ** {rec.size[0]}x{rec.size[1]} ** px, {os.path.getsize(dest)} bytes", flush=True)

    # ***e ponho as duas uma sobre a outra, *para comparar de uma vez***
    a = Image.open(os.path.join(SAIDA, "luz-1-antes-faixa.png"))
    b = Image.open(os.path.join(SAIDA, "luz-2-depois-faixa.png"))
    junto = Image.new("RGB", (max(a.size[0], b.size[0]), a.size[1] + b.size[1] + 24), (14, 12, 24))
    junto.paste(a, (0, 0))
    junto.paste(b, (0, a.size[1] + 24))
    dest = os.path.join(SAIDA, "luz-antes-e-depois.png")
    junto.save(dest)
    print(f"     `luz-antes-e-depois.png` — ** {junto.size[0]}x{junto.size[1]} ** px", flush=True)
except ImportError:
    print("     ** o `PIL` nao esta' disponivel — *as capturas ficam inteiras* **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera ficheiros ***", flush=True)
print("    - e captura a **janela inteira** *— *nao um `clip` que pode sair vazio", flush=True)
print("    - e o recorte e' feito **fora do browser**, *onde o posso verificar", flush=True)
print("    - e as duas capturas diferem **so'** no `aria-pressed` da vitrine", flush=True)
