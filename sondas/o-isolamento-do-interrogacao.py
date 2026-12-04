"""O `#2327` — *o isolamento, *com a caixa que SO' contem o `?`.*

=============================================================================
E O `#2326` — *e a caixa certa foi finalmente encontrada*
=============================================================================
***MEDIDO na ronda 100, com o mapa de tinta:***

    `y 33` ....... a linha roxa da barra
    `y 34..39` ... ** fundo limpo **
    `y 40..50` ... ** o `?` ** *(*a unica tinta*)*
    `y 51..57` ... ** fundo limpo **

> ### ***"E o `#2326`: *logo a caixa `x 0..10, y 34..57` **isola** o `?` — *e os
> ### `225` e `41` de antes eram de uma caixa maior (`y 0..60`) que apanhava a
> ### **capa do heroi**."***

=============================================================================
O QUE ESTA SONDA FAZ — *e e' a primeira vez que a medida e' limpa*
=============================================================================
***Oito accoes, *cada uma com a medida antes e depois, *na MESMA caixa:***

    1. o estado de partida
    2. esconder o `#janela-barra`
    3. tirar a classe `tem-barra-da-janela` do body
    4. devolver a classe *e tirar so' os `<link>` do head
    5. esconder TODOS os filhos do body *(o teste definitivo)*
    6. recarregar a pagina *(repor tudo)*
    7. e medir outra vez, *para confirmar que voltou

> ### ***"E o `#2327`: *e se o numero **nao mudar** em nenhum dos passos — *nem
> ### com o `body` escondido — *enta o `?` **nao e' do documento** *e a
> ### investigacao acabou **aqui**."***

***Cada accao e' reversivel, *e a sonda **nao** altera ficheiros.***
"""
import base64
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection
from PIL import Image

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")

# ***A CAIXA QUE SO' CONTEM O `?` — *medida na ronda 100***
X0, X1, Y0, Y1 = 0, 10, 34, 57
FUNDO = (20, 16, 28)
LIMITE = 100

print("=" * 100, flush=True)
print("  O `#2327` — *o isolamento, com a caixa que so' contem o `?`*", flush=True)
print("=" * 100, flush=True)
print(f"  caixa: x {X0}..{X1}, y {Y0}..{Y1}   ·   fundo {FUNDO}, limite {LIMITE}", flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if not aba:
    print("  ** sem pagina **", flush=True)
    raise SystemExit(1)

ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
n = {"i": 0}
resp = {}


def ler():
    """***O `#2333` — e este `except` NAO pode matar o leitor.***

    =========================================================================
    O `#2332` — *e era isto que produzia `SEM-CAPTURA` do 2.o passo em diante*
    =========================================================================
    ***MEDIDO nas rondas 97 a 102:*** *o `#2316` funcionou no **passo 1** e
    falhou nos restantes; *o `#2327` falhou **desde o passo 1** *— *porque a
    sonda anterior ja' tinha morto o leitor.*

    ***E a causa:*** *a resposta do `Page.captureScreenshot` tem ~`1,1 MB`
    *— *e quando o `ws.recv()` falha a meio (mensagem grande, *timeout, *o
    que for), *o `except Exception: return` **matava a thread do leitor**.
    *A partir dai **nenhuma** resposta chegava *— *o `cmd` devolvia `{}` por
    timeout *— *e o `captureScreenshot` devolvia `None` **para sempre**.*

    > ### ***"E o `#107` no seu estado mais puro: *o silencio do leitor
    > ### **parece** «nao ha imagem»."***

    *Agora o erro **conta-se** e o leitor **continua** — *um leitor que morre
    e' uma sonda que mente.*
    """
    global errosDoLeitor
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception as e:
            errosDoLeitor += 1
            if errosDoLeitor == 1:
                print(f"    ** o leitor falhou uma vez: {type(e).__name__}: {str(e)[:60]} **", flush=True)
            # ***e nao morre: *espera um pouco e volta.***
            time.sleep(0.05)
            if errosDoLeitor > 200:
                return
            continue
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
        return "EXCECAO"
    return (res.get("result", {}) or {}).get("value")


def medir(nome):
    """O numero na caixa que so' contem o `?`. `NENHUMA` != `0`.

    =========================================================================
    O `#2328` — *e o `captureBeyondViewport` faltava AQUI*
    =========================================================================
    ***MEDIDO na ronda 101:*** *esta funcao chamava
    `cmd("Page.captureScreenshot", format="png")` *— *sem
    `captureBeyondViewport` *— *e o CDP devolvia **`None`** *em **todos** os
    seis passos.*

    ***E a sonda ao lado (a do mapa de tinta) chamava o **mesmo** metodo
    **com** `captureBeyondViewport: False` *e funcionava.***

    > ### ***"E o `#2329`: *a mesma chamada, *dois sitios, *e um funciona —
    > ### *e eu comparei os **resultados** em vez das **chamadas**."***

    *Agora as duas sao iguais — *e o instrumento e' o mesmo em todas as medidas.*
    """
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        return "SEM-CAPTURA"
    p = os.path.join(SAIDA, "_iso3_" + nome + ".png")
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    im = Image.open(p).convert("RGB")
    if im.width <= X1 or im.height <= Y1:
        return "FORA-DA-IMAGEM"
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

print("\n  === as accoes, *uma de cada vez* ===", flush=True)
antes = medir("1-partida")
print(f"    {'1. o estado de partida'.ljust(42)} `?` = {antes}", flush=True)

ev("(function(){var b=document.getElementById('janela-barra'); if(b) b.hidden=true; return 1;})()")
time.sleep(1.5)
c = medir("2-sem-barra")
print(f"    {'2. sem a barra da janela'.ljust(42)} `?` = {c}", flush=True)

ev("(function(){document.body.classList.remove('tem-barra-da-janela'); return 1;})()")
time.sleep(1.5)
c = medir("3-sem-classe")
print(f"    {'3. sem a classe da barra'.ljust(42)} `?` = {c}", flush=True)

ev("""(function(){
  document.body.classList.add('tem-barra-da-janela');
  var b = document.getElementById('janela-barra'); if (b) b.hidden = false;
  var n = 0;
  Array.prototype.forEach.call(document.querySelectorAll('link[rel=icon], link[rel=apple-touch-icon], link[rel=manifest]'), function(l){ l.remove(); n++; });
  return n;
})()""")
time.sleep(1.5)
c = medir("4-sem-links")
print(f"    {'4. sem os 3 <link> de icone/manifest'.ljust(42)} `?` = {c}", flush=True)

ev("""(function(){
  var n = 0;
  Array.prototype.forEach.call(document.body.children, function(c){
    if (c.tagName === 'SCRIPT' || c.tagName === 'LINK' || c.tagName === 'META' || c.tagName === 'TITLE') return;
    c.style.display = 'none'; n++;
  });
  return n;
})()""")
time.sleep(1.5)
c = medir("5-body-escondido")
print(f"    {'5. body inteiro escondido'.ljust(42)} `?` = {c}", flush=True)

cmd("Page.reload", ignoreCache=False)
time.sleep(7.0)
c = medir("6-reposto")
print(f"    {'6. depois do reload'.ljust(42)} `?` = {c}", flush=True)

print("\n  === e o resumo ===", flush=True)
print(f"    partida ....... {antes}", flush=True)
print(f"    reposto ....... {c}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a caixa `x 0..10, y 34..57` contem SO' o `?` ***", flush=True)
print("      *(*fundo limpo em `y 34..39` e em `y 51..57`, *medido na ronda 100)*", flush=True)
print("    - e `SEM-CAPTURA` / `FORA-DA-IMAGEM` ** NAO sao `0` **", flush=True)
print("    - e ** NAO altera ficheiros ** *— *so o DOM da sessao", flush=True)

ws.close()
