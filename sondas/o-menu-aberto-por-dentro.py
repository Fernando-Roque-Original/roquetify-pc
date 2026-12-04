"""O `#2568` — *o menu aberto: *largura, *corte dos nomes, *e a faixa rosa.*

=============================================================================
O QUE A FOTO DO OPERADOR MOSTRA
=============================================================================
    ** o menu aberto ** ... *com `11` itens* *— *e funciona ✅*
    ** os nomes longos **  *«Adicionar a **Piratas Ninjas e Saiyadins Gangsters**»*
                            *«Adicionar a **Nova playlist**»*
                            *«Adicionar a **teste**»*
       *— *e o operador circulou-os a **tres** *(*a vermelho*)*
    ** e uma lasca ROSA ** *no bordo **esquerdo** do menu*

> ### ***"E o operador assinalou os tres nomes de playlist *— *e a pergunta e':
> ### *cortam? *quebram? *ou cabem? *Nao se ve' pela foto, *porque os tres
> ### **cabem em duas linhas**."***
>
> ### ***"E a lasca rosa `a' esquerda e' **outra** coisa *— *e pode ser o
> ### `--brand` (`#F56BA8`) *de algum elemento por tras, *ou uma borda."***

=============================================================================
O QUE ESTA SONDA MEDE — *e ela NAO altera nada*
=============================================================================
***Abre o menu num cartao e le', *item por item:***

    a **caixa** de cada item e a largura da caixa do menu
    o `scrollWidth` contra o `clientWidth` *— *que diz se o texto **corta**
    o `white-space` *— *que diz se pode **quebrar** em duas linhas
    *e se o item **passa fora** da caixa do menu

***E pergunta quem esta' na faixa rosa*** *— *com o `elementFromPoint` `a'
esquerda do menu, *que nomeia o elemento em vez de eu adivinhar.

> ### ***"E a `#610`: *medir o **scrollWidth contra o clientWidth** *— *em vez de
> ### julgar pela foto, *onde os nomes longos **cabem**."***
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  O `#2568` — *o menu aberto: *largura, *corte, *e a faixa rosa*", flush=True)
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

ev("(function(){var c=document.querySelector('.album-card');"
   "var r=c.getBoundingClientRect();"
   "c.dispatchEvent(new MouseEvent('contextmenu',"
   "{bubbles:true,cancelable:true,composed:true,"
   "clientX:Math.round(r.x+60),clientY:Math.round(r.y+60),view:window}));return 1;})()")
time.sleep(1.5)

print("\n  === 1. a caixa do menu ===", flush=True)
print("  " + str(ev("(function(){"
                   "var m=document.getElementById('track-context-menu');"
                   "if(!m||m.hidden)return '** o menu nao abriu **';"
                   "var r=m.getBoundingClientRect();var cs=getComputedStyle(m);"
                   "return 'caixa '+Math.round(r.width)+'x'+Math.round(r.height)"
                   "+'  em '+Math.round(r.x)+','+Math.round(r.y)"
                   "+'   CSS: width='+cs.width+' min-width='+cs.minWidth+' max-width='+cs.maxWidth"
                   "+'  overflow='+cs.overflow+'  padding='+cs.padding;})()")), flush=True)

print("\n  === 2. os itens, *um por um* ===", flush=True)
itens = ev("(function(){"
           "var m=document.getElementById('track-context-menu');"
           "var r=m.getBoundingClientRect();var out=[];var i=0;"
           "m.querySelectorAll('button').forEach(function(b){i++;"
           "var rb=b.getBoundingClientRect();var csb=getComputedStyle(b);"
           "out.push({n:i,texto:(b.textContent||'').replace(/\\s+/g,' ').trim(),"
           "w:Math.round(rb.width),h:Math.round(rb.height),right:Math.round(rb.right),"
           "scrollW:b.scrollWidth,clientW:b.clientWidth,ws:csb.whiteSpace,"
           "passa:rb.right>r.right+0.5,corta:b.scrollWidth>b.clientWidth+1});});"
           "return JSON.stringify({itens:out,menuRight:Math.round(r.right),menuW:Math.round(r.width)});})()")

if isinstance(itens, str) and itens.startswith("{"):
    d = json.loads(itens)
    print(f"     a caixa do menu: ** {d['menuW']} ** px  *(*bordo direito a `{d['menuRight']}`*)", flush=True)
    for it in d["itens"]:
        marca = ""
        if it["passa"]:
            marca += "  ** PASSA FORA **"
        if it["corta"]:
            marca += "  ** CORTA **"
        print(f"     {it['n']:>2}. «{it['texto'][:42]}»".ljust(56)
              + f" {it['w']}x{it['h']}"
              + f"  scrollW={it['scrollW']} clientW={it['clientW']}"
              + f"  ws={it['ws']}{marca}", flush=True)
else:
    print("     " + str(itens), flush=True)

print("\n  === 3. e o que esta' `a' esquerda do menu *(*a lasca rosa*) ===", flush=True)
print("  " + str(ev("(function(){"
                   "var m=document.getElementById('track-context-menu');"
                   "var r=m.getBoundingClientRect();"
                   "var y=Math.round(r.y+r.height/2);"
                   "var out=[];"
                   "[3,8,16].forEach(function(dx){"
                   "var el=document.elementFromPoint(Math.max(1,Math.round(r.x)-dx),y);"
                   "out.push(dx+'px a esquerda: '+(el?el.tagName.toLowerCase()"
                   "+(el.id?'#'+el.id:'')+(el.className?'.'+String(el.className).split(' ')[0]:''):'nada')"
                   "+'  fundo='+(el?getComputedStyle(el).backgroundColor:'-'));});"
                   "return out.join(String.fromCharCode(10));})()")), flush=True)

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera ficheiros ***", flush=True)
print("    - e mede o **`scrollWidth` contra o `clientWidth`** *— *que diz se CORTA", flush=True)
print("    - e pergunta **quem esta' la'** com o `elementFromPoint` *— *nao adivinha a cor", flush=True)
print("    - e le' o **`white-space`** *— *que diz se pode quebrar em duas linhas", flush=True)
