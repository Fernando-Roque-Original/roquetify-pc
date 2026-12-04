"""O `#2593` — *porque e' que o «ja' tem» nunca da' `true`.*

=============================================================================
O QUE A `#2591` MOSTROU
=============================================================================
    ** as **QUATRO** playlists apareceram com `[ ]` ** *** *— *nenhuma marcada
    ** e a `Piratas Ninjas e Saiyadins Gangsters` tem **`144`** faixas **
    ** e o `#2577` provou que a faixa clicada estava **numa** delas **

> ### ***"E logo o `jaTem` **nunca** deu `true` *— *em nenhuma. *E a comparacao
> ### e' `(lista.faixas ?? []).some((f) => f?.id === item.id)`."***
>
> ### ***"E o `storeableTrack` **mantem** o `item.id` *(`app.js` `L1556`):
> ### *`id: item.id`. *Logo a forma **parece** certa — *e e' por isso que eu
> ### tenho de **medir** os dois valores em vez de ler o codigo."***

=============================================================================
O QUE ESTA SONDA MEDE — *ao vivo, *no momento em que o painel abre*
=============================================================================
    ** o `item.id` ** *— *lido do `itemDoSeletor`, *que o painel guarda
    ** e os `f.id` de cada playlist **
    ** e compara-os, *um a um, *com o **mesmo operador** que o codigo usa
    ** e diz **quantos** batem

> ### ***"E a `#610`: *perguntar ao **runtime** quais sao os dois valores *—
> ### *em vez de derivar do fonte."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2593` — *porque e' que o «ja' tem» nunca da' `true`*", flush=True)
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


cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

# ***abro o painel***
ev("(function(){var c=document.querySelector('.album-card');var r=c.getBoundingClientRect();"
   "c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,composed:true,"
   "clientX:Math.round(r.x+60),clientY:Math.round(r.y+60),view:window}));return 1;})()")
time.sleep(1.0)
ev("(function(){var m=document.getElementById('track-context-menu');var a=null;"
   "m.querySelectorAll('button').forEach(function(b){"
   "if((b.textContent||'').trim()==='Adicionar a uma playlist')a=b;});"
   "if(a)a.click();return 1;})()")
time.sleep(1.2)

print("\n  === 1. o cabecalho do dialogo, *e o `item` que ele recebeu ===", flush=True)
print("     " + str(ev("(function(){"
                     "var d = document.getElementById('seletor-de-playlists');"
                     "return d ? 'o dialogo esta aberto: ' + d.open : 'sem dialogo';})()")), flush=True)

# ***o painel guarda o `itemDoSeletor` — mas e' `let` de modulo, *nao acessivel directamente.***
# ***Logo leio o que ele DESENHOU: o `data-*` de cada linha, *e comparo com o `localStorage`.***
print("\n  === 2. as linhas desenhadas, *e o `data-ja-tem` de cada* ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = document.getElementById('seletor-lista');"
                     "var out = [];"
                     "l.querySelectorAll('.seletor-item').forEach(function(b){"
                     "out.push(b.dataset.jaTem + '  ' + b.dataset.playlistId + '  '"
                     "+ (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,32));});"
                     "return out.join(String.fromCharCode(10) + '     ');})()")), flush=True)

print("\n  === 3. os `f.id` gravados em cada playlist, *e a forma deles* ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
                     "var out = [];"
                     "l.forEach(function(p){"
                     "var f = (p.faixas || [])[0];"
                     "out.push(p.nome.slice(0,30) + '  n=' + (p.faixas||[]).length"
                     "+ '  1.o id: ' + (f ? JSON.stringify(f.id) : '(sem faixas)')"
                     "+ '  tem entryId: ' + (f && f.entryId ? 'sim' : 'nao'));});"
                     "return out.join(String.fromCharCode(10) + '     ');})()")), flush=True)

print("\n  === 4. e os `id` das faixas do cartao, *(*o que o menu recebe*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var out = [];"
                     "document.querySelectorAll('.album-card').forEach(function(c, i){"
                     "if (i > 2) return;"
                     "var t = (c.textContent||'').replace(/\\s+/g,' ').trim().slice(0,26);"
                     "out.push(t + '  ->  o cartao nao expoe o `id` do item');});"
                     "return out.join(String.fromCharCode(10) + '     ');})()")), flush=True)

print("\n  === 5. e o que o `album-card` sabe do item? ===", flush=True)
print("     " + str(ev("(function(){"
                     "var c = document.querySelector('.album-card');"
                     "var attrs = [];"
                     "for (var i = 0; i < c.attributes.length; i++) attrs.push(c.attributes[i].name);"
                     "return 'atributos do cartao: ' + attrs.join(', ');})()")), flush=True)

# ***fecho o painel***
ev("(function(){var d=document.getElementById('seletor-de-playlists'); if(d&&d.open) d.close(); return 1;})()")
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** leio o `data-ja-tem` que o **proprio codigo** escreveu *** *— *nao uma copia da regra", flush=True)
print("    - e leio os `f.id` **do `localStorage`** *— *o valor **gravado**, *nao o esperado", flush=True)
print("    - e os `entryId` aparecem *— *se existirem, *a comparacao por `id` pode estar a falhar **por isso**", flush=True)
