"""AS FOTO 3 E 4 — *os icones desalinhados, e o coracao quebrado.*

=============================================================================
O QUE ELE ESCREVEU
=============================================================================
> ### ***"foto 3 alguns icones fora de alinhamento"***   (*«Ouvir» · «Remover download» · o `...`*)
> ### ***"foto 4 emoji coraçao quebrdo tbm"***           (*um coracao cinzento, e ele marcou o TOPO*)

=============================================================================
E O `#144`: *o coracao **e** o do Spotify — *logo o defeito e o DESENHO dele*
=============================================================================
***MEDIDO no `index.html:337`, em 23/10/2026:***

    <svg viewBox="** 0 0 16 16 **" fill="currentColor">
      <path data-icon="heart"         d="M1.69 2A4.582 4.582 0 0 1 8 2.023 …" />
      <path data-icon="heart-filled" hidden d="M15.724 4.22A4.313 4.313 0 0 0 12.192.814 …" />

***E o `#145`: *um `<svg viewBox="0 0 16 16">` **sem `width`/`height`** resolve para
`300x150` — *o tamanho por omissao do SVG substituido.***

> ### ***"Logo o que decide o tamanho do coracao e o **CSS** — *e se ele o fizer
> ### `16x16` num botao de `32x32`, *o coracao fica **metade** dos vizinhos."***

=============================================================================
ESTA SONDA MEDE OS DOIS — *e no MESMO desenho*
=============================================================================
   1. ** o tamanho de CADA `<svg>` dos controlos do dock **  (*foto 4*)
   2. ** o `y` e a altura dos tres do card **               (*foto 3*)
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  AS FOTO 3 E 4 — OS ICONES, MEDIDOS", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/home', safe='')}"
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
# E O DOCK TEM DE ESTAR ACORDADO — *senao tudo mede `0x0`*
# ===========================================================================
# ***MEDIDO em 23/10/2026, com o dock adormecido:***
#
#     o coracao e os vizinhos ..... ** todos `0x0` **
#     e o CSS .................... `autoxauto`  (*o `%` resolve para `auto` sem caixa*)
#
# > ### ***"E e o `#107` outra vez: *um `0` que vem de `0x0` e uma **mentira
# > ### educada** — *e «todos do mesmo tamanho» seria uma **conclusao falsa**."***
#
# ***Logo o dock acorda primeiro** — *com uma faixa a tocar, *mesmo que falsa.*
# ===========================================================================
ACORDAR = (
    "(function(){"
    " var b = document.getElementById('player-title');"
    " var a = document.getElementById('player-artist');"
    " if (b) b.textContent = 'Faixa de prova';"
    " if (a) a.textContent = 'Sonda';"
    " /** ** E se houver um `data-vazio`, tiro-o** - *e o CSS que esconde o dock. ** **/"
    " var d = document.querySelector('.player-dock');"
    " if (d) { d.removeAttribute('data-vazio'); d.hidden = false; }"
    " document.body.classList.remove('is-mini-player');"
    " /** ** E mostro o dock, se ele estiver escondido. ** **/"
    " if (d) d.style.display = '';"
    " return d ? 'o dock esta la' : 'nao achei o .player-dock';"
    " })()"
)
print(f"\n  === 0. e ACORDANDO o dock ===", flush=True)
print(f"    {ev(ACORDAR)}", flush=True)
time.sleep(1)

# ===========================================================================
# 1. O CORACAO CONTRA OS VIZINHOS — *foto 4*
# ===========================================================================
# ***A pergunta certa nao e «quanto mede o coracao» — *e «mede o mesmo que os
# vizinhos?».* *Porque o defeito dele e **um** icone diferente, *e nao um
# tamanho absoluto.*
# ===========================================================================
ICONES = (
    "JSON.stringify((function(){"
    " var ids = ['player-favorite', 'player-shuffle', 'player-previous', 'player-toggle',"
    "   'player-next', 'player-repeat', 'player-volume', 'player-add-playlist'];"
    " var out = [];"
    " ids.forEach(function(id){"
    "   var b = document.getElementById(id);"
    "   if (!b) return;"
    "   var svg = b.querySelector('svg');"
    "   var rb = b.getBoundingClientRect();"
    "   var cs = svg ? getComputedStyle(svg) : null;"
    "   var rs = svg ? svg.getBoundingClientRect() : null;"
    "   out.push({ id: id,"
    "     botao: Math.round(rb.width) + 'x' + Math.round(rb.height),"
    "     svg: rs ? Math.round(rs.width) + 'x' + Math.round(rs.height) : '(sem svg)',"
    "     cssLargura: cs ? cs.width : null,"
    "     cssAltura: cs ? cs.height : null,"
    "     viewBox: svg ? svg.getAttribute('viewBox') : null,"
    "     visivel: rb.width > 0 });"
    " });"
    " return out;"
    " })())"
)
print(f"\n  === 1. FOTO 4 — o coracao contra os vizinhos ===", flush=True)
r = ev(ICONES)
if r and r.startswith("["):
    for item in json.loads(r):
        marca = ""
        if item["svg"] and "x" in item["svg"]:
            try:
                l = int(item["svg"].split("x")[0])
                if l and l < 16: marca = "  <<< ** MENOR **"
            except ValueError:
                pass
        print(f"    {item['id']:22} botao {item['botao']:8}  svg ** {item['svg']:8} **"
              f"  css {item['cssLargura']}x{item['cssAltura']}  {item['viewBox']}{marca}", flush=True)
else:
    print(f"    {r}", flush=True)

# ===========================================================================
# 2. OS TRES DO CARD — *foto 3*
# ===========================================================================
# ***Ele escreveu «alguns icones fora de alinhamento» e deu um recorte com os
# TRES: «Ouvir», «Remover download» e o `...`.***
#
# > ### ***"Logo o que interessa e o `y` e a ALTURA dos tres — *e se partilham
# > ### a mesma linha de base."***
# ===========================================================================
TRES = (
    "JSON.stringify((function(){"
    " var achados = [];"
    " /** ** O `#146`: procuro pelo `aria-label` e pelo `title`, **"
    " /** ** e NAO pelo texto — *o `...` nao tem texto nenhum. ** **/"
    " document.querySelectorAll('button, a').forEach(function(e){"
    "   var t = (e.textContent || '').trim();"
    "   var rot = (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '')"
    "     + ' ' + String(e.className);"
    "   var casou = /^(Ouvir|Remover download)$/.test(t)"
    "     || /mais|more|menu|opcoes|opções|contexto/i.test(rot);"
    "   if (casou) achados.push(e); });"
    " /** ** E as linhas de accoes dos cards. ** **/"
    " document.querySelectorAll('[class*=row-actions i], [class*=card-actions i], [class*=acoes i]')"
    "   .forEach(function(e){ if (e.children.length) achados.push(e); });"
    " var out = [];"
    " achados.slice(0, 14).forEach(function(e){"
    "   var r = e.getBoundingClientRect();"
    "   if (!r.height) return;"
    "   var cs = getComputedStyle(e);"
    "   out.push({ quem: (e.textContent || '').trim().slice(0, 14)"
    "       || (e.getAttribute('aria-label') || '').slice(0, 14)"
    "       || String(e.className).split(' ')[0],"
    "     y: Math.round(r.y), altura: Math.round(r.height), x: Math.round(r.x),"
    "     largura: Math.round(r.width),"
    "     display: cs.display, alignItems: cs.alignItems }); });"
    " /** ** E AGRUPO POR LINHA, que e o que interessa. ** **/"
    " var porLinha = {};"
    " out.forEach(function(o){ var k = o.y; porLinha[k] = (porLinha[k] || 0) + 1; });"
    " return { botoes: out, linhas: porLinha, quantasLinhas: Object.keys(porLinha).length };"
    " })())"
)
print(f"\n  === 2. FOTO 3 — os botoes do card, agrupados por LINHA ===", flush=True)
r2 = ev(TRES)
if r2 and r2.startswith("{"):
    d = json.loads(r2)
    for item in d.get("botoes", []):
        print(f"    {item['quem']:16} x={item['x']:5} y={item['y']:5} "
              f"{item['largura']}x{item['altura']}  {item['display']:10} {item['alignItems']}", flush=True)
    print(f"\n    ** linhas distintas: {d.get('quantasLinhas')} -> {d.get('linhas')} **", flush=True)
else:
    print(f"    {r2}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a rota `#/home` pode nao ter os botoes do card («Ouvir», «Remover download»)", flush=True)
print("    - e o perfil esta VAZIO: sem faixas baixadas, *o «Remover download» nao existe*", flush=True)
print("    - ** logo a foto 3 pode precisar de outra tela **", flush=True)
