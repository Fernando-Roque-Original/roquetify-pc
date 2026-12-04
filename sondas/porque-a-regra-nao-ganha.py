"""O `#209` — *a regra existe, o servidor serve-a, e ela NAO ganha. Porque?*

=============================================================================
O QUE EU JA SEI
=============================================================================
    o `styles.css` do servidor tem a regra ....... ** 1x **  (medido)
    `.text-button[aria-pressed="true"] { color: var(--brand); background: var(--highlight) }`

    e a varredura diz ............................ `#lyrics-follow` ** NAO MUDA NADA **

> ### ***"Logo o defeito e de **especificidade**, *ou a regra esta **dentro** de
> ### algo que nao se aplica."***

=============================================================================
AS TRES HIPOTESES, e como cada uma se mede
=============================================================================
   1. ** ela esta DENTRO de um comentario **  -> *nao aparece em `document.styleSheets`*
   2. ** ela esta DENTRO de um `@media` **    -> *aparece, mas com a condicao*
   3. ** outra regra GANHA **                 -> *o navegador diz QUAL*

***E a terceira e a que interessa: *o `getMatchedCSSRules` nao existe — mas ha
uma forma de perguntar: *por a regra a **frente** e ver se muda.***

> ### ***"Se pondo-a a frente ela ganhar, *entao o defeito e **ordem**.
> ### *Se nao ganhar nem assim, *entao e **especificidade**."***

=============================================================================
E A PERGUNTA DIRETA QUE RESOLVE TUDO
=============================================================================
***O navegador sabe **quais** regras casam com um elemento. *E ele responde por
`document.styleSheets` + `cssText`.***

***Esta sonda faz as DUAS:***
   *1. lista TODAS as regras que casam com `#lyrics-follow` no ficheiro*
   *2. e aplica a regra **a forca** por `style.cssText` para ver a **cor alvo***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  O `#209` — PORQUE E QUE A REGRA NAO GANHA", flush=True)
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
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ===========================================================================
# 1. A REGRA ESTA ONDE? *dentro de um comentario? de um `@media`?*
# ===========================================================================
# ***Percorro as folhas de estilo COMO O NAVEGADOR as leu** — *e nao o ficheiro.*
ONDE = (
    "(function(){"
    " var achou = [];"
    " Array.prototype.forEach.call(document.styleSheets, function(folha){"
    "   var url = folha.href ? folha.href.split('/').pop() : '(inline)';"
    "   function anda(regras, dentro){"
    "     Array.prototype.forEach.call(regras || [], function(r){"
    "       if (r.type === 4 && r.cssRules) { anda(r.cssRules, dentro + ' > @media ' + r.conditionText); return; }"
    "       if (r.selectorText && r.selectorText.indexOf('text-button') >= 0"
    "           && r.selectorText.indexOf('aria-pressed') >= 0)"
    "         achou.push({ folha: url, dentro: dentro || '(raiz)',"
    "           seletor: r.selectorText, corpo: r.style.cssText });"
    "     });"
    "   }"
    "   try { anda(folha.cssRules, ''); } catch (e) { achou.push({ folha: url, erro: String(e).slice(0, 50) }); }"
    " });"
    " return JSON.stringify(achou);"
    " })()"
)
print(f"\n  === 1. e a regra, na folha COMO O NAVEGADOR a leu ===", flush=True)
r = ev(ONDE)
if r and r.startswith("["):
    achados = json.loads(r)
    if not achados:
        print("    ** a regra NAO esta em nenhuma folha lida **", flush=True)
    for a in achados:
        if a.get("erro"):
            print(f"    {a['folha']}  ** erro: {a['erro']} **", flush=True)
        else:
            print(f"    {a['folha']}  ({a['dentro']})", flush=True)
            print(f"      ** {a['seletor']} **", flush=True)
            print(f"      {{ {a['corpo'][:90]} }}", flush=True)
else:
    print(f"    {r}", flush=True)

# ===========================================================================
# 2. E A COR QUE A REGRA QUER — *aplicada a forca*
# ===========================================================================
# ***Se a forca der a cor certa, *a regra **funciona** — *e perde por ordem ou
# especificidade. *Se nem a forca mudar, *entao a cor vem de outro sitio.***
# ===========================================================================
# E O `#210`/`#211` — *a varredura leu uma cor que NAO ERA do botao*
# ===========================================================================
# ***MEDIDO em 23/10/2026, com a `#/home` aberta:***
#
#     o `aria-pressed` ... ** true **
#     como esta ........ ** rgb(30, 215, 96)  |  rgb(36, 36, 36) **   <<< ** ja verde **
#     A FORCA .......... ** rgb(30, 215, 96)  |  rgb(36, 36, 36) **   <<< ** igual **
#
# > ### ***"E o `#210`: *a regra **nao perde nada** — *ela ja esta a ganhar, e o
# > ### botao ja esta verde."***
#
# > ### ***"E o `#211`: *a minha varredura dizia «NAO MUDA NADA» — *e a razao e
# > ### que na `#/home` o painel da letra **nao esta aberto**, *e o
# > ### `#lyrics-follow` nao e visivel."***
#
# ***Logo a leitura e FALSA: *duas leituras iguais de um elemento que nao esta no
# ecra nao provam que ele nao muda.***
#
# > ### ***"E e o `#154` outra vez: *medir um elemento que **nao esta no ecra**
# > ### da um numero, *e o numero mente."***
#
# ---------------------------------------------------------------------------
# E O `#212`: *o `style.cssText` vence, e por isso ele NAO prova quem ganha*
# ---------------------------------------------------------------------------
# > ### ***"Forcar por `style` da a cor final, *e **nao** diz se a regra vence
# > ### sozinha. *Se as duas leituras derem igual, *ou a regra vence, *ou o
# > ### `style` e o unico a mandar."***
#
# ***E a cura e a `1`: *listar as regras que o navegador LEU — *e ver se a
# regra esta la, e **onde**.***
# ===========================================================================
FORCA = (
    "(function(){"
    " var b = document.getElementById('lyrics-follow');"
    " if (!b) return 'nao ha #lyrics-follow nesta tela';"
    " /** ** O `#211` na base: *o botao esta VISIVEL? ** **/"
    " var r = b.getBoundingClientRect();"
    " var cs = getComputedStyle(b);"
    " var visivel = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden';"
    " var original = b.getAttribute('aria-pressed');"
    " function ler(){ var c = getComputedStyle(b);"
    "   return c.color + '  |  ' + c.backgroundColor; }"
    " /** ** Com o `[aria-pressed]` como esta. ** **/"
    " var comoEsta = ler();"
    " /** ** E trocado. ** **/"
    " b.setAttribute('aria-pressed', original === 'true' ? 'false' : 'true');"
    " var trocado = ler();"
    " b.setAttribute('aria-pressed', original);"
    " /** ** E a cor dos DOIS valores alvo, *para saber o que procurar. ** **/"
    " var alvo = document.createElement('span');"
    " alvo.style.color = 'var(--brand)'; alvo.style.background = 'var(--highlight)';"
    " b.appendChild(alvo);"
    " var csA = getComputedStyle(alvo);"
    " var marca = csA.color + '  |  ' + csA.backgroundColor;"
    " alvo.remove();"
    " var cs2 = getComputedStyle(b);"
    " return JSON.stringify({ original: original,"
    "   visivel: visivel, largura: Math.round(r.width), altura: Math.round(r.height),"
    "   comoEsta: comoEsta, trocado: trocado,"
    "   ** marca: marca,"
    "   muda: comoEsta !== trocado,"
    "   bateComAMarca: comoEsta === marca,",
    "   classe: b.className });"
    " })()"
)
print(f"\n  === 2. e a cor do `#lyrics-follow`, *e ele esta VISIVEL?* ===", flush=True)
r2 = ev(FORCA)
if r2 and r2.startswith("{"):
    d = json.loads(r2)
    print(f"    a `class` ................. ** {d['classe']} **", flush=True)
    print(f"    ** visivel? ** ............. ** {d['visivel']} **"
          f"  ({d['largura']}x{d['altura']})", flush=True)
    print(f"    o `aria-pressed` .......... ** {d['original']} **", flush=True)
    print(f"    como esta ................. {d['comoEsta']}", flush=True)
    print(f"    trocado ................... ** {d['trocado']} **", flush=True)
    print(f"    ** a cor da MARCA ** ...... ** {d['marca']} **", flush=True)
    print(flush=True)
    print(f"    ** muda? ** ............... ** {d['muda']} **", flush=True)
    print(f"    ** bate com a marca? ** ... ** {d['bateComAMarca']} **", flush=True)
else:
    print(f"    {r2}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `style.cssText` vence quase tudo, e NAO prova qual regra ganha", flush=True)
print("    - ** a pergunta «qual regra ganha» o navegador so a responde no Inspector **", flush=True)
print("    - e a tela `#/home` pode nao mostrar o painel da letra", flush=True)
