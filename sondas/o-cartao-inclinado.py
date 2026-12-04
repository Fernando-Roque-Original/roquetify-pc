"""O CARTAO INCLINADO — *medido com um cartao INJECTADO, na pagina a correr.*

=============================================================================
PORQUE INJECTAR, E NAO ESPERAR PELO CONTEUDO
=============================================================================
***A biblioteca do Chrome esta VAZIA*** — *«Nenhuma faixa salva», medido no print
`o-cartao-inclinado.png`.* *E o `#95`: *o Chrome e o Electron **nao partilham**
os dados, *logo as faixas dele nao estao aqui.*

> ***"Mas o CSS e o MESMO.*** *E um cartao com as classes certas mede o que eu
> quero saber: *o giro, os cantos, e a sombra."***

***Esta sonda:***
   1. abre a app numa aba NOVA do Chrome do `9222`
   2. ** injecta um cartao** com a estrutura que o `makeAlbumCard` cria
   3. ** mede**: o `transform` da capa, os dois `::before`/`::after`, o `box-shadow`
   4. ** tira o print** — *para eu OLHAR, e nao so medir*
   5. ** fecha a aba**, e nao deixa nada

> ***"E o cartao injectado e o **mesmo** que o `app.js` cria: *`.album-card` com
> um `.cover` dentro, *e depois o `.album-copy`."***
"""
import base64
import json
import os
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
ALVO_URL = "http://127.0.0.1:4173/#/library"
PRINT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "prints", "o-cartao-inclinado.png")

print("=" * 100, flush=True)
print("  O CARTAO INCLINADO — com um cartao INJECTADO", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote(ALVO_URL, safe='')}"
try:
    req = urllib.request.Request(abrir, method="PUT")
    nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
except Exception as e:
    print(f"\n  ** nao consegui abrir a aba: {str(e)[:90]} **", flush=True)
    raise SystemExit(1)

alvo_id = nova.get("id")
ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
c = {"n": 0}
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


def cmd(met, **p):
    c["n"] += 1
    i = c["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 60
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:110]
    v = (res.get("result") or {}).get("value")
    return "** NONE" if v is None else v


cmd("Runtime.enable")
cmd("Page.enable")

for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)

print(f"\n  a pagina ......... ** {ev('document.readyState')} **  ·  ** {str(ev('document.title'))[:40]} **", flush=True)
# **Confirmo a versao do CSS que a pagina carregou** - *a regra nº 4 do metodo.*
LIGACAO = "document.querySelector('link[href*=styles\\.css]')?.getAttribute('href') || '(nao achei)'"
print(f"  o `styles.css` ... ** {ev(LIGACAO)} **", flush=True)

# **3. Injecto o cartao, com a estrutura do `makeAlbumCard`.**
#
# ===========================================================================
# O `#97` — *a medida dizia `129x268`, e o print nao mostrava NADA*
# ===========================================================================
# ***A primeira versao desta injectao pendurou a caixa no `main`.***
#
#     MEDIDO: o cartao media ** `129x268` ** — *e o print nao o mostrava.*
#     ** E o `main` da app tem `scroll`: *a caixa foi para BAIXO da dobra.*
#
# > ### ***"E e o padrao do `#82` e do `#83` outra vez: *a medida diz que
# > ### existe, *e o olho diz que nao."***
#
# ---------------------------------------------------------------------------
# A CORRECCAO: **`position: fixed` NO CANTO** — e o `elementFromPoint` confirma
# ---------------------------------------------------------------------------
# > ### ***"Em vez de procurar onde cabe: *ponho-o onde **nao pode nao ser
# > ### visto** — *fixo, no canto de cima, *acima de tudo."***
#
# ***E depois pergunto ao `elementFromPoint` QUEM esta no centro** — *que e a
# sonda que responde «o que se ve», e nao «o que existe»."***
# ===========================================================================
INJECTA = (
    "(function(){"
    " var velho = document.getElementById('cartao-de-prova');"
    " if (velho) velho.remove();"
    " var caixa = document.createElement('div');"
    " caixa.id = 'cartao-de-prova';"
    " /** ** FIXO, no canto, acima de tudo: *nao ha scroll que o esconda. ** **/"
    " caixa.style.cssText = 'position:fixed;top:12px;left:12px;z-index:99999;"
    "display:flex;gap:18px;padding:24px;background:#121212;border-radius:10px;';"
    " var nomes = ['Pos (Ao Vivo)','Postinho de Gasolina','Cadeira Cativa'];"
    " nomes.forEach(function(nome, i){"
    "   var art = document.createElement('article');"
    "   art.className = 'album-card';"
    "   var capa = document.createElement('div');"
    "   capa.className = 'cover';"
    "   capa.style.background = ['linear-gradient(135deg,#2b6cb0,#1a365d)',"
    "                            'linear-gradient(135deg,#9b2c2c,#742a2a)',"
    "                            'linear-gradient(135deg,#276749,#22543d)'][i];"
    "   var txt = document.createElement('div');"
    "   txt.className = 'album-copy';"
    "   var t = document.createElement('strong'); t.textContent = nome;"
    "   var a = document.createElement('span'); a.textContent = 'Felipe e Rodrigo';"
    "   txt.append(t, a);"
    "   art.append(capa, txt);"
    "   caixa.append(art);"
    " });"
    " document.body.append(caixa);"
    " return caixa.children.length;"
    " })()"
)
print(f"\n  cartoes injectados: ** {ev(INJECTA)} **", flush=True)
time.sleep(1.5)

# **E o `elementFromPoint` responde «o que se ve»** - *antes de eu medir nada.*
VISIVEL = (
    "JSON.stringify((function(){"
    " var c = document.querySelector('#cartao-de-prova .album-card');"
    " if (!c) return { erro: 'a injectao falhou' };"
    " var r = c.getBoundingClientRect();"
    " var capa = c.querySelector('.cover').getBoundingClientRect();"
    " function quem(x, y){ var e = document.elementFromPoint(Math.round(x), Math.round(y));"
    "   if (!e) return '(nada)';"
    "   return e.id || e.tagName + '.' + String(e.className).split(' ')[0]; }"
    " return {"
    "   cartaoEm: Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height),"
    "   /** ** O QUE SE VE no centro da CAPA - *e o que se ve no centro do CARTAO.* ** **/"
    "   quemNaCapa: quem(capa.x + capa.width/2, capa.y + capa.height/2),"
    "   quemNoCartao: quem(r.x + r.width/2, r.y + r.height/2),"
    "   naTela: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth"
    " };"
    " })())"
)
print(f"  e a VISIBILIDADE: {ev(VISIVEL)}", flush=True)

MEDIDA = (
    "JSON.stringify((function(){"
    " var c = document.querySelector('#cartao-de-prova .album-card');"
    " if (!c) return { erro: 'a injectao falhou' };"
    " var capa = c.querySelector('.cover');"
    " var r = c.getBoundingClientRect(), rc = capa.getBoundingClientRect();"
    " var antes = getComputedStyle(c, '::before'), depois = getComputedStyle(c, '::after');"
    " return {"
    "   cartao: Math.round(r.width) + 'x' + Math.round(r.height),"
    "   capa: Math.round(rc.width) + 'x' + Math.round(rc.height),"
    "   /** ** 1. O GIRO — a inclinacao da imagem 2 ** **/"
    "   capaTransform: getComputedStyle(capa).transform,"
    "   variavel: getComputedStyle(c).getPropertyValue('--giro-da-capa').trim(),"
    "   /** ** 2. OS QUATRO CANTOS ** **/"
    "   cantoTopEsq: antes.borderTopWidth + '/' + antes.borderLeftWidth + ' opac ' + antes.opacity,"
    "   cantoTopDir: depois.borderTopWidth + '/' + depois.borderRightWidth + ' opac ' + depois.opacity,"
    "   sombra: getComputedStyle(c).boxShadow.slice(0, 160),"
    "   /** ** 3. E o `prefers-reduced-motion` ** **/"
    "   movimentoReduzido: matchMedia('(prefers-reduced-motion: reduce)').matches"
    " };"
    " })())"
)
print(f"  a medida, PARADO:\n    {ev(MEDIDA)}", flush=True)

# **4. O print, PARADO** - *e e aqui que se ve o traco.*
cap = cmd("Page.captureScreenshot", format="png")
d = (cap.get("result") or {}).get("data")
if d:
    open(PRINT, "wb").write(base64.b64decode(d))
    print(f"\n  gravado: o-cartao-inclinado.png ({len(d) // 1024} KB)", flush=True)

# **5. E com o RATO por cima** - *a capa assenta, e o traco acende.*
#
# ===========================================================================
# O `#98` — *a regra forcada por `<style>` NAO funcionou, e o print mostrou-o*
# ===========================================================================
# ***A primeira tentativa injectava um `<style>` com `!important`.***
#
#     MEDIDO: o `transform` continuou `matrix(0.994522, ...)` — *e o print
#     mostrou os cantos **apagados**.*
#
# > ### ***"Logo o `<style>` nao entrou, *ou nao casou. *E eu nao ia deixar
# > ### isso por explicar."***
#
# ---------------------------------------------------------------------------
# A CORRECCAO: **eventos de rato de VERDADE, pelo `Input.dispatchMouseEvent`**
# ---------------------------------------------------------------------------
# ***O `:hover` do CSS nao depende de eventos sinteticos de JavaScript — *depende
# do **ponteiro real**.* *E o CDP tem `Input.dispatchMouseEvent`, *que move o
# ponteiro a serio.*
#
# > ### ***"Em vez de **forcar** o estilo: *movo o rato **onde ele estaria**, *e
# > ### deixo o browser decidir."***
# ===========================================================================
print("\n  --- e com o RATO DE VERDADE, pelo `Input.dispatchMouseEvent` ---", flush=True)

# **Onde esta o cartao, para eu apontar o rato ao centro da CAPA.**
ALVO = ev(
    "JSON.stringify((function(){"
    " var c = document.querySelector('#cartao-de-prova .album-card .cover');"
    " if (!c) return null;"
    " var r = c.getBoundingClientRect();"
    " return { x: Math.round(r.x + r.width/2), y: Math.round(r.y + r.height/2) };"
    " })())"
)
print(f"    o alvo (centro da capa): {ALVO}", flush=True)

if ALVO and ALVO.startswith("{"):
    ponto = json.loads(ALVO)
    # **O ponteiro CHEGA** - *e e isso que liga o `:hover`.*
    cmd("Input.dispatchMouseEvent", type="mouseMoved", x=ponto["x"], y=ponto["y"], buttons=0)
    time.sleep(1.2)
    print(f"  a medida, COM O RATO:\n    {ev(MEDIDA)}", flush=True)
    # **E o print, com o rato lá.***
    cap3 = cmd("Page.captureScreenshot", format="png")
    d3 = (cap3.get("result") or {}).get("data")
    if d3:
        p3 = PRINT.replace(".png", "-com-o-rato.png")
        open(p3, "wb").write(base64.b64decode(d3))
        print(f"  gravado: o-cartao-inclinado-com-o-rato.png ({len(d3) // 1024} KB)", flush=True)

# **6. Fecho a aba.**
ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o cartao e INJECTADO: prova o CSS, e nao o `makeAlbumCard`", flush=True)
print("    - o `:hover` nao se simula por `dispatchEvent`: a medida com o rato usa uma regra forcada", flush=True)
print("    - e o perfil do Chrome esta vazio: nao prova nada sobre os dados dele", flush=True)
