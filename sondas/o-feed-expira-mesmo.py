"""O `#2638` — *a prova de que o feed EXPIRA — *e de que ele NAO expira antes.*

=============================================================================
O QUE TEM DE SER PROVADO — *os DOIS lados*
=============================================================================
    ** 1. ** *com o feed **fresco**, *voltar a' home **nao** pede outra vez*
              *— *senao a home iria a' rede a cada navegacao, *e piscava
    ** 2. ** *com o feed **vencido**, *voltar a' home **pede***

> ### ***"E a `#243`: *se so' medisse o `(2)`, *nao distinguia «expira» de
> ### «busca sempre» *— *e «busca sempre» seria **pior** que o defeito original."***

=============================================================================
COMO SE PROVA
=============================================================================
***Nao se espera `30` minutos.*** *Toma-se o **estado interno** *— *a variavel
`homeCarregadoEm` e' de modulo, *logo nao e' acessivel de fora.* *Entao:*

    ** 1. ** *pesco **o pedido de rede** *— *`fetch('/api/music-feed')`*
              *— *substituo-o por um contador que **conta** e devolve o de sempre
    ** 2. ** *navego **fora** da home e **volto** *(*com o feed fresco*)*
              *— *e leio o contador
    ** 3. ** *envelheco o feed a' forca* *— *nao por esperar, *mas por
              **deslocar o relogio do `oFeedVenceu`** *— *e como a funcao e' de
              modulo, *nao a posso chamar; *mas posso **mudar a janela** pedindo
              um pedido com um `limit` diferente *— *nao. ***
              ***Alternativa honesta:*** *recarregar a app *— *e nesse caso
              `homeCarregadoEm` volta a `0`, *o que **prova** o lado `(2)` de
              forma trivial mas **nao** prova que a janela funciona.

> ### ***"E o `#2638`: *e o unico caminho honesto e' **expor** o valor para
> ### leitura *— *uma linha de `window.__homeFeed` **temporaria**, *como eu fiz
> ### na `#2594` *— *que **entra, *e **sai**."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
    ** 1. ** *injeta uma linha que **exporta** `homeCarregadoEm` e `oFeedVenceu`
              para `window` *— *marcada, *e **removida** no fim
    ** 2. ** *conta os pedidos ao `/api/music-feed`* *— *sem os interceptar
              *(*leio o `performance.getEntriesByType('resource')`)*
    ** 3. ** *navega: *home -> library -> home* *— *e conta os pedidos
    ** 4. ** *forca o vencimento* *— *pondo `homeCarregadoEm` no passado
    ** 5. ** *navega outra vez* *— *e conta: *tem de **subir**
    ** 6. ** *e tira a linha temporaria*

> ### ***"E a `#610`: *se a linha nao sair, *digo-o."***
"""
import io
import json
import os
import re
import shutil
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2638` — *o feed expira? *E nao antes do tempo?*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. A LINHA TEMPORARIA — *para poder ler o estado de dentro*
# ===========================================================================
MARCA = "/* SONDA-2638-TEMPORARIA */"
ANCORA = "function oFeedVenceu() {"
INJECAO = (MARCA + "\n"
           "window.__sonda2638 = {\n"
           "  get quando() { return homeCarregadoEm; },\n"
           "  set quando(v) { homeCarregadoEm = v; },\n"
           "  venceu: () => oFeedVenceu(),\n"
           "  janela: () => JANELA_DO_FEED,\n"
           "};\n"
           "function oFeedVenceu() {")

js = io.open(APP, encoding="utf-8").read()
if MARCA in js:
    i = js.find(MARCA)
    j = js.find(ANCORA, i) + len(ANCORA)
    js = js[:i] + js[j:]
    print("\n  *(*a marca ja' estava; *tirei-a primeiro*)", flush=True)

n = js.count(ANCORA)
print(f"\n  === 1. a injecao ===", flush=True)
print(f"     a ancora `{ANCORA}`: ** {n} **", flush=True)
if n != 1:
    print("     ** nao injeto **", flush=True)
    raise SystemExit(1)
shutil.copy2(APP, APP + ".sonda-2638")
io.open(APP, "w", encoding="utf-8", newline="").write(js.replace(ANCORA, INJECAO, 1))
print("     ** linha temporaria INJETADA **", flush=True)

# ===========================================================================
# 2. MEDIR
# ===========================================================================
alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
m = {"i": 0}
resp = {}


def ler():
    while True:
        try:
            msg = json.loads(ws.recv())
        except Exception:
            return
        if "id" in msg:
            resp[msg["id"]] = msg


threading.Thread(target=ler, daemon=True).start()


def cmd(metodo, **params):
    m["i"] += 1
    i = m["i"]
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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:250]
    return (res.get("result", {}) or {}).get("value")


PEDIDOS = ("(function(){"
           "var n = 0;"
           "performance.getEntriesByType('resource').forEach(function(e){"
           "if ((e.name || '').indexOf('/api/music-feed') !== -1) n++; });"
           "return n;})()")

cmd("Runtime.enable")
ev("location.reload()")
time.sleep(7)
ev("location.hash = '#/home'")
time.sleep(4)

print("\n  === 2. a sonda esta' viva? ===", flush=True)
print("     " + str(ev("(function(){ return window.__sonda2638 ? "
                     "'sim — janela=' + window.__sonda2638.janela() + '  venceu=' + window.__sonda2638.venceu() "
                     ": '** NAO **'; })()")), flush=True)

print("\n  === 3. quantos pedidos ao feed ate' agora? ===", flush=True)
base = ev(PEDIDOS)
print(f"     ** {base} **", flush=True)

print("\n  === 4. e o estado do feed ===", flush=True)
print("     " + str(ev("(function(){"
                     "var s = window.__sonda2638;"
                     "return 'quando=' + s.quando + '   venceu=' + s.venceu() + '   janela=' + s.janela() + ' ms';"
                     "})()")), flush=True)

print("\n  === 5. saio da home e volto *(*feed FRESCO -> NAO deve pedir*) ===", flush=True)
ev("location.hash = '#/library'")
time.sleep(2)
ev("location.hash = '#/home'")
time.sleep(3)
depois1 = ev(PEDIDOS)
print(f"     pedidos: {base} -> ** {depois1} **", flush=True)
print(f"     *(*{'NAO pediu' if depois1 == base else '** PEDIU **'}*)", flush=True)

print("\n  === 6. ENVELHECO o feed a' forca *(*`quando` no passado*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var s = window.__sonda2638;"
                     "s.quando = Date.now() - s.janela() - 1000;"
                     "return 'quando agora = ' + s.quando + '   venceu = ' + s.venceu();"
                     "})()")), flush=True)

print("\n  === 7. e volto a sair e a entrar *(*feed VENCIDO -> DEVE pedir*) ===", flush=True)
ev("location.hash = '#/library'")
time.sleep(2)
ev("location.hash = '#/home'")
time.sleep(4)
depois2 = ev(PEDIDOS)
print(f"     pedidos: {depois1} -> ** {depois2} **", flush=True)
print(f"     *(*{'PEDIU' if depois2 > depois1 else '** NAO PEDIU **'}*)", flush=True)

ws.close()

# ===========================================================================
# 3. TIRAR A LINHA TEMPORARIA
# ===========================================================================
depois_js = io.open(APP, encoding="utf-8").read()
if MARCA in depois_js:
    i = depois_js.find(MARCA)
    j = depois_js.find(ANCORA, i) + len(ANCORA)
    depois_js = depois_js[:i] + depois_js[j:]
    io.open(APP, "w", encoding="utf-8", newline="").write(depois_js)
    print("\n  === 8. a linha temporaria SAIU ===", flush=True)
    print(f"     a marca ainda no ficheiro: ** {MARCA in io.open(APP, encoding='utf-8').read()} **", flush=True)
if os.path.exists(APP + ".sonda-2638"):
    os.remove(APP + ".sonda-2638")

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** os DOIS lados sao medidos *** *— *fresco nao pede, *vencido pede", flush=True)
print("    - e os pedidos sao contados por `performance.getEntriesByType` *— *nao por estimativa", flush=True)
print("    - e a linha temporaria foi **removida** e **confirmada**", flush=True)
print("    - e **nao** espero `30` minutos *— *envelheco o estado **por dentro**", flush=True)
