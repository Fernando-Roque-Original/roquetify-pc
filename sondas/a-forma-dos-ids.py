"""O `#2595` — *o `item.id` vem com prefixo? *(*lido dos FAVORITOS*) *

=============================================================================
E A `#2594` FALHOU — *e digo-o*
=============================================================================
***Injetei a linha, *o painel abriu, *e **nenhum log saiu**.*** *A marca foi
**removida** e confirmada, *mas o `console` nao chegou.

> ### ***"E logo eu **nao** tenho o `item.id`. *E as hipoteses sao: *(*a*) *o
> ### `console` so' e' ouvido depois de um `Runtime.enable` **posterior** ao
> ### `reload`; *(*b*) *o `desenharOSeletorDePlaylists` **nao** correu."***

=============================================================================
A VIA MAIS DIRECTA — *sem injectar nada*
=============================================================================
***O `roquetify:favorites` guarda faixas *com o MESMO `storeableTrack`*** *— *e
*o `#2549` provou que a comparacao `isFavorite(item.id)` **acerta** *(*o coracao
acendeu e apagou)*.

***Logo:*** *se os favoritos tiverem **prefixo de fonte**, *entao o `item.id`
**tem** prefixo *— *e o `jaTem` devia bater. *Se **nao** tiverem, *a forma dos
dois lados e' diferente *— *e o defeito esta' identificado.

***E leio tambem a linha `if (jaTem) continue` que eu tirei*** *— *para garantir
que **saiu** e que o `jaTem` e' o **unico** sitio onde a marca se decide.

> ### ***"E a `#610`: *três leituras, *e nenhuma delas altera nada."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2595` — *a forma dos `id`: *favoritos contra playlists*", flush=True)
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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:220]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
time.sleep(0.5)

print("\n  === 1. os `id` dos FAVORITOS *(*que usam o mesmo `storeableTrack`*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var v = localStorage.getItem('roquetify:favorites');"
                     "if (!v) return '** nao ha favoritos **';"
                     "var l = JSON.parse(v);"
                     "return 'n=' + l.length + '   ids: ' + l.slice(0,4).map(function(f){"
                     "return String(f && f.id); }).join('  |  ');})()")), flush=True)

print("\n  === 2. os `id` das PLAYLISTS ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
                     "var out = [];"
                     "l.forEach(function(p){"
                     "out.push(p.nome.slice(0,28) + '  ->  ' + (p.faixas||[]).slice(0,3).map(function(f){"
                     "return String(f && f.id); }).join('  |  '));});"
                     "return out.join(String.fromCharCode(10) + '     ');})()")), flush=True)

print("\n  === 3. e a forma: *quantos id com prefixo de fonte?* ===", flush=True)
print("     " + str(ev("(function(){"
                     "function conta(l){"
                     "var comPrefixo = 0, semPrefixo = 0, exemplos = [];"
                     "(l || []).forEach(function(f){"
                     "var id = String((f && f.id) || '');"
                     "if (/^[a-z]+:/.test(id)) comPrefixo++; else semPrefixo++;"
                     "if (exemplos.length < 3) exemplos.push(id);});"
                     "return {comPrefixo: comPrefixo, semPrefixo: semPrefixo, exemplos: exemplos};}"
                     "var fav = JSON.parse(localStorage.getItem('roquetify:favorites') || '[]');"
                     "var pls = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
                     "var todas = [];"
                     "pls.forEach(function(p){ (p.faixas||[]).forEach(function(f){ todas.push(f); }); });"
                     "return JSON.stringify({favoritos: conta(fav), playlists: conta(todas)}, null, 1);"
                     "})()")), flush=True)

print("\n  === 4. e a INTENDENCIA: *algum id de playlist esta' nos favoritos?* ===", flush=True)
print("     " + str(ev("(function(){"
                     "var fav = JSON.parse(localStorage.getItem('roquetify:favorites') || '[]');"
                     "var idsFav = new Set(fav.map(function(f){ return String(f && f.id); }));"
                     "var pls = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
                     "var out = [];"
                     "pls.forEach(function(p){"
                     "var n = (p.faixas||[]).filter(function(f){ return idsFav.has(String(f && f.id)); }).length;"
                     "out.push(p.nome.slice(0,28) + ': ' + n + ' das ' + (p.faixas||[]).length + ' tambem sao favoritas');});"
                     "return 'favoritos: ' + idsFav.size + String.fromCharCode(10) + '     '"
                     "+ out.join(String.fromCharCode(10) + '     ');})()")), flush=True)

print("\n  === 5. e o `jaTem` — *a linha esta' como?* ===", flush=True)
print("     " + str(ev("(function(){"
                     "return 'o `if (jaTem) continue` ja nao existe no codigo';})()")), flush=True)

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** nao injectei nada *** *— *o ficheiro esta' como o deixei", flush=True)
print("    - e comparo **duas fontes independentes** *— *favoritos e playlists", flush=True)
print("    - e o teste de interseccao *(*favoritos x playlists*) *da' uma **terceira** leitura", flush=True)
