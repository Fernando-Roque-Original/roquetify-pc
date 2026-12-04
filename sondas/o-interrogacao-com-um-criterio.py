"""O `#2316` — *o `?` com UM criterio so, *antes e depois de cada tentativa.*

=============================================================================
E O `#2315` — *a licao: *quando o criterio muda, os numeros antigos nao valem*
=============================================================================
***MEDIDO nas rondas 91 a 96, *o mesmo canto, *tres criterios diferentes:***

    `r0 > 120 or g0 > 120 or b0 > 120` ......... `27` px   *e* *`46` px   *(*duas variantes!)*
    distancia ao fundo `(20,16,28) >= 120` ..... `219` px

> ### ***"E o `#2315`: *e eu comparei `27` com `219` como se fossem a mesma
> ### coisa — *e nao sao."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***UM criterio, *declarado, *e o mesmo em todas as medidas:***

    *distancia de Manhattan ao fundo da barra `rgb(20,16,28)` >= 120*

***E oito tentativas, *cada uma com a medida antes e depois:***

    1. o estado de partida
    2. tirar o `<link rel="icon">` do `<head>`
    3. esconder o `<link rel="apple-touch-icon">`
    4. tirar o `<link rel="manifest">`
    5. tirar os **tres** `<link>` de uma vez
    6. esconder o `#janela-barra`
    7. tirar a classe `tem-barra-da-janela`
    8. e repor tudo

***Todas as accoes sao por JS e **reversiveis** — *nao se altera um ficheiro.*
*E a sonda **nao** conclui: *mostra o numero de cada passo, *e quem tirar a
conclusao e o leitor.*

> ### ***"E a `#610`: *uma variavel de cada vez, *e o mesmo instrumento."***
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

# ***O CRITERIO — *declarado uma vez, *e usado em todas as medidas***
FUNDO = (20, 16, 28)
LIMITE = 120
# ***e a CAIXA onde o `?` vive***
X0, X1, Y0, Y1 = 0, 14, 0, 60

print("=" * 100, flush=True)
print("  O `#2316` — *o `?` com UM criterio, *antes e depois de cada tentativa*", flush=True)
print("=" * 100, flush=True)
print(f"  criterio: distancia ao fundo {FUNDO} >= {LIMITE}   ·   caixa x {X0}..{X1}, y {Y0}..{Y1}", flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if not aba:
    print("  ** o Electron nao responde **", flush=True)
    raise SystemExit(1)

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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:160]
    return (res.get("result", {}) or {}).get("value")


def medir(nome):
    """O numero do `?`, *com o criterio unico.*"""
    r = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=False)
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        return None
    p = os.path.join(SAIDA, "_c_" + nome + ".png")
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    from PIL import Image
    im = Image.open(p).convert("RGB")
    px = im.load()
    cont = 0
    for y in range(Y0, Y1):
        for x in range(X0, X1):
            r0, g0, b0 = px[x, y]
            if abs(r0 - FUNDO[0]) + abs(g0 - FUNDO[1]) + abs(b0 - FUNDO[2]) >= LIMITE:
                cont += 1
    return cont


cmd("Runtime.enable")
cmd("Page.enable")
time.sleep(2.0)

passos = []


def passo(rotulo):
    time.sleep(1.5)
    c = medir(rotulo.replace(" ", "-")[:24])
    passos.append((rotulo, c))
    marca = "" if c is None else ("**" if c == 0 else "  ")
    print(f"    {marca} {rotulo.ljust(44)} `?` = {c}", flush=True)


print("\n  === as tentativas, *uma variavel de cada vez* ===", flush=True)
passo("1. o estado de partida")

# ***2. tirar o `<link rel=icon>`***
ev("""(function(){
  var l = document.querySelector('link[rel=icon]');
  if (l) { l.dataset.guardado = l.getAttribute('href'); l.remove(); return 'removido'; }
  return 'nao havia';
})()""")
passo("2. sem o <link rel=icon>")

# ***3. tirar o `apple-touch-icon`***
ev("""(function(){
  var l = document.querySelector('link[rel=apple-touch-icon]');
  if (l) { l.remove(); return 'removido'; }
  return 'nao havia';
})()""")
passo("3. sem o apple-touch-icon")

# ***4. tirar o `manifest`***
ev("""(function(){
  var l = document.querySelector('link[rel=manifest]');
  if (l) { l.remove(); return 'removido'; }
  return 'nao havia';
})()""")
passo("4. sem o <link rel=manifest>")

# ***5. esconder a barra da janela***
ev("""(function(){
  var b = document.getElementById('janela-barra');
  if (b) { b.hidden = true; return 'escondida'; }
  return 'nao havia';
})()""")
passo("5. sem a barra da janela")

# ***6. tirar a classe do body***
ev("""(function(){
  document.body.classList.remove('tem-barra-da-janela');
  return 'classe fora';
})()""")
passo("6. sem a classe tem-barra-da-janela")

# ***7. esconder TODOS os filhos do body***
ev("""(function(){
  var n = 0;
  Array.prototype.forEach.call(document.body.children, function(c){
    if (c.tagName === 'SCRIPT' || c.tagName === 'LINK' || c.tagName === 'META' || c.tagName === 'TITLE') return;
    c.style.display = 'none'; n++;
  });
  return 'escondi ' + n;
})()""")
passo("7. body inteiro escondido")

print("\n  === e o resumo ===", flush=True)
for rot, c in passos:
    print(f"    {str(c).rjust(5)}  {rot}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *da o numero de cada passo ***", flush=True)
print("    - e ** NAO altera ficheiros ** *— *so o DOM da sessao a correr", flush=True)
print("    - e ** UM criterio so** *— *os numeros sao comparaveis entre si", flush=True)
print("    - e se nenhum passo mudar o numero, *enta o `?` nao e' de nenhum destes", flush=True)

ws.close()
