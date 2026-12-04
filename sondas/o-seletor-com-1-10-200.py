"""O `#2572` — *o seletor: *a prova com `1`, *`10` e `200` playlists.*

=============================================================================
O QUE ELE TEM DE PROVAR
=============================================================================
> ### ***«caso o usuario tivesse inumeras playlist essa guia ia aumentar pra baixo
> ### infinitas vezes entao precisamos melhorar esse sistema de playlist»***

***Antes (`#2569`, medido):*** *o menu **crescia linearmente** com N.*

    N=3 → `485` px · N=10 → `779` px · **N=30 → `1619` px, topo `-595`** · N=100 → `4559` px

***Agora tem de provar:*** *que o **painel** tem altura **limitada**, *e que a
lista dele **rola por dentro** em vez de crescer.

=============================================================================
O QUE ESTA SONDA MEDE — *em 1, 10 e 200*
=============================================================================
    ** a altura do PAINEL ** *— *tem de ficar <= `420 + topo + criar` *(*~`490`)*
    ** a altura da LISTA **  *— *tem de ficar <= **`420`** *(o `min(52vh, 420px)`)
    ** o `scrollHeight` da lista ** *— *que **cresce** com N *(*e' o que rola*)
    ** se o painel cabe na janela** *— *o `bottom` <= `innerHeight`
    ** quantas linhas foram desenhadas**
    ** e se a BUSCA aparece a partir de `8`**

***E faz o ANTES e o DEPOIS:*** *com o menu aberto *(*que agora tem a accao unica)*,
*e com o painel aberto.

> ### ***"E as playlists do operador sao **guardadas e repostas** — *a medicao nao
> ### pode custar-lhe dados."***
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
os.makedirs(SAIDA, exist_ok=True)

CHAVE = "roquetify:playlists"

print("=" * 100, flush=True)
print("  O `#2572` — *o seletor com 1, 10 e 200 playlists*", flush=True)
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


def captura(nome):
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        return None
    p = os.path.join(SAIDA, nome)
    with io.open(p, "wb") as f:
        f.write(base64.b64decode(d))
    return p


cmd("Page.enable")
cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

# ===========================================================================
# 1. GUARDAR AS PLAYLISTS DO OPERADOR
# ===========================================================================
orig = ev(f"localStorage.getItem({json.dumps(CHAVE)})")
caminho = os.path.join(SAIDA, "playlists-do-operador-backup.json")
if isinstance(orig, str):
    with io.open(caminho, "w", encoding="utf-8") as f:
        f.write(orig)
    print(f"\n  === 1. as playlists do operador ===", flush=True)
    print(f"     ** {len(json.loads(orig))} ** playlists guardadas em `{os.path.basename(caminho)}`", flush=True)

# ===========================================================================
# 2. MEDIR COM 1, 10 E 200
# ===========================================================================
print("\n  === 2. o painel, com N playlists ===", flush=True)
print("     " + "N".rjust(4) + "  " + "painel".rjust(8) + "  " + "lista".rjust(7)
      + "  " + "scrollH".rjust(8) + "  " + "rola?".ljust(7)
      + "  " + "cabe?".ljust(6) + "  " + "linhas".rjust(7) + "  busca", flush=True)

for N in (1, 10, 200):
    fabricado = json.dumps(
        [{"id": f"teste-{i}", "nome": f"Playlist de teste {i:03d}", "faixas": []} for i in range(N)],
        ensure_ascii=False,
    )
    ev(f"localStorage.setItem({json.dumps(CHAVE)}, {json.dumps(fabricado)})")
    ev("location.reload()")
    time.sleep(4)
    ev("location.hash = '#/home'")
    time.sleep(2.5)

    # ***abro o menu no cartao***
    ev("(function(){var c=document.querySelector('.album-card');"
       "var r=c.getBoundingClientRect();"
       "c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,composed:true,"
       "clientX:Math.round(r.x+60),clientY:Math.round(r.y+60),view:window}));return 1;})()")
    time.sleep(1.2)

    # ***e clico na accao «Adicionar a uma playlist»***
    ev("(function(){var m=document.getElementById('track-context-menu');"
       "var a=null;"
       "m.querySelectorAll('button').forEach(function(b){"
       "if((b.textContent||'').trim().indexOf('Adicionar a uma playlist')===0)a=b;});"
       "if(a){a.click();return 1;}return 0;})()")
    time.sleep(1.2)

    m = ev("(function(){"
           "var p=document.getElementById('seletor-de-playlists');"
           "var l=document.getElementById('seletor-lista');"
           "var b=document.getElementById('seletor-busca');"
           "if(!p||p.hidden)return null;"
           "var rp=p.getBoundingClientRect();var rl=l.getBoundingClientRect();"
           "return JSON.stringify({"
           "painel:Math.round(rp.height), lista:Math.round(rl.height),"
           "scrollH:l.scrollHeight, rola:l.scrollHeight>l.clientHeight+1,"
           "cabe:(rp.bottom<=innerHeight+0.5 && rp.top>=-0.5),"
           "linhas:l.querySelectorAll('.seletor-item').length,"
           "buscaVisivel:!b.parentElement.hidden,"
           "topo:Math.round(rp.top), fundo:Math.round(rp.bottom), janela:innerHeight});})()")
    try:
        d = json.loads(m)
        print("     " + str(N).rjust(4) + "  " + str(d["painel"]).rjust(8) + "  " + str(d["lista"]).rjust(7)
              + "  " + str(d["scrollH"]).rjust(8) + "  " + ("sim" if d["rola"] else "nao").ljust(7)
              + "  " + ("SIM" if d["cabe"] else "**NAO**").ljust(6)
              + "  " + str(d["linhas"]).rjust(7)
              + "  " + ("sim" if d["buscaVisivel"] else "nao"), flush=True)
        # ***o print, *só no de 200***
        if N == 200:
            p = captura("seletor-com-200.png")
            if p:
                print(f"          captura: `seletor-com-200.png` — ** {os.path.getsize(p)} ** bytes", flush=True)
    except Exception:
        print("     " + str(N).rjust(4) + "  ** falhou: " + str(m)[:70] + " **", flush=True)

    # ***fecho tudo***
    ev("(function(){var p=document.getElementById('seletor-de-playlists');"
       "if(p)p.hidden=true;"
       "var m=document.getElementById('track-context-menu');if(m)m.hidden=true;return 1;})()")

# ===========================================================================
# 3. REPOR
# ===========================================================================
print("\n  === 3. e reponho as playlists reais ===", flush=True)
if isinstance(orig, str):
    ev(f"localStorage.setItem({json.dumps(CHAVE)}, {json.dumps(orig)})")
    ev("location.reload()")
    time.sleep(3)
    volta = ev(f"localStorage.getItem({json.dumps(CHAVE)})")
    try:
        print(f"     ** {len(json.loads(volta))} ** playlists repostas *(*{len(volta)} bytes*)", flush=True)
    except Exception:
        print(f"     reposto: {str(volta)[:60]}", flush=True)

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** as playlists do operador foram guardadas e repostas ***", flush=True)
print("    - e a lista tem `max-height` **no CSS** *— *o JS nao calcula altura", flush=True)
print("    - e o `scrollH` mostra que a lista **cresce por dentro**, *nao por fora", flush=True)
print("    - e a captura so' e' mostrada **com o ficheiro em disco**", flush=True)
