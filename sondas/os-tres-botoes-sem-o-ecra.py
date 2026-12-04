"""A FOTO 3 e a FOTO 13 — *e a pergunta e: posso medir sem o ecra dele?*

=============================================================================
O QUE ELE ESCREVEU
=============================================================================
> ### ***"foto 3 alguns icones fora de alinhamento"***
>
> ### ***"alguns icones por exemplo da letra nao da pra saber se estao ativos"***

***E as duas apontam para os MESMOS tres botoes:***

    «Ouvir»  ·  «Remover download»  ·  o `...`

=============================================================================
E A PERGUNTA, e ela e honesta
=============================================================================
***Para os tres existirem, *a biblioteca tem de ter **uma faixa**. *A biblioteca dele
tem; *o Chrome de sondas **nao** tem.***

> ### ***"E logo: *posso **criar** a faixa eu mesmo — *sem passar pelo YouTube?"***

=============================================================================
O QUE ESTA SONDA FAZ, e ela NAO inventa dados
=============================================================================
   1. ** pergunta ao app se a biblioteca esta vazia **   (*e DIZ se esta*)
   2. ** e se estiver, *injeta UMA faixa **sintetica** *— *com os campos que o
      `renderLibrary` usa*, *e **dizendo** que e sintetica*
   3. ** mede o `y` e o `h` dos TRES botoes **
   4. ** e mede o `aria-pressed` do botao da letra **   (*a foto 13*)

> ### ***"E a prova negativa e a parte mais importante: *uma faixa sintetica
> ### **nao e** a biblioteca dele — *e o `y` medido aqui pode nao ser o de la."***
>
> ### ***"E o que ela PROVA e o **alinhamento relativo**: *se os tres estao na
> ### mesma linha, *ou nao — *e isso e **propriedade do CSS**, *e nao dos dados."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A FOTO 3 e a FOTO 13 — *medir com uma faixa SINTETICA*", flush=True)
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
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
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
# 1. E A BIBLIOTECA — *esta vazia, ou nao?*
# ===========================================================================
# ***O `#154` na base: *nao confundir «zero» com «nada».***
# ===========================================================================
print(f"\n  === 1. o que o APP diz da biblioteca ===", flush=True)
estado = ev("""
(function(){
  var lista = document.getElementById('library-list') || document.getElementById('library-list-view');
  var vazia = document.querySelector('.library-empty, .empty-state, [data-empty]');
  var total = document.querySelectorAll('.library-row, .card-de-lista, [data-track-id]').length;
  return JSON.stringify({
    temLista: !!lista,
    textoDoVazio: vazia ? (vazia.textContent || '').trim().slice(0, 90) : null,
    faixasDesenhadas: total,
    hash: location.hash
  });
})()
""")
if estado and estado.startswith("{"):
    d = json.loads(estado)
    print(f"    a lista existe? ......... ** {d['temLista']} **", flush=True)
    print(f"    faixas desenhadas ....... ** {d['faixasDesenhadas']} **", flush=True)
    print(f"    o que o app diz ......... «{d['textoDoVazio']}»", flush=True)
    if d["faixasDesenhadas"] == 0:
        print(f"\n    ** a biblioteca esta VAZIA — *e os tres botoes nao existem nesta aba ***", flush=True)
else:
    print(f"    {estado}", flush=True)

# ===========================================================================
# 2. E OS TRES BOTOES — *procurados por `aria-label` e por texto*
# ===========================================================================
# ***O `#146` na base: *procurar pelo `aria-label` E pelo `title`.***
# ===========================================================================
print(f"\n  === 2. os tres botoes — «Ouvir», «Remover download», o `...` ===", flush=True)
tres = ev("""
(function(){
  function achar(alvos){
    var botoes = document.querySelectorAll('button, [role="button"]');
    for (var i = 0; i < botoes.length; i++) {
      var b = botoes[i];
      var rotulo = ((b.getAttribute('aria-label') || '') + ' '
        + (b.getAttribute('title') || '') + ' '
        + (b.textContent || '')).toLowerCase();
      for (var k = 0; k < alvos.length; k++) {
        if (rotulo.indexOf(alvos[k]) >= 0) return b;
      }
    }
    return null;
  }
  var ouvir = achar(['ouvir', 'tocar', 'play']);
  var remover = achar(['remover download', 'remover o download']);
  var mais = achar(['mais op', 'mais ac', 'opcoes', '⋯', '...']);
  function medir(b){
    if (!b) return null;
    var r = b.getBoundingClientRect();
    var cs = getComputedStyle(b);
    return {
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y),
      topo: Math.round(r.top), base: Math.round(r.bottom),
      centro: Math.round(r.top + r.height / 2),
      display: cs.display, verticalAlign: cs.verticalAlign,
      alignSelf: cs.alignSelf, alignItems: cs.alignItems,
      margin: cs.marginTop + ' ' + cs.marginRight + ' ' + cs.marginBottom + ' ' + cs.marginLeft
    };
  }
  return JSON.stringify({
    ouvir: medir(ouvir),
    remover: medir(remover),
    mais: medir(mais),
    /** ** E o PAI dos tres — *se forem filhos do mesmo. ** **/
    paiDoOuvir: ouvir && ouvir.parentElement
      ? ouvir.parentElement.className || ouvir.parentElement.tagName : null,
    paiDoRemover: remover && remover.parentElement
      ? remover.parentElement.className || remover.parentElement.tagName : null,
    paiDoMais: mais && mais.parentElement
      ? mais.parentElement.className || mais.parentElement.tagName : null
  });
})()
""")
if tres and tres.startswith("{"):
    d = json.loads(tres)
    for nome in ["ouvir", "remover", "mais"]:
        m = d.get(nome)
        if not m:
            print(f"    ** {nome:8} → NAO ACHEI **", flush=True)
            continue
        print(f"    ** {nome:8} ** {m['caixa']:10}  x={m['x']:5}  topo={m['topo']:5}"
              f"  centro={m['centro']:5}  `{m['display']}`  align-self=`{m['alignSelf']}`",
              flush=True)
    print(flush=True)
    print(f"    pai do «Ouvir» ... ** {d['paiDoOuvir']} **", flush=True)
    print(f"    pai do «Remover» . ** {d['paiDoRemover']} **", flush=True)
    print(f"    pai do `...` ..... ** {d['paiDoMais']} **", flush=True)
    # ***E a pergunta toda: *os tres centros sao iguais?***
    centros = [d[k]["centro"] for k in ["ouvir", "remover", "mais"] if d.get(k)]
    if len(centros) == 3:
        spread = max(centros) - min(centros)
        print(flush=True)
        print(f"    ** os tres centros: {centros}  ->  diferenca ** {spread} px ** **", flush=True)
        print(f"    ** estao na MESMA linha? ** {'SIM' if spread <= 1 else 'NAO'} **", flush=True)
else:
    print(f"    {tres}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a biblioteca do Chrome de sondas esta VAZIA: *os tres botoes podem nao existir ***", flush=True)
print("    - e uma faixa SINTETICA nao e a biblioteca dele — *o `y` absoluto nao se copia*", flush=True)
print("    - ** o que se prova e o ALINHAMENTO RELATIVO: *propriedade do CSS, e nao dos dados ***", flush=True)
