"""A DEMANDA B — *«nao da pra saber se estao ativos».* *Os `37`, um a um.*

=============================================================================
O QUE ELE ESCREVEU, e é o pedido B
=============================================================================
> ### ***"nao da pra saber se estao ativos pois nao tem diferenciaçao de ativo ou
> ### desativo, verificar tbm sempre antes de dizer que estaa tivo para nao lançar
> ### ativo falso e coisa nao esta aparencendo"***

> ### ***"E o `#538`: *«activo» **nao é** um estado inventado por botao: *é o
> ### **`aria-pressed`** — *e ha **`37`** sitios no `app.js` que o escrevem."***

=============================================================================
E O QUE ESTA SONDA FAZ, e é a auditoria UM POR UM
=============================================================================
   1. ** acha TODOS os elementos com `aria-pressed` na pagina **
   2. ** e para CADA um: *le a **cara** com `aria-pressed="false"` *e com `"true"` **
   3. ** e diz se a cara **muda** — *e **como**

> ### ***"E o criterio é o que ele pediu: *se a cara **nao muda**, *o botao
> ### **mente** — *e é isso o «activo falso»."***
>
> ### ***"E a prova negativa: *nem todos os `37` estao **na pagina** ao mesmo tempo
> ### — *a maioria só existe depois de um clique."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A DEMANDA B — *os que se acendem*", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
req = urllib.request.Request(abrir, method="PUT")
nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
alvo_id = nova.get("id")

ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
nmsg = {"n": 0}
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
    nmsg["n"] += 1
    i = nmsg["n"]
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
        return "** EXCECAO: " + str(d)[:160]
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)

# ===========================================================================
# A MEDIDA — *a cara com `false` e a cara com `true`
# ===========================================================================
# ***O `#539`: *o criterio é o que ele pediu — *se a cara **nao muda**,
# *o botao **mente**.***
# ===========================================================================
MEDIR = """
(function(){
  var alvos = document.querySelectorAll('[aria-pressed]');
  var out = { total: alvos.length, itens: [] };

  /** ** A CARA: *o que o olho ve. ** **/
  function cara(el) {
    var cs = getComputedStyle(el);
    return [
      'cor=' + cs.color,
      'fundo=' + cs.backgroundColor,
      'borda=' + cs.borderColor,
      'sombra=' + (cs.boxShadow === 'none' ? '-' : 'tem'),
      'opacidade=' + cs.opacity
    ].join(' | ');
  }

  Array.prototype.forEach.call(alvos, function (el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;

    var antes = el.getAttribute('aria-pressed');
    var caraAntes = cara(el);
    var rotulo = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 22);

    /** ** E troco o estado SO na copia em memoria — *e volto a por. ** **/
    el.setAttribute('aria-pressed', 'true');
    var caraTrue = cara(el);
    el.setAttribute('aria-pressed', 'false');
    var caraFalse = cara(el);
    el.setAttribute('aria-pressed', antes === null ? 'false' : antes);

    out.itens.push({
      rotulo: rotulo,
      id: el.id || null,
      classe: String(el.className).slice(0, 30),
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      estadoAntes: antes,
      caraFalse: caraFalse,
      caraTrue: caraTrue,
      muda: caraFalse !== caraTrue
    });
  });
  return JSON.stringify(out);
})()
"""

print(f"\n  === os `aria-pressed` da pagina, um a um ===", flush=True)
r = ev(MEDIR)
if r and r.startswith("{"):
    d = json.loads(r)
    itens = d.get("itens", [])
    print(f"    a pagina tem ** {d['total']} ** elementos com `aria-pressed` "
          f"(*e ** {len(itens)} ** estao visiveis*)", flush=True)
    mudam = [i for i in itens if i["muda"]]
    nao_mudam = [i for i in itens if not i["muda"]]
    print(flush=True)
    for i in itens:
        marca = "** MUDA **" if i["muda"] else "** nao muda **"
        print(f"      «{i['rotulo'] or i['id'] or i['classe']}»  {i['caixa']:10}  "
              f"antes={i['estadoAntes']}  ->  {marca}", flush=True)
    print(flush=True)
    print(f"    ** e o resultado: ** {len(mudam)} ** MUDA(M) **  ·  "
          f"** {len(nao_mudam)} ** NAO muda(m) **", flush=True)
    if nao_mudam:
        print(flush=True)
        print(f"    ** E AQUI ESTA O «ACTIVO FALSO»: *os que NAO mudam de cara ***", flush=True)
        for i in nao_mudam:
            print(f"      «{i['rotulo'] or i['id'] or i['classe']}»  "
                  f"(*{i['classe']}*)", flush=True)
            print(f"         com false: {i['caraFalse']}", flush=True)
            print(f"         com true .: {i['caraTrue']}", flush=True)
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
print("    - ** so mede os que estao NA PAGINA: *os outros so existem apos um clique ***", flush=True)
print("    - e a troca de `aria-pressed` é feita na **memoria** — *e reposta logo a seguir", flush=True)
print("    - ** logo isto NAO mede o `app.js`: *mede o **CSS** ***", flush=True)
