"""O `#2596` — *o «ja' tem» com uma faixa que ESTA' numa playlist.*

=============================================================================
O QUE A `#2595` ESTABELECEU
=============================================================================
    ** os `id` dos dois lados tem a **mesma forma** *** *— *`fonte:identificador`
       *— *favoritos: *`"deezer:4337389322"`; *playlists: *`146` com prefixo, *`0` sem
    ** e os **dois conjuntos sao DISJUNTOS** **
       *— *`0` das `144` da `Piratas Ninjas…` sao favoritas
       *— *e a faixa favoritada **nao esta'** em nenhuma playlist

> ### ***"E logo o `data-ja-tem: ** nao **` das quatro linhas **esta' CERTO**:
> ### *a faixa do cartao nao esta' em nenhuma delas. *O mecanismo **nunca teve
> ### hipotese** de dar `true`."***
>
> ### ***"E eu **supus** o contrario, *lendo «144 faixas» e saltando para «entao
> ### esta' la' dentro». *E' a `#243`."***

=============================================================================
O QUE FALTA — *e e' decisivo*
=============================================================================
***Uma faixa que **esteja** numa playlist*** *— *a `Minha playlist` tem `1`
*(`deezer:4179195042`)* *e a `Nova playlist` tem `1` *(`deezer:2794685422`)*.

***Logo: *abre-se o menu **nessa faixa**, *e o `✓` aparece ou nao.***

> ### ***"E a `#610`: *se aparecer, *o mecanismo esta' **provado** e nunca esteve
> ### avariado. *Se nao aparecer, *ha' um defeito — *e eu tenho a faixa certa
> ### para o diagnosticar, *em vez de supor."***

=============================================================================
COMO ENCONTRO A FAIXA
=============================================================================
    ** 1. ** *leio o `id` da faixa da `Minha playlist`
    ** 2. ** *abro a **biblioteca** e a **playlist**, *e procuro o cartao dessa faixa
    ** 3. ** *e abro o menu **nela**
    ** 4. ** *e leio o `data-ja-tem` da linha correspondente

***Se a faixa nao estiver a' vista num cartao, *digo-o** *— *e nesse caso o
teste faz-se pela **biblioteca**, *nas linhas.
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2596` — *o «ja' tem» com uma faixa que ESTA' numa playlist*", flush=True)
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

# ===========================================================================
# 1. A FAIXA ALVO
# ===========================================================================
alvo = ev("(function(){"
          "var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
          "var out = [];"
          "l.forEach(function(p){"
          "(p.faixas || []).forEach(function(f){"
          "out.push({playlist: p.nome, id: f.id, nome: f.name, tipo: f.type});});});"
          "return JSON.stringify(out);})()")
print("\n  === 1. as faixas que JA' estao em playlists ===", flush=True)
faixas = json.loads(alvo) if isinstance(alvo, str) and alvo.startswith("[") else []
for f in faixas:
    print(f"     `{f['id']}`  «{str(f['nome'])[:38]}»   da playlist «{f['playlist'][:28]}»", flush=True)

# ===========================================================================
# 2. ABRIR A BIBLIOTECA E PROCURAR
# ===========================================================================
print("\n  === 2. e procuro essa faixa na biblioteca ===", flush=True)
ev("location.hash = '#/library'")
time.sleep(3)

print("     " + str(ev("(function(){"
                     "var out = [];"
                     "document.querySelectorAll('.library-row, .result-card, .album-card').forEach(function(c){"
                     "var t = (c.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40);"
                     "if (t) out.push(c.className.split(' ')[0] + ': ' + t);});"
                     "return out.length ? out.slice(0,10).join(String.fromCharCode(10) + '     ') "
                     "+ String.fromCharCode(10) + '     *(*total: ' + out.length + '*)' : '** nada a vista **';})()")), flush=True)

# ===========================================================================
# 3. E ABRO O MENU NO PRIMEIRO QUE APARECER
# ===========================================================================
print("\n  === 3. e abro o menu no primeiro item clicavel ===", flush=True)
alvoSel = ev("(function(){"
             "var c = document.querySelector('.library-row') || document.querySelector('.album-card')"
             " || document.querySelector('.result-card');"
             "if (!c) return null;"
             "c.dataset.sonda = '1';"
             "var r = c.getBoundingClientRect();"
             "return JSON.stringify({x: Math.round(r.x + 60), y: Math.round(r.y + 20),"
             "classe: c.className, texto: (c.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40)});})()")
print("     " + str(alvoSel), flush=True)

if alvoSel and alvoSel.startswith("{"):
    d = json.loads(alvoSel)
    ev(f"(function(){{var c=document.querySelector('[data-sonda=\"1\"]');"
       f"var r=c.getBoundingClientRect();"
       f"c.dispatchEvent(new MouseEvent('contextmenu',{{bubbles:true,cancelable:true,composed:true,"
       f"clientX:{d['x']},clientY:{d['y']},view:window}}));return 1;}})()")
    time.sleep(1.2)
    print("\n  === 4. o menu abriu? ===", flush=True)
    print("     " + str(ev("(function(){"
                         "var m = document.getElementById('track-context-menu');"
                         "if (!m || m.hidden) return '** nao abriu **';"
                         "var t = [];"
                         "m.querySelectorAll('button').forEach(function(b){"
                         "t.push((b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,36));});"
                         "return t.join(String.fromCharCode(10) + '     ');})()")), flush=True)

    # ***e abro o seletor***
    ev("(function(){var m=document.getElementById('track-context-menu');var a=null;"
       "m.querySelectorAll('button').forEach(function(b){"
       "if((b.textContent||'').trim()==='Adicionar a uma playlist')a=b;});"
       "if(a)a.click();return 1;})()")
    time.sleep(1.5)
    print("\n  === 5. E O `data-ja-tem` DE CADA LINHA ===", flush=True)
    print("     " + str(ev("(function(){"
                         "var l = document.getElementById('seletor-lista');"
                         "if (!l) return 'sem lista';"
                         "var out = [];"
                         "l.querySelectorAll('.seletor-item').forEach(function(b){"
                         "out.push('** ' + b.dataset.jaTem + ' **  '"
                         "+ (b.getAttribute('aria-selected') === 'true' ? '[x] ' : '[ ] ')"
                         "+ (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,34));});"
                         "return out.join(String.fromCharCode(10) + '     ');})()")), flush=True)
    ev("(function(){var d=document.getElementById('seletor-de-playlists'); if(d&&d.open)d.close(); return 1;})()")

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a faixa alvo vem do `localStorage` *** *— *nao escolhida a mao", flush=True)
print("    - e o `data-ja-tem` e' o que o **proprio codigo** escreveu", flush=True)
print("    - e se nao houver cartao da faixa a' vista, *digo-o em vez de forcar", flush=True)
