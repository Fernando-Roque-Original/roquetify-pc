"""A FOTO 3 — *os TRES filhos da barra de accoes, medidos juntos.*

=============================================================================
O `#146` E O `#C` DO COFRE
=============================================================================
***A minha 1a busca pelo `...` usou o **texto** — *e ele nao tem texto nenhum.***
***E depois usei «mais ferramentas» — *e o `title` dele e outro.***

***MEDIDO no `src/app.js`, em 23/10/2026:***

    L3183  `actions.className = "** library-row-actions **"`
    L3186  `play.textContent   = "** Ouvir **"`
    L3191  `remove.textContent = "** Remover download **"`  (*ou «Remover»*)
    L3219  `more.className     = "** track-more **"`         <<< ** o nome que o cofre JA tem **
    L3225  `more.title         = \`Mais opções para ${item.name}\``
    L3228  `actions.append(more)`   *— e so `if (item.streamUrl)`*

> ### ***"Logo os TRES sao filhos da MESMA barra — *e por isso a pergunta certa
> ### e: *os tres partilham o `y`?"***

=============================================================================
E O `#150`: *os rotulos dos IRMAOS mudam de largura*
=============================================================================
    `removeDownload = estaNoModoBaixadas() || !isFavorite(item.id)`
       -> ** «Remover download » ** (*16 caracteres*)
       -> ** «Remover» **          (*7 caracteres*)

> ### ***"E num `flex` sem largura fixa, *o `...` e EMPURRADO — *para lados
> ### diferentes, *conforme a variante do irmao."***

***Esta sonda mede, na MESMA linha da biblioteca:***
   *o `x`, o `y` e a altura dos TRES*
   *e o `x` do `...` nas duas variantes do rotulo*
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A FOTO 3 — OS TRES FILHOS DA BARRA DE ACCoes", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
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
print(f"\n  a pagina ** {ev('document.readyState')} **", flush=True)

# ===========================================================================
# E A VISTA TEM DE SER A DE **GRElHA** — *o `#151`/`#152`*
# ===========================================================================
# ***MEDIDO em 23/10/2026, com a `#/library` aberta:***
#
#     ** nao ha `.library-row-actions` nesta tela **   (25 linhas)
#
# > ### ***"E a causa esta na `L438`: *`let libraryView = "** list **"` — *o
# > ### padrao e LISTA, *e as accoes dos tres botoes vivem na **GRElHA**."***
#
#     L5863  `function setLibraryView(view) { … }`
#     L5870  `libraryGridView.addEventListener("click", …… )`
#
# > ### ***"Logo a vista e **estado**, *e nao um URL — *e a `#/library` abre
# > ### sempre em lista."***
#
# > ### ***"E e o `#152`: *eu media a vista ERRADA — *e «nao ha barra» **nao**
# > ### era o defeito dele."***
# ===========================================================================
IR_PARA_GRELHA = (
    "(function(){"
    " var g = document.getElementById('library-grid-view');"
    " if (!g) {"
    "   /** ** O id pode ser outro: procuro o botao do interruptor. ** **/"
    "   var s = document.getElementById('library-view-switch');"
    "   var btns = s ? s.querySelectorAll('button') : [];"
    "   if (btns.length >= 2) { btns[1].click(); return 'cliquei no 2o do interruptor'; }"
    "   return 'nao achei o botao da grelha'; }"
    " g.click();"
    " return 'cliquei no #library-grid-view';"
    " })()"
)
CLASSE_DA_LISTA = (
    "(function(){"
    " var l = document.querySelector('.library-list');"
    " return l ? l.className : 'nao ha .library-list';"
    " })()"
)

# ===========================================================================
# E O `#154` — *«nao existe» nao e «nao esta aqui»*
# ===========================================================================
# ***MEDIDO em 23/10/2026, DEPOIS de clicar na grelha:***
#
#     cliquei no `#library-grid-view` ........ ** respondeu **
#     a lista depois do clique ............... ** nao ha `.library-list` **
#     e eu contei ............................ ** 25 «linhas» **
#
# > ### ***"E as 25 linhas sao `<li>` do PAINEL LATERAL — *as playlists — *e
# > ### nao faixas da biblioteca."***
#
# ***E a causa esta na `L3148`: *sem faixas, *o `renderLibrary` faz `return`
# cedo, *e desenha a mensagem de vazio.***
#
# > ### ***"Logo a app JA DIZ o que se passa — *e a mensagem e a prova:
# > ### *«Nenhuma faixa encontrada.»"***
#
# > ### ***"E e o `#95` outra vez: *«ler o que a app diz» — *e eu contei `<li>`
# > ### em vez de a ler."***
# ===========================================================================
O_QUE_A_APP_DIZ = (
    "(function(){"
    " var c = document.getElementById('library-content')"
    "   || document.querySelector('.library-content')"
    "   || document.querySelector('main');"
    " if (!c) return 'nao achei a area da biblioteca';"
    " var t = (c.textContent || '').trim().replace(/\\s+/g, ' ');"
    " /** ** E conto as FAIXAS a serio: *os `.library-row` e os cartoes. ** **/"
    " var linhas = document.querySelectorAll('.library-row').length;"
    " var cartoes = document.querySelectorAll('.album-card, .result-card, .library-card').length;"
    " var barras = document.querySelectorAll('.library-row-actions').length;"
    " return JSON.stringify({ diz: t.slice(0, 90),"
    "   libraryRow: linhas, cartoes: cartoes, barrasDeAccoes: barras,"
    "   temIsGrid: Boolean(document.querySelector('.library-list.is-grid')) });"
    " })()"
)

print(f"\n  === 0-bis. e indo para a vista de GRElHA ===", flush=True)
print(f"    {ev(IR_PARA_GRELHA)}", flush=True)
time.sleep(1.2)
print(f"    a lista agora tem a classe `is-grid`? ** {ev(CLASSE_DA_LISTA)} **", flush=True)
print(f"\n  === 0-ter. e O QUE A APP DIZ ===", flush=True)
print(f"    {ev(O_QUE_A_APP_DIZ)}", flush=True)

# ===========================================================================
# A BARRA, MEDIDA FILHO A FILHO
# ===========================================================================
BARRA = (
    "JSON.stringify((function(){"
    " var barras = document.querySelectorAll('.library-row-actions');"
    " if (!barras.length) return { erro: 'nao ha `.library-row-actions` nesta tela',"
    "   quantasLinhas: document.querySelectorAll('.library-row, li').length };"
    " /** ** A 1a barra COM o `track-more`, *porque e ele que interessa. ** **/"
    " var alvo = null;"
    " for (var i = 0; i < barras.length; i++)"
    "   if (barras[i].querySelector('.track-more')) { alvo = barras[i]; break; }"
    " if (!alvo) alvo = barras[0];"
    " var cs = getComputedStyle(alvo);"
    " var rb = alvo.getBoundingClientRect();"
    " var filhos = [];"
    " Array.prototype.forEach.call(alvo.children, function(e){"
    "   var r = e.getBoundingClientRect();"
    "   var c2 = getComputedStyle(e);"
    "   filhos.push({ quem: (e.textContent || '').trim().slice(0, 18)"
    "       || (e.className || '').split(' ')[0],"
    "     classe: String(e.className).split(' ')[0],"
    "     x: Math.round(r.x), y: Math.round(r.y),"
    "     largura: Math.round(r.width), altura: Math.round(r.height),"
    "     display: c2.display, alignItems: c2.alignItems,"
    "     /** ** E o ALINHAMENTO VERTICAL, que e a suspeita: ** **/"
    "     verticalAlign: c2.verticalAlign, alignSelf: c2.alignSelf,"
    "     marginTop: c2.marginTop, marginBottom: c2.marginBottom,"
    "     /** ** E o tamanho do SVG dentro. ** **/"
    "     svg: (function(){ var s = e.querySelector('svg');"
    "       if (!s) return null; var rs = s.getBoundingClientRect();"
    "       return Math.round(rs.width) + 'x' + Math.round(rs.height); })() }); });"
    " return {"
    "   barra: { display: cs.display, alignItems: cs.alignItems, gap: cs.gap,"
    "            altura: Math.round(rb.height), x: Math.round(rb.x),"
    "            justify: cs.justifyContent },"
    "   filhos: filhos,"
    "   quantosFilhos: alvo.children.length,"
    "   /** ** E OS Y SAO IGUAIS? *A pergunta toda. ** **/"
    "   ysDistintos: (function(){ var s = {};"
    "     Array.prototype.forEach.call(alvo.children, function(e){"
    "       var r = e.getBoundingClientRect(); if (r.height) s[Math.round(r.y)] = 1; });"
    "     return Object.keys(s); })()"
    " };"
    " })())"
)
print(f"\n  === a barra, medida ===", flush=True)
r = ev(BARRA)
if r and r.startswith("{"):
    d = json.loads(r)
    if d.get("erro"):
        print(f"    ** {d['erro']} **  (linhas na tela: {d.get('quantasLinhas')})", flush=True)
    else:
        b = d["barra"]
        print(f"    a barra: {b['display']} · align `{b['alignItems']}` · gap `{b['gap']}`"
              f" · altura ** {b['altura']} ** · justify `{b['justify']}`", flush=True)
        print(f"    filhos: ** {d['quantosFilhos']} **", flush=True)
        for f in d["filhos"]:
            print(f"      {f['quem']:18} .{f['classe']:14} x={f['x']:5} y={f['y']:5} "
                  f"{f['largura']:4}x{f['altura']:3}  svg={f['svg']}  "
                  f"alignSelf={f['alignSelf']}", flush=True)
        ys = d["ysDistintos"]
        if len(ys) > 1:
            print(f"\n    ** OS FILHOS NAO PARTILHAM O `y`: {ys} **", flush=True)
        else:
            print(f"\n    ** os {d['quantosFilhos']} filhos partilham o `y` = {ys} **", flush=True)
else:
    print(f"    {r}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o perfil esta VAZIO: a biblioteca pode nao ter faixa nenhuma", flush=True)
print("    - e o `track-more` so existe `if (item.streamUrl)`", flush=True)
print("    - *** sem faixa com `streamUrl`, *a barra tem DOIS filhos e nao TRES ***", flush=True)
