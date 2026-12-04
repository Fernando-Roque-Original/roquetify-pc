"""O `#2591` — *a prova de ponta a ponta: *adicionar uma faixa pelo seletor.*

=============================================================================
O QUE FALTA PROVAR
=============================================================================
***Ja' esta' medido:*** *o menu (`#2577`), *o painel (`#2588`), *a escala
*(`#2572`), *e as duas causas do `0x0` *(`#2586`, *`#2587`).

***E o que **nao** esta':*** *que clicar numa playlist **faixa de verdade**
*— *e que a lista marca as que **ja' tem**.

> ### ***"E a `#610`: *o caminho completo *— *abrir, *ver o estado, *clicar,
> ### *e **medir o `localStorage` antes e depois**."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2591` — *adicionar uma faixa pelo seletor, *de ponta a ponta*", flush=True)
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

ESTADO = """(function(){
  var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  return l.map(function(p){ return p.nome + '=' + ((p.faixas||[]).length); }).join('  |  ');
})()"""

print("\n  === 1. o estado ANTES ===", flush=True)
print("     " + str(ev(ESTADO)), flush=True)

# ***abro o menu no cartao***
ev("(function(){var c=document.querySelector('.album-card');var r=c.getBoundingClientRect();"
   "c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,composed:true,"
   "clientX:Math.round(r.x+60),clientY:Math.round(r.y+60),view:window}));return 1;})()")
time.sleep(1.0)
# ***e clico na accao unica***
ev("(function(){var m=document.getElementById('track-context-menu');var a=null;"
   "m.querySelectorAll('button').forEach(function(b){"
   "if((b.textContent||'').trim()==='Adicionar a uma playlist')a=b;});"
   "if(a)a.click();return 1;})()")
time.sleep(1.2)

print("\n  === 2. a lista do painel, *e o que esta' marcado* ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = document.getElementById('seletor-lista');"
                     "var out = [];"
                     "l.querySelectorAll('.seletor-item').forEach(function(b){"
                     "out.push((b.getAttribute('aria-selected') === 'true' ? '[x] ' : '[ ] ')"
                     "+ (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,36));});"
                     "return out.join(String.fromCharCode(10) + '     ');})()")), flush=True)

print("\n  === 3. clico na `teste` *(*a que tem `0` faixas*) ===", flush=True)
resultado = ev("(function(){"
               "var l = document.getElementById('seletor-lista');"
               "var alvo = null;"
               "l.querySelectorAll('.seletor-item').forEach(function(b){"
               "var t = (b.textContent||'').replace(/\\s+/g,' ').trim();"
               "if (t.indexOf('teste') === 0 && b.getAttribute('aria-selected') !== 'true') alvo = b;});"
               "if (!alvo) return '** nao achei a `teste` livre **';"
               "var nome = (alvo.textContent||'').replace(/\\s+/g,' ').trim().slice(0,30);"
               "alvo.click();"
               "return 'cliquei em: ' + nome;})()")
print("     " + str(resultado), flush=True)
time.sleep(1.5)

print("\n  === 4. e o estado DEPOIS ===", flush=True)
print("     " + str(ev(ESTADO)), flush=True)
print("     " + str(ev("(function(){"
                     "var d = document.getElementById('seletor-de-playlists');"
                     "return 'o dialogo fechou: ** ' + !d.open + ' **';})()")), flush=True)

print("\n  === 5. e o painel abre outra vez? *(*o `hidden` nao voltou?*) ===", flush=True)
ev("(function(){var c=document.querySelector('.album-card');var r=c.getBoundingClientRect();"
   "c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,composed:true,"
   "clientX:Math.round(r.x+60),clientY:Math.round(r.y+60),view:window}));return 1;})()")
time.sleep(1.0)
ev("(function(){var m=document.getElementById('track-context-menu');var a=null;"
   "m.querySelectorAll('button').forEach(function(b){"
   "if((b.textContent||'').trim()==='Adicionar a uma playlist')a=b;});"
   "if(a)a.click();return 1;})()")
time.sleep(1.2)
print("     " + str(ev("(function(){"
                     "var d = document.getElementById('seletor-de-playlists');"
                     "var r = d.getBoundingClientRect();"
                     "var cs = getComputedStyle(d);"
                     "var marcadas = 0;"
                     "d.querySelectorAll('.seletor-item').forEach(function(b){"
                     "if (b.getAttribute('aria-selected') === 'true') marcadas++; });"
                     "return JSON.stringify({open: d.open, display: cs.display,"
                     "caixa: Math.round(r.width)+'x'+Math.round(r.height),"
                     "marcadas: marcadas,"
                     "itens: d.querySelectorAll('.seletor-item').length});})()")), flush=True)

# ***e fecho***
ev("document.getElementById('seletor-de-playlists').close()")
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o `localStorage` e' lido ANTES e DEPOIS *** *— *nao se assume o efeito", flush=True)
print("    - e a contagem de faixas da playlist clicada e' o que muda *— *se mudar", flush=True)
print("    - e a **segunda abertura** prova que o `hidden` nao ficou preso (`#2587`)", flush=True)
print("    - e a lista e' de **playlists reais do operador** *— *nao fabricadas", flush=True)
