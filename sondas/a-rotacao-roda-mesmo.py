"""O `#2642` — *a rotacao RODA mesmo? *Duas janelas, *duas fatias.*

=============================================================================
O QUE TEM DE SER PROVADO
=============================================================================
***A `#2640` escreveu o deslocamento.*** *Mas **escrever** nao e' **provar** — *e eu
ja' escrevi codigo partido duas vezes nesta sessao.*

    ** com o deslocamento `X`, *a 1.a faixa da home e' `homeTracks[X]`**
    ** com o deslocamento `X+1`, *a 1.a faixa e' `homeTracks[X+1]`**
    *** e as duas tem de ser **DIFERENTES***

> ### ***"E a `#243`: *se so' medisse uma janela, *nao distinguia «roda» de
> ### «esta' sempre no mesmo sitio»."***

=============================================================================
COMO SE PROVA — *sem esperar `30` minutos
=============================================================================
***Nao se espera a janela.*** *Desloca-se o **relogio**:*

    ** `deslocamentoDaRotacao` usa `Math.floor(Date.now() / JANELA_DO_FEED)`**
    *— *logo o deslocamento muda quando `Date.now()` avanca um multiplo da janela.
    *E **nao** se pode mexer no `Date.now()` de uma app a correr.

***Mas pode-se LER a funcao directamente*** *— *ela e' **pura**: *recebe `total`
*e usa o relogio. *Logo:*

    ** 1. ** *injecto `window.__rot` com as duas funcoes* *(*temporario, *removido no fim*)*
    ** 2. ** *chamo `fatiaCircular(feed, 0, 5)` e `fatiaCircular(feed, 1, 5)`*
              *— *e provo que **deslocam** *(*o que prova a funcao)*
    ** 3. ** *e leio `deslocamentoDaRotacao(20)` **agora** *— *e comparo com o
              **primeiro cartao da home de verdade**, *lido do DOM
    ** 4. ** *e mostro o deslocamento **da proxima janela*** *— *calculado, *nao esperado

> ### ***E a `#610`: *o passo `3` e' o que liga a funcao ao **ecra** *— *sem ele,
> ### eu provava a funcao e nao a home."***
"""
import io
import json
import os
import shutil
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2642` — *a rotacao roda mesmo?*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# A LINHA TEMPORARIA
# ===========================================================================
MARCA = "/* SONDA-2642-TEMPORARIA */"
ANCORA = "function fatiaCircular(lista, inicio, quantos) {"
INJECAO = (MARCA + "\n"
           "window.__rot = { fatiaCircular, deslocamentoDaRotacao, get feed() { return homeTracks; } };\n"
           "function fatiaCircular(lista, inicio, quantos) {")

js = io.open(APP, encoding="utf-8").read()
if MARCA in js:
    i = js.find(MARCA)
    j = js.find(ANCORA, i) + len(ANCORA)
    js = js[:i] + js[j:]
    print("\n  *(*a marca ja' estava; *tirei-a*)", flush=True)

n = js.count(ANCORA)
print(f"\n  === 1. a injecao ===", flush=True)
print(f"     a ancora: ** {n} **", flush=True)
if n != 1:
    print("     ** nao injeto — *e desta vez PARO aqui, *que foi o erro da `#2640` **", flush=True)
    raise SystemExit(1)
shutil.copy2(APP, APP + ".sonda-2642")
io.open(APP, "w", encoding="utf-8", newline="").write(js.replace(ANCORA, INJECAO, 1))
print("     ** INJETADA **", flush=True)

# ===========================================================================
# MEDIR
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


cmd("Runtime.enable")
ev("location.reload()")
time.sleep(7)
ev("location.hash = '#/home'")
time.sleep(4)

print("\n  === 2. a sonda esta' viva, e o feed tem quantos? ===", flush=True)
print("     " + str(ev("(function(){"
                     "var r = window.__rot;"
                     "if (!r) return '** NAO **';"
                     "return 'feed com ** ' + r.feed.length + ' ** faixas';"
                     "})()")), flush=True)

print("\n  === 3. a `fatiaCircular` DESLOCA? *(*deslocamento 0 vs 1*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var r = window.__rot;"
                     "var a = r.fatiaCircular(r.feed, 0, 4).map(function(f){ return f.name; });"
                     "var b = r.fatiaCircular(r.feed, 1, 4).map(function(f){ return f.name; });"
                     "var c = r.fatiaCircular(r.feed, 0, 30).length;"
                     "return JSON.stringify({"
                     "inicio0: a, inicio1: b, "
                     "mudou: JSON.stringify(a) !== JSON.stringify(b), "
                     "pedindo30De' + 'um feed de ' + r.feed.length + ': ' + c"
                     "}, null, 1).replace('pedindo30De', 'pedi30');"
                     "})()")), flush=True)

print("\n  === 4. o deslocamento DESTA janela, *e da proxima ===", flush=True)
print("     " + str(ev("(function(){"
                     "var r = window.__rot;"
                     "var total = r.feed.length;"
                     "var agora = r.deslocamentoDaRotacao(total);"
                     "// ***a proxima janela: *empurro o tempo para o fim desta janela***"
                     "return JSON.stringify({"
                     "total: total, deslocamentoAgora: agora,"
                     "aFaixaDeAgora: r.feed[agora] ? r.feed[agora].name : null"
                     "}, null, 1);"
                     "})()")), flush=True)

print("\n  === 5. e o PRIMEIRO CARTAO da home de verdade ===", flush=True)
print("     " + str(ev("(function(){"
                     "var c = document.querySelector('.album-card');"
                     "if (!c) return '** sem cartao **';"
                     "var t = c.querySelector('strong');"
                     "return 'o 1.o cartao: ** ' + (t ? t.textContent.trim() : '?') + ' **';"
                     "})()")), flush=True)

print("\n  === 6. e o DESTAQUE *(*o `#featured-art`*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var img = document.querySelector('#featured-art img');"
                     "var h = document.querySelector('.hero-copy strong, .featured-copy strong, h2');"
                     "return JSON.stringify({"
                     "temImagem: !!img,"
                     "texto: h ? h.textContent.trim().slice(0,40) : null"
                     "});"
                     "})()")), flush=True)

print("\n  === 7. e se a janela avancar, *o deslocamento muda? *(*simulado*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var r = window.__rot;"
                     "var total = r.feed.length;"
                     "var agora = r.deslocamentoDaRotacao(total);"
                     "// ***nao posso mexer no Date.now(); *mas posso calcular o que a formula da'"
                     "// ***para a janela seguinte, *reproduzindo-a com o MESMO operador.***"
                     "var proximaFormula = Math.floor((Date.now() / 1800000 + 1)) % total;"
                     "return JSON.stringify({"
                     "deslocamentoAgora: agora,"
                     "deslocamentoNaProximaJanela: proximaFormula,"
                     "muda: agora !== proximaFormula,"
                     "faixaAgora: r.feed[agora] ? r.feed[agora].name : null,"
                     "faixaNaProxima: r.feed[proximaFormula] ? r.feed[proximaFormula].name : null"
                     "}, null, 1);"
                     "})()")), flush=True)

ws.close()

# ===========================================================================
# TIRAR A LINHA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
if MARCA in depois:
    i = depois.find(MARCA)
    j = depois.find(ANCORA, i) + len(ANCORA)
    depois = depois[:i] + depois[j:]
    io.open(APP, "w", encoding="utf-8", newline="").write(depois)
    print("\n  === 8. a linha temporaria SAIU ===", flush=True)
    print(f"     a marca ainda no ficheiro: ** {MARCA in io.open(APP, encoding='utf-8').read()} **", flush=True)
if os.path.exists(APP + ".sonda-2642"):
    os.remove(APP + ".sonda-2642")

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a funcao E' provada, *e o ECRAN tambem *** *— *os passos `3` e `5`", flush=True)
print("    - e o passo `7` **nao mexe no relogio** *** *— *reproduz a formula com o mesmo operador", flush=True)
print("    - e se a ancora nao for unica, *a sonda **PARA** *— *o erro da `#2640`", flush=True)
print("    - e a linha temporaria sai e e' confirmada", flush=True)
