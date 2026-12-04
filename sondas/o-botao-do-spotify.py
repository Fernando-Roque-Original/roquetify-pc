"""A IMAGEM 2 — *«o botao abrir no player spotify quebrou no preferencias, agora ele continua la mesmo rolando a lista».*

=============================================================================
O QUE ELE ESCREVEU
=============================================================================
> ### ***"botao abrir no player spotify quebrou no preferencias agora ele continua
> ### la msm roolando a lista"***

***E a imagem 2 (556x975) e o painel «Aparencia» com:***
   *os cartoes dos temas — «Escuro» (EM USO, com moldura verde), «Preto», …*
   *e, **por baixo**, um botao VERDE «Abrir no player Spotify»*
   *E ele **marcou a imagem na roda do rato / na scrollbar**.*

=============================================================================
O QUE «continua la» PODE QUERER DIZER — *e sao DUAS coisas diferentes*
=============================================================================
   1. ** o botao esta FIXO (sticky/fixed) e nao rola com a lista **
   2. ** o botao esta no FLUXO, e fica por cima da lista ao rolar **

> ### ***"E sao opostos: *num, ele nao sai do sitio; *no outro, ele sai mas
> ### **tapa** o conteudo."***

***Logo esta sonda mede:***
   *a `position` do botao*
   *o `y` dele ANTES e DEPOIS de rolar*
   *e **quem esta por baixo** — com o `elementFromPoint` no centro dele*
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A IMAGEM 2 — O 'ABRIR NO PLAYER SPOTIFY' NO PAINEL DE PREFERENCIAS", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/preferences', safe='')}"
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
        e2 = res["exceptionDetails"]
        return "** " + str((e2.get("exception") or {}).get("description", ""))[:110]
    v = (res.get("result") or {}).get("value")
    return "** NONE" if v is None else v


cmd("Runtime.enable")
cmd("Page.enable")

for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(3)
print(f"\n  a pagina ** {ev('document.readyState')} **  ·  janela ** {ev('innerWidth')}x{ev('innerHeight')} **", flush=True)

# ===========================================================================
# 1. O BOTAO EXISTE? *e com que nome?*
# ===========================================================================
# ***Procuro pelo TEXTO, e nao por um id que eu invente.***
# *E o `#109` ja me ensinou o que acontece quando invento um id.*
ACHA = (
    "JSON.stringify((function(){"
    " var alvos = [];"
    " document.querySelectorAll('button, a').forEach(function(e){"
    "   var t = (e.textContent || '').trim();"
    "   if (/player\\s*spotify/i.test(t) && t.length < 60)"
    "     alvos.push({ quem: e.tagName + '#' + (e.id || '(sem id)') + '.' + String(e.className).split(' ')[0],"
    "                  texto: t }); });"
    " return alvos;"
    " })())"
)
print(f"\n  === 1. e o botao existe? ===", flush=True)
r = ev(ACHA)
print(f"    {r}", flush=True)

if r and r.startswith("["):
    achados = json.loads(r)
    if not achados:
        print("\n  ** NAO ACHEI nenhum botao 'player spotify' nesta rota. **", flush=True)
        print("  ** (a rota `#/preferences` pode nao ser a certa) **", flush=True)
    for a in achados:
        print(f"    ** {a['quem']} **  «{a['texto']}»", flush=True)

# ===========================================================================
# E O DIALOGO TEM DE ESTAR ABERTO — *senao a medida e 0x0*
# ===========================================================================
# ***MEDIDO em 23/10/2026, com o painel FECHADO:***
#
#     `y: 0`  ·  `altura: 0`  ·  `visivel: ** false **`
#     e o rolado foi `DIV.workspace`, *e nao o painel das preferencias*
#
# > ### ***"E e o `#107` outra vez: *um `0` que vem de `0x0` e uma **mentira
# > ### educada** — *e eu **nao** posso concluir «o botao nao saiu do sitio»."***
#
# ***Logo o dialogo abre primeiro.***
# ===========================================================================
# ===========================================================================
# O `#139` — *o painel chama-se `source-dialog`, e eu procurei «preferences»*
# ===========================================================================
# ***MEDIDO no `index.html`, em 23/10/2026:***
#
#     `index.html:757`  `<dialog id="** source-dialog **" class="source-dialog">`
#     `index.html:760`  `<small>** Preferências **</small>`   <<< ** o titulo diz Preferências **
#
# > ### ***"Logo o painel **e** este — *e o `id` nao tem nada a ver com o titulo."***
#
# > ### ***"E o `#C` do cofre **pela sexta vez**: *o nome existe no ficheiro, *e eu
# > ### adivinhei em vez de procurar."***
#
# ---------------------------------------------------------------------------
# E O `#138`: *as expressões JS vivem em CONSTANTES, e nao em `f'''` inline*
# ---------------------------------------------------------------------------
# ***A 1a versao tinha um `'''` DENTRO de um `f'''`** — *e o Python deu*
# *`SyntaxError: Invalid or unexpected token`.*
#
# > ### ***"E e a **segunda** vez hoje que a citacao me morde: *o `#85` foi o
# > ### heredoc do PowerShell, *e este o `'''` dentro do `f'''`."***
#
# ***Logo: a expressao e uma constante nomeada, e o `ev()` leva a constante.***
# ===========================================================================
ABRIR = (
    "(function(){"
    " var d = document.getElementById('source-dialog');"
    " if (!d) return 'o #source-dialog nao existe';"
    " if (!d.open) { d.showModal(); }"
    " return 'aberto: ' + d.open + '  ·  ' + (d.className || '');"
    " })()"
)
TAMANHO_DO_BOTAO = (
    "(function(){"
    " var b = document.getElementById('spotify-link-open');"
    " if (!b) return 'o botao nao existe';"
    " var r = b.getBoundingClientRect();"
    " return Math.round(r.width) + 'x' + Math.round(r.height)"
    "   + '  em y=' + Math.round(r.y);"
    " })()"
)

print(f"\n  === 1-bis. e ABRINDO o painel (`#source-dialog`) ===", flush=True)
print(f"    {ev(ABRIR)}", flush=True)
time.sleep(1.5)
print(f"    o botao agora: ** {ev(TAMANHO_DO_BOTAO)} **", flush=True)

MEDIDA = (
    "JSON.stringify((function(){"
    " var b = document.getElementById('spotify-link-open');"
    " if (!b) return { erro: 'o botao nao existe' };"
    " var r = b.getBoundingClientRect();"
    " var cs = getComputedStyle(b);"
    " /** ** Quem manda no `position`? *O botao E o pai. ** **/"
    " var pai = b.parentElement;"
    " var cp = pai ? getComputedStyle(pai) : null;"
    " /** ** E quem esta POR BAIXO do centro dele? ** **/"
    " var e = document.elementFromPoint(Math.round(r.x + r.width/2), Math.round(r.y + r.height/2));"
    " return {"
    "   y: Math.round(r.y),"
    "   altura: Math.round(r.height),"
    "   position: cs.position,"
    "   bottom: cs.bottom, top: cs.top, zIndex: cs.zIndex,"
    "   pai: pai ? (pai.tagName + '.' + String(pai.className).split(' ')[0]) : null,"
    "   positionDoPai: cp ? cp.position : null,"
    "   overflowDoPai: cp ? cp.overflow : null,"
    "   quemNoCentro: e ? (e.id || e.tagName + '.' + String(e.className).split(' ')[0]) : '(nada)',"
    "   visivel: r.width > 0 && r.height > 0 && r.y < innerHeight && r.bottom > 0,"
    " };"
    " })())"
)

ROLAR = (
    "(function(){"
    " /** ** Rolo o que ROLA mesmo** - *o painel ou a janela. ** **/"
    " var rolaveis = [];"
    " document.querySelectorAll('*').forEach(function(e){"
    "   if (e.scrollHeight > e.clientHeight + 40 && e.clientHeight > 200)"
    "     rolaveis.push(e); });"
    " if (!rolaveis.length) { window.scrollBy(0, 400); return 'a janela'; }"
    " var alvo = rolaveis[0];"
    " alvo.scrollTop += 400;"
    " return (alvo.id || alvo.tagName + '.' + String(alvo.className).split(' ')[0])"
    "   + '  scrollTop=' + Math.round(alvo.scrollTop) + '/' + (alvo.scrollHeight - alvo.clientHeight);"
    " })()"
)

print(f"\n  === 2. e o botao, MEDIDO ===", flush=True)
antes = ev(MEDIDA)
print(f"    ANTES:  {antes}", flush=True)
if antes and antes.startswith("{"):
    d = json.loads(antes)
    print(f"\n      o `y` ................ {d.get('y')}  ·  altura {d.get('altura')}", flush=True)
    print(f"      o `position` ......... ** {d.get('position')} **", flush=True)
    print(f"      o pai ................ {d.get('pai')}  (position ** {d.get('positionDoPai')} **)", flush=True)
    print(f"      quem esta no centro .. ** {d.get('quemNoCentro')} **", flush=True)
    print(f"      visivel .............. {d.get('visivel')}", flush=True)

print(f"\n  === 3. e ROLANDO a lista ===", flush=True)
onze = ev(ROLAR)
print(f"    rolei: {onze}", flush=True)
time.sleep(1)
depois = ev(MEDIDA)
print(f"    DEPOIS: {depois}", flush=True)
if antes and depois and antes.startswith("{") and depois.startswith("{"):
    a, b = json.loads(antes), json.loads(depois)
    print(f"\n      o `y` ... ** {a.get('y')} -> {b.get('y')} **", flush=True)
    if a.get("y") == b.get("y"):
        print("      ** O BOTAO NAO SAIU DO SITIO **  <<< *«continua la»*", flush=True)
    else:
        print(f"      ** ele ANDOU {b.get('y') - a.get('y')}px **", flush=True)
    if a.get("position") != "static":
        print(f"      ** e o `position` e `{a.get('position')}` ** — *nao esta no fluxo*", flush=True)
    else:
        print("      ** e o `position` e `static` ** — *esta no fluxo, *e rola com a lista*", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a rota `#/preferences` pode nao ser a que tem o botao", flush=True)
print("    - e o painel so aparece se o dialogo estiver ABERTO", flush=True)
