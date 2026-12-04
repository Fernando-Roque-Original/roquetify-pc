"""A AUDITORIA DA DECIMA LISTA — *o que e verdade ANTES de eu mexer.*

=============================================================================
A REGRA QUE O OPERADOR DEU
=============================================================================
> ### ***«caso tudo isso sejam reclamaçoes antigas verifique antes de sair mudando»***

***Logo esta sonda NAO corrige nada.*** *Ela **mede** os treze pontos da lista, *e
diz quais sao verdade hoje.*

***E ela distingue **«zero» de «nada»*** — *um `0` que vem de `0x0` e uma mentira
educada (o `#107`).*
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
ALVO_URL = "http://127.0.0.1:4173/#/library"

print("=" * 100, flush=True)
print("  A DECIMA LISTA — O QUE E VERDADE ANTES DE MEXER", flush=True)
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
time.sleep(3)
print(f"\n  a pagina ** {ev('document.readyState')} **  ·  janela ** {ev('innerWidth')}x{ev('innerHeight')} **", flush=True)

# ===========================================================================
# 1. A LISTA DE ELEMENTOS-CHAVE, e se cada um EXISTE
# ===========================================================================
EXISTE = (
    "JSON.stringify((function(){"
    " /** ** Os ids REAIS** - *e o `#109` foi eu ter inventado tres deles na 1a versao:*"
    " ** `vitrine-shuffle` -> ** `vtr-shuffle` **, e `player-play`/`vtr-progresso-barra` NAO existem. ** **/"
    " var ids = ['player-progress','player-current','player-duration','player-art',"
    "   'player-favorite','player-add-playlist','vitrine-toggle','vtr-shuffle',"
    "   'vtr-visual-ligar','vtr-visual-estilo','lyrics-status','playlist-import-dialog',"
    "   'player-shuffle','player-repeat','vtr-progresso','playback-toggle'] ;"
    " var out = {};"
    " ids.forEach(function(id){ var e = document.getElementById(id);"
    "   if (!e) { out[id] = 'NAO EXISTE'; return; }"
    "   var r = e.getBoundingClientRect();"
    "   out[id] = (r.width > 0 && r.height > 0)"
    "     ? ('existe ' + Math.round(r.width) + 'x' + Math.round(r.height))"
    "     : ('existe e mede 0x0'); });"
    " return out;"
    " })())"
)
print(f"\n  === 1. os elementos-chave existem? ===", flush=True)
r = ev(EXISTE)
if r and r.startswith("{"):
    for k, v in json.loads(r).items():
        marca = "**" if "NAO EXISTE" in v else "  "
        print(f"  {marca} {k:24} {v}", flush=True)

# ===========================================================================
# 2. FOTO 7 — A BARRA DE PROGRESSO: *o valor existe? a faixa esta pintada?*
# ===========================================================================
print(f"\n  === 2. FOTO 7 — a barra de progresso ===", flush=True)
BARRA = (
    "JSON.stringify((function(){"
    " var b = document.getElementById('player-progress');"
    " if (!b) return { erro: 'nao existe' };"
    " var cs = getComputedStyle(b);"
    " var faixa = getComputedStyle(b, '::-webkit-slider-runnable-track');"
    " var ponto = getComputedStyle(b, '::-webkit-slider-thumb');"
    " return {"
    "   value: b.value, min: b.min, max: b.max,"
    "   /** ** O que o `app.js` escreve. ** **/"
    "   temValor: b.value !== '' && b.value !== '0',"
    "   /** ** E o que o CSS pinta. ** **/"
    "   faixaHeight: faixa.height,"
    "   faixaBg: faixa.background.slice(0, 90),"
    "   pontoBg: ponto.backgroundColor,"
    "   pontoTamanho: ponto.width + 'x' + ponto.height,"
    "   /** ** E a cor do preenchimento: *`--brand` ou `--soft`? ** **/"
    "   usaBrand: /30,\\s*215|1ed760/i.test(faixa.background),"
    "   /** ** E a cor de PREENCHIMENTO tem um gradiente? ** **/"
    "   temGradiente: /gradient/i.test(faixa.background)"
    " };"
    " })())"
)
print(f"    {ev(BARRA)}", flush=True)

# ===========================================================================
# 3. FOTO 4 — O CORACAO: *e um emoji, um SVG, ou um glifo de fonte?*
# ===========================================================================
print(f"\n  === 3. FOTO 4 — o coracao esta quebrado? ===", flush=True)
CORACAO = (
    "JSON.stringify((function(){"
    " var out = [];"
    " /** ** Todos os elementos cujo texto tem um coracao. ** **/"
    " var todos = document.querySelectorAll('*');"
    " for (var i = 0; i < todos.length && out.length < 8; i++) {"
    "   var e = todos[i];"
    "   if (e.children.length) continue;"
    "   var t = (e.textContent || '');"
    "   if (!/[\\u2661\\u2665\\u2764\\u{1F5A4}\\u{1F499}\\u{1F49A}\\u{1F49C}\\u2764\\uFE0F]/u.test(t)) continue;"
    "   out.push({ quem: e.tagName + '.' + String(e.className).split(' ')[0],"
    "              texto: t.slice(0, 24), fonte: getComputedStyle(e).fontFamily.slice(0, 60) });"
    " }"
    " /** ** E os SVG com `path` que parecam coracao. ** **/"
    " var svgs = document.querySelectorAll('svg');"
    " return { comCoracao: out, quantosSvg: svgs.length };"
    " })())"
)
print(f"    {ev(CORACAO)}", flush=True)

# ===========================================================================
# 4. FOTO 5 — O ALEATORIO DA VITRINE: *muda ao clicar?*
# ===========================================================================
print(f"\n  === 4. FOTO 5 — o aleatorio da vitrine ===", flush=True)
ALEATORIO = (
    "JSON.stringify((function(){"
    " var cands = ['vitrine-shuffle','vtr-shuffle','player-shuffle'];"
    " var out = {};"
    " cands.forEach(function(id){ var e = document.getElementById(id);"
    "   if (!e) { out[id] = 'NAO EXISTE'; return; }"
    "   var cs = getComputedStyle(e);"
    "   out[id] = { aria: e.getAttribute('aria-pressed'),"
    "               classe: e.className,"
    "               cor: cs.color, fundo: cs.backgroundColor,"
    "               opacity: cs.opacity }; });"
    " return out;"
    " })())"
)
print(f"    ANTES: {ev(ALEATORIO)}", flush=True)
# **E clico no da vitrine** - *e comparo.*
ev("(function(){ var e = document.getElementById('vitrine-shuffle') || document.getElementById('player-shuffle');"
   " if (e) { e.click(); return 1; } return 0; })()")
time.sleep(1.2)
print(f"    DEPOIS: {ev(ALEATORIO)}", flush=True)

# ===========================================================================
# 5. FOTO 8 — A CAPA DO MINI PLAYER: *e o botao `+` esta la?*
# ===========================================================================
print(f"\n  === 5. FOTO 8 — a capa do mini player, e o botao `+` ===", flush=True)
MINI = (
    "JSON.stringify((function(){"
    " document.body.classList.add('is-mini-player');"
    " var capa = document.getElementById('player-art');"
    " var mais = document.getElementById('player-add-playlist');"
    " var np = document.querySelector('.now-playing');"
    " function cx(e){ if (!e) return null; var r = e.getBoundingClientRect();"
    "   var cs = getComputedStyle(e);"
    "   return { tamanho: Math.round(r.width) + 'x' + Math.round(r.height),"
    "            radius: cs.borderRadius, border: cs.borderWidth + ' ' + cs.borderStyle + ' ' + cs.borderColor,"
    "            objectFit: cs.objectFit, display: cs.display, opacity: cs.opacity }; }"
    " return { capa: cx(capa), mais: cx(mais), nowPlaying: cx(np),"
    "          colunas: np ? getComputedStyle(np).gridTemplateColumns : null };"
    " })())"
)
print(f"    {ev(MINI)}", flush=True)

# ===========================================================================
# 6. FOTO 3 — OS TRES BOTOES DO CARD: *estao na mesma linha?*
# ===========================================================================
print(f"\n  === 6. FOTO 3 — os botoes do card ===", flush=True)
CARDBOTOES = (
    "JSON.stringify((function(){"
    " var linhas = document.querySelectorAll('.library-list.is-grid .library-row-actions');"
    " if (!linhas.length) return { erro: 'sem linhas em grelha nesta tela', hash: location.hash };"
    " var acoes = linhas[0];"
    " var out = [];"
    " Array.prototype.slice.call(acoes.children).forEach(function(b){"
    "   var r = b.getBoundingClientRect();"
    "   out.push({ quem: (b.textContent || '').trim().slice(0, 18) || b.className.split(' ')[0],"
    "              x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }); });"
    " var ys = out.map(function(o){ return o.y; });"
    " return { botoes: out, mesmoY: Math.max.apply(null, ys) - Math.min.apply(null, ys) };"
    " })())"
)
print(f"    {ev(CARDBOTOES)}", flush=True)

# ===========================================================================
# 7. FOTO 1 — O BOTAO DIREITO NA PLAYLIST
# ===========================================================================
print(f"\n  === 7. FOTO 1 — o botao direito na playlist ===", flush=True)
DIREITO = (
    "JSON.stringify((function(){"
    " /** ** Todas as linhas de playlist / colecao. ** **/"
    " var cands = document.querySelectorAll('.playlist-row, .collection-row, .library-row, .album-card, .result-card');"
    " var out = [];"
    " for (var i = 0; i < cands.length && out.length < 6; i++) {"
    "   var e = cands[i];"
    "   /** ** Ha um handler de `contextmenu`? *Nao da para saber pelo DOM.* ** **/"
    "   out.push({ quem: String(e.className).split(' ').slice(0,2).join('.'),"
    "              temMenu: Boolean(e.querySelector('.track-more, [aria-haspopup], button[title*=menu i]')),"
    "              botoes: e.querySelectorAll('button').length });"
    " }"
    " return { quantasLinhas: cands.length, amostra: out,"
    "          temMenuGlobal: Boolean(document.getElementById('track-context-menu') || document.querySelector('.context-menu')) };"
    " })())"
)
print(f"    {ev(DIREITO)}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o perfil do Chrome esta VAZIO: a biblioteca nao tem as faixas dele", flush=True)
print("    - e a janela e a do Chrome, nao a 1920 do app — *logo os `x` sao outros*", flush=True)
print("    - ** o que conta aqui e a EXISTENCIA e a RELACAO, e nao os numeros absolutos **", flush=True)
