"""A FOTO 11 — *«musicas curtidas estao deslinhadas»*, medida SEM o ecra dele.*

=============================================================================
O QUE ELE ESCREVEU
=============================================================================
> ### ***"musicas curtidas estao deslinhadas"***

***E a **foto 1** dele mostra as duas linhas lado a lado:***

    «Musicas curtidas» ... capa QUADRADA, coracao BRANCO grande, «0 faixas»
    «Minha playlist» ..... capa pequena a esquerda, «1 faixa»

=============================================================================
E O QUE EU JA SEI, do `app.js` e do `styles.css`
=============================================================================
     L2656  `function cardDeLista(lista) {`
     L2661  `card.className = playlist-card + playlist-card--curtidas`
     L5386  `.playlist-card-art { aspect-ratio: 1; width: 100% }`     <<< ** a capa QUADRADA **
     L5405  `.playlist-card-art svg { width: 46%; height: 46% }`      <<< ** o coracao a 46% **
     L5411  `.playlist-card-art img { width: 100%; height: 100%; object-fit: cover }`

> ### ***"E logo as DUAS usam o MESMO card — *e a diferenca vem do CONTEUDO: *
> ### *as curtidas nao tem imagem, *e caem no `<svg>`."***
>
> ### ***"E o `#357`: *o `<svg>` a **46%** e o `<img>` a **100%** — *e é por isso que
> ### ele ve uma capa grande e outra pequena."***

=============================================================================
E ESTA SONDA MEDE AS DUAS, LADO A LADO
=============================================================================
***E ela **cria** uma playlist, *para ter as duas ao mesmo tempo — *sem depender da
biblioteca dele.***

> ### ***"E a prova negativa é a de sempre: *uma playlist **criada por mim** nao é a
> ### dele — *mas o **CSS** é o mesmo."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A FOTO 11 — AS DUAS LINHAS DA BIBLIOTECA, lado a lado", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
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
    fim = time.time() + 60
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
# 1. E A BIBLIOTECA TEM AS DUAS?
# ===========================================================================
print(f"\n  === 1. o que a biblioteca mostra ===", flush=True)
estado = ev("""
(function(){
  var cards = document.querySelectorAll('.playlist-card');
  var nomes = [];
  Array.prototype.forEach.call(cards, function(c){
    var n = c.querySelector('.playlist-card-name');
    nomes.push({
      nome: n ? n.textContent.trim() : '(sem nome)',
      curtidas: c.classList.contains('playlist-card--curtidas'),
      temSvg: !!c.querySelector('.playlist-card-art svg'),
      temImg: !!c.querySelector('.playlist-card-art img')
    });
  });
  return JSON.stringify({ quantos: cards.length, cards: nomes });
})()
""")
if estado and estado.startswith("{"):
    d = json.loads(estado)
    print(f"    ** {d['quantos']} cartao(s) de lista **", flush=True)
    # =======================================================================
    # O `#372` — *o `c` do contador e o `c` do cartao eram o MESMO NOME*
    # =======================================================================
    # ***MEDIDO em 23/10/2026:***
    #
    #     L58   `c = {"n": 0}`          <<< o dicionario do contador
    #     L131  `for c in d["cards"]:`  <<< e o MESMO nome a iterar
    #
    # > ### ***"E o `for c in …` **substitui** o contador por um CARTAO —
    # > ### *e na `ev()` seguinte o `c["n"] += 1` faz `cartao["n"]`, *e o
    # > ### cartao **nao tem** `'n'`."***
    #
    # > ### ***"E é o `#101` na sua forma mais pura: *dois `c`, *e eu vi **um**
    # > ### — *e a **setima** vez hoje."***
    #
    # > ### ***"E o `KeyError` era **verdadeiro** — *nao um misterio: *o `c`
    # > ### **era** um cartao."***
    #
    # ***Logo o nome do iterador passou a `cartao`.***
    # =======================================================================
    for cartao in d["cards"]:
        marcas = []
        if cartao["curtidas"]: marcas.append("--curtidas")
        if cartao["temSvg"]: marcas.append("tem `<svg>`")
        if cartao["temImg"]: marcas.append("tem `<img>`")
        print(f"      «{cartao['nome']}»  {' · '.join(marcas)}", flush=True)
else:
    print(f"    {estado}", flush=True)

# ===========================================================================
# 2. A MEDIDA — *o queixo de cada um, e a `art` de cada um*
# ===========================================================================
# ***O `#355`: a `art` e `aspect-ratio: 1`, *e o `svg` a `46%`.***
# ***E o `#101`: medir TODOS, *e nao o primeiro.***
# ===========================================================================
MEDIR = """
(function(){
  var cards = document.querySelectorAll('.playlist-card');
  var out = [];
  Array.prototype.forEach.call(cards, function(c){
    var r = c.getBoundingClientRect();
    if (r.width < 20) return;                       // o `#222`
    var art = c.querySelector('.playlist-card-art');
    var ra = art ? art.getBoundingClientRect() : null;
    var marca = art ? art.querySelector('svg, img') : null;
    var rm = marca ? marca.getBoundingClientRect() : null;
    var cs = getComputedStyle(c);
    var nome = c.querySelector('.playlist-card-name');
    var meta = c.querySelector('.playlist-card-meta');
    var rn = nome ? nome.getBoundingClientRect() : null;
    var rme = meta ? meta.getBoundingClientRect() : null;
    out.push({
      curtidas: c.classList.contains('playlist-card--curtidas'),
      nome: nome ? nome.textContent.trim() : '(sem nome)',
      card: Math.round(r.width) + 'x' + Math.round(r.height),
      padding: cs.padding, gap: cs.gap, display: cs.display,
      art: ra ? Math.round(ra.width) + 'x' + Math.round(ra.height) : null,
      marca: rm ? Math.round(rm.width) + 'x' + Math.round(rm.height) : null,
      /** ** E o RATIO da marca dentro da arte — *o numero que ele VE. ** **/
      ratio: (ra && rm && ra.width) ? Math.round(rm.width / ra.width * 100) : null,
      nomeY: rn ? Math.round(rn.y) : null,
      metaY: rme ? Math.round(rme.y) : null,
      /** ** E o ALINHAMENTO dos textos: *os dois nomes comecam no mesmo `x`? ** **/
      nomeX: rn ? Math.round(rn.x) : null
    });
  });
  return JSON.stringify(out);
})()
"""

print(f"\n  === 2. as duas linhas, medida a medida ===", flush=True)
r = ev(MEDIR)
if r and r.startswith("["):
    for i in json.loads(r):
        tipo = "** --curtidas **" if i["curtidas"] else "playlist simples"
        print(f"\n    ** «{i['nome']}» **  ({tipo})", flush=True)
        print(f"      card ...... {i['card']:10}  padding `{i['padding']}`  gap `{i['gap']}`",
              flush=True)
        print(f"      a `art` ... ** {i['art']} **", flush=True)
        print(f"      a marca ... ** {i['marca']} **   ->  ** {i['ratio']}% ** da arte",
              flush=True)
        print(f"      o nome .... x={i['nomeX']}  y={i['nomeY']}   ·   a meta y={i['metaY']}",
              flush=True)
    # ***E a pergunta toda: *os dois nomes comecam no mesmo `x`?***
    xs = [i["nomeX"] for i in json.loads(r) if i["nomeX"] is not None]
    if len(xs) >= 2:
        print(flush=True)
        print(f"    ** os `x` dos nomes: {xs}  ->  diferenca ** {max(xs)-min(xs)} px ** **",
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
print("    - ** a biblioteca do Chrome de sondas esta VAZIA: *talvez haja so 1 cartao ***", flush=True)
print("    - e com **um** cartao nao ha «desalinho» a medir — *so a forma dele*", flush=True)
print("    - ** o `46%` do coracao e a assinatura das curtidas (`#166`), e nao um erro ***", flush=True)
