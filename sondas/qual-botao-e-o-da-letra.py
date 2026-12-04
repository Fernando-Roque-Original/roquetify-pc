"""O `#2564` — *qual botao da faixa e' o da letra?*

=============================================================================
O QUE A FOTO DO OPERADOR MOSTROU (`#2563`)
=============================================================================
    ** o painel das letras ** ... *aberto*
    ** e o botao da letra ** ... *o **pequeno**, *logo a' direita do `⏮` *— *e esta' **escuro** ❌*
    ** e o que esta' ACESO ** ... *o da extrema **direita** *(*o dos ajustes*)*

> ### ***"E o meu erro anterior: *procurei o painel pelo id `#lyrics-panel`, *deu
> ### `false`, *e eu li isso como «nao consigo confirmar». *O id estava
> ### **errado** — *e o painel estava aberto `a' vista."***
>
> ### ***"E agora falta saber: *os botoes do `.vitrine-transporte` — *qual e' o da
> ### letra? *Porque eu acendi **um** e o operador ve **outro** apagado."***

=============================================================================
O QUE ESTA SONDA FAZ — *um por um, *com o id e a posicao*
=============================================================================
***Le' **todos** os botoes do `.vitrine-transporte`*** *— *por ordem de `x`:
*o `id`, *o `aria-pressed`, *a **cor**, *o **fundo**, *a **caixa** e o `label`.

***E confirma o painel das letras pelo TEXTO*** *— *nao pelo id, *que foi o meu
erro.
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  O `#2564` — *os botoes da faixa da vitrine, *um por um*", flush=True)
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
ev("location.hash = '#/home'")
time.sleep(3)

ev("(function(){var t=document.querySelector('.vitrine-transporte');"
   "if(!t||t.getBoundingClientRect().width===0){var b=document.getElementById('vitrine-toggle');"
   "if(b)b.click();}return 1;})()")
time.sleep(2.5)

print("\n  === 1. TODOS os botoes do `.vitrine-transporte`, *por ordem de x* ===", flush=True)
lista = ev("(function(){"
           "var t=document.querySelector('.vitrine-transporte');"
           "if(!t)return JSON.stringify([{erro:'sem .vitrine-transporte'}]);"
           "var bs=Array.prototype.slice.call(t.querySelectorAll('button'));"
           "bs.sort(function(a,b){return a.getBoundingClientRect().x-b.getBoundingClientRect().x;});"
           "var out=[];"
           "for(var i=0;i<bs.length;i++){var b=bs[i];var r=b.getBoundingClientRect();var cs=getComputedStyle(b);"
           "out.push({n:i+1,id:b.id||'(sem id)',x:Math.round(r.x),w:Math.round(r.width),h:Math.round(r.height),"
           "pressed:b.getAttribute('aria-pressed'),label:(b.getAttribute('aria-label')||'-').slice(0,30),"
           "fundo:cs.backgroundColor,cor:cs.color,title:(b.title||'-').slice(0,34)});}"
           "return JSON.stringify(out);})()")

if isinstance(lista, str) and lista.startswith("["):
    for b in json.loads(lista):
        if "erro" in b:
            print("     " + b["erro"], flush=True)
            continue
        print(f"     {b['n']}. `{b['id']}`".ljust(28)
              + f" x={b['x']:>5}  {b['w']}x{b['h']}"
              + f"  pressed={str(b['pressed']):<6}"
              + f" fundo={b['fundo']:<22}"
              + f" cor={b['cor']}", flush=True)
        print(f"        «{b['label']}»   title: «{b['title']}»", flush=True)
else:
    print("     " + str(lista), flush=True)

print("\n  === 2. e o painel das letras, *confirmado pelo TEXTO* ===", flush=True)
print("  " + str(ev("(function(){"
                   "var achou=null;"
                   "document.querySelectorAll('*').forEach(function(e){"
                   "if(achou)return;"
                   "if(e.children.length===0&&(e.textContent||'').indexOf('quanto tempo')!==-1)achou=e;});"
                   "if(!achou)return '** o texto da letra NAO esta no DOM **';"
                   "var r=achou.getBoundingClientRect();"
                   "var pai=achou.closest('[class]');"
                   "return 'achei: <'+achou.tagName.toLowerCase()+'> '+Math.round(r.width)+'x'+Math.round(r.height)"
                   "+'  em '+Math.round(r.x)+','+Math.round(r.y)"
                   "+'   pai: '+(pai?String(pai.className).slice(0,46):'?');})()")), flush=True)

print("\n  === 3. e quem manda no painel: *o `modoDaLetra`* ===", flush=True)
print("  " + str(ev("(function(){"
                   "return 'localStorage roquetify:letra:v1 = '+localStorage.getItem('roquetify:letra:v1');"
                   "})()")), flush=True)

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera ficheiros ***", flush=True)
print("    - e lista **todos** os botoes *— *nao dois escolhidos por mim", flush=True)
print("    - e o painel e' confirmado pelo **texto** *— *nao pelo id, *que me enganou", flush=True)
