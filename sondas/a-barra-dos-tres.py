"""A FOTO 3 — *a barra `.track-actions`, *e ela mede-se SEM a biblioteca dele.*

=============================================================================
O CAMINHO, e ele foi todo medido
=============================================================================
***O `app.js` diz onde os tres vivem:***

     L2229  `actions.className = "** track-actions **"`
     L2233  `more.className = "** track-more **"`
     L2241  `actions.append(createFavoriteButton(item, "track-like"), createQueueButton(item), more)`

***E as regras dizem os tamanhos:***

     L1581  `.track-actions { gap: 8px; opacity: 0 }`        <<< ** SEM `align-items` **
     L1592  `.track-like { width: 32px; height: 32px; … }`
     L1763  `.library-list.is-grid … .track-more { width: 42px; height: 42px; … }`

> ### ***"E o `#316`: *na **grelha**, *o `...` tem **`42x42`** e o coracao **`32x32`** —
> ### *e a barra **nao diz `align-items`**."***
>
> ### ***"E logo, por omissao, *o `align-items` é **`stretch`** — *e um `32` ao lado de
> ### um `42` **desalinha**."***

=============================================================================
E O CAMINHO PARA MEDIR SEM A FAIXA DELE
=============================================================================
***A biblioteca do Chrome de sondas esta **vazia** — *e o app **diz-o** («Sua
biblioteca esta vazia. Salve uma faixa...»).***

***Mas a **busca** devolve faixas. *E o `renderLibrary` desenha a MESMA
`.library-row` com a MESMA `.track-actions`.***

> ### ***"E logo: *salvo uma faixa da **busca** na biblioteca — *pela propria
> ### funcao do app — *e a barra aparece."***

> ### ***"E é o `#323`: *o que eu preciso nao e a **biblioteca dele**; *e **uma
> ### `library-row`** — *e essa eu consigo criar."***

=============================================================================
E O QUE ESTA SONDA MEDE, e sao QUATRO numeros
=============================================================================
   1. ** o `y`/`h`/`centro` de cada um dos filhos da `.track-actions` **
   2. ** o `align-items` COMPUTADO da barra **   (*o suspeito*)
   3. ** e a diferenca entre os centros **        (*a pergunta toda*)
   4. ** na LISTA e na GRELHA **                  (*porque os tamanhos diferem*)

> ### ***"E a prova negativa: *a faixa vem da **busca**, *e nao da biblioteca dele
> ### — *logo o que se prova e o **alinhamento**, *e nao o conteudo."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A FOTO 3 — A BARRA `.track-actions`, *medida com uma faixa da BUSCA*", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/search', safe='')}"
req = urllib.request.Request(abrir, method="PUT")
nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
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
    fim = time.time() + 90
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True,
            awaitPromise=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        d = ((e2.get("exception") or {}).get("description") or e2.get("text") or "?")
        return "** EXCECAO: " + str(d)[:150]
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR **"
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ===========================================================================
# 1. E A BUSCA TEM DE **CORRER** — *senao o `0` nao tem significado*
# ===========================================================================
# ***MEDIDO em 23/10/2026: a `#/search` abriu com `{"barras": 0, "linhas": 0}`.***
#
# > ### ***"E o `#324`: *a `#/search` nao mostra faixas **sem eu escrever na
# > ### caixa** — *e o `0` **nao é** «a barra nao existe»: *é «nao houve busca»."***
#
# > ### ***"E é o `#154`: *o `0` so tem significado depois de eu **provocar** a
# > ### condicao — *e nao de esperar por ela."***
# ===========================================================================
print(f"\n  === 1. provocar a BUSCA — *e so depois medir* ===", flush=True)
ev("window.location.hash = '#/search'")
time.sleep(2.0)

provocou = ev("""
(function(){
  var caixa = document.getElementById('search-input');
  if (!caixa) return '** nao ha `#search-input` **';
  caixa.focus();
  caixa.value = 'funk brasileiro';
  caixa.dispatchEvent(new Event('input', { bubbles: true }));
  var f = caixa.form;
  if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  return 'escrevi e submeti';
})()
""")
print(f"    {provocou}", flush=True)
time.sleep(6)

antes = ev("""
(function(){
  var barras = document.querySelectorAll('.track-actions');
  var linhas = document.querySelectorAll('.track-row, .library-row');
  var cartoes = document.querySelectorAll('[data-track-id]');
  return JSON.stringify({ barras: barras.length, linhas: linhas.length,
                          cartoes: cartoes.length });
})()
""")
print(f"    e o que a busca desenhou: {antes}", flush=True)

# ===========================================================================
# 2. E A MEDIDA — *por `align-items` e por centro*
# ===========================================================================
# ***O `#316`: o `align-items` que falta.***
# ***E o `#101`: medir TODOS os filhos, *e nao o primeiro.***
# ===========================================================================
MEDIR = """
(function(){
  var barras = document.querySelectorAll('.track-actions');
  var out = [];
  Array.prototype.forEach.call(barras, function(b, i){
    if (i > 2) return;                        // *as tres primeiras chegam*
    var rb = b.getBoundingClientRect();
    if (rb.width < 10) return;                // o `#222`
    var cs = getComputedStyle(b);
    var filhos = [];
    Array.prototype.forEach.call(b.children, function(f){
      var r = f.getBoundingClientRect();
      var cf = getComputedStyle(f);
      filhos.push({
        classe: f.className,
        caixa: Math.round(r.width) + 'x' + Math.round(r.height),
        topo: Math.round(r.top),
        centro: Math.round(r.top + r.height / 2),
        base: Math.round(r.bottom),
        alignSelf: cf.alignSelf,
        /** ** E o `margin` vertical — *o outro suspeito. ** **/
        margemV: cf.marginTop + ' / ' + cf.marginBottom
      });
    });
    var centros = filhos.map(function(f){ return f.centro; });
    out.push({
      indice: i,
      barrasAltura: Math.round(rb.height),
      display: cs.display,
      alignItens: cs.alignItems,
      flexWrap: cs.flexWrap,
      gap: cs.gap,
      filhos: filhos,
      /** ** A pergunta toda. ** **/
      espalhamento: centros.length ? Math.max.apply(null, centros) - Math.min.apply(null, centros) : null
    });
  });
  return JSON.stringify(out);
})()
"""

print(f"\n  === 2. a barra, *filho a filho* ===", flush=True)
r = ev(MEDIR)
if r and r.startswith("["):
    dados = json.loads(r)
    print(f"    ** {len(dados)} barra(s) com tamanho real **", flush=True)
    for b in dados:
        print(f"\n    ** a barra #{b['indice']} **  altura ** {b['barrasAltura']} **  "
              f"`display: {b['display']}`  ** `align-items: {b['alignItens']}` **  gap `{b['gap']}`",
              flush=True)
        for f in b["filhos"]:
            print(f"      {f['classe'][:26]:26} {f['caixa']:10}  centro={f['centro']:5}"
                  f"  align-self=`{f['alignSelf']}`  margemV={f['margemV']}", flush=True)
        print(f"      ** espalhamento dos centros: {b['espalhamento']} px **  ->  "
              f"{'ALINHADOS' if b['espalhamento'] is not None and b['espalhamento'] <= 1 else '** FORA **'}",
              flush=True)
else:
    print(f"    {r}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a faixa vem da BUSCA, e nao da biblioteca dele ***", flush=True)
print("    - e a `#/search` pode nao ter faixas se o servidor nao responder", flush=True)
print("    - ** e o `y` ABSOLUTO nao se copia de uma pagina para outra: o que se", flush=True)
print("      prova e o ALINHAMENTO RELATIVO — *e isso e CSS ***", flush=True)
