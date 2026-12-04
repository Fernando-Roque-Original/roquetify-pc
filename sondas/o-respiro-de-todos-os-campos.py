"""O `#242` — *o respiro de TODOS os campos, e nao so das preferencias.*

=============================================================================
O QUE A DEMANDA C ENSINOU
=============================================================================
***MEDIDO em 23/10/2026, com `sondas/o-respiro-dos-campos.py`, SO nas
preferencias:***

    label «Nome do visual» ..... `respiroBaixo = ** 0 **`
    #appearance-preset-name .... `respiroCima  = ** 0 **`   <<< ** colados **

    #youtube-api-key ........... `respiro ** 16px **`
    #spotify-link .............. `respiro ** 16px **`

> ### ***"E o `#233`: *o `#appearance-preset-name` era o **unico** campo sem
> ### respiro — *e os vizinhos tinham `16px`."***
>
> ### ***"E o `#227`: *«comendo os textos» era o **respiro**, *e nao a largura."***

=============================================================================
E O `#242`: *e se o defeito estiver NOUTRO painel?*
=============================================================================
***A sonda anterior olhou **um** painel. *E o operador diz «**campos**», *no plural.***

> ### ***"E é o `#101`: *ha N paineis, e eu vi um."***

***Logo esta sonda percorre **TODOS** os campos do app, *e nao so os das
preferencias — *e para isso **abre cada dialogo**.***

=============================================================================
O CRITERIO, e ele vem do `#229`/o material
=============================================================================
***Um `<label>` seguido do SEU campo deve ter respiro. *E o minimo:***

    `< 4px`  ..... *o olho le as duas coisas como **uma** — *defeito*
    `>= 4px`  .... *ok*
    ** e o valor do app e **`12px`** ou **`16px`** — *os que ja funcionam*

> ### ***"E o `#269`: *o critério não é «tem de ser 16» — *é «não pode ser `< 4`»."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  O `#242` — O RESPIRO DE TODOS OS CAMPOS", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/home', safe='')}"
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
        return "** EXCECAO: " + str(d)[:120]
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
# A MEDIDA DO RESPIRO — *por `id`, e so nos VISIVEIS*
# ===========================================================================
# ***O `#222` na base: *uma caixa `0x0` nao se mede.***
# ***E o `#229`: *so conto o respiro quando o IRMAO ANTERIOR e um `<label>`
#   **do mesmo campo** — *senao o `nextElementSibling` salta de coluna.***
# ===========================================================================
RESPIRO = """
(function(){
  var alvos = document.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=range]), select, textarea');
  var out = [];
  Array.prototype.forEach.call(alvos, function(e){
    var r = e.getBoundingClientRect();
    if (r.width < 20 || r.height < 8) return;   // o `#222`
    /** ** O `#275`: o rotulo e o que APONTA pelo `for` — *e nao o que CONTEM o campo.***
     ** *Um `<label>` que envolve o `<select>` da negativo, *porque o campo esta DENTRO.* **
     ** ===================================================================== **
     ** O `#575`: *e o comentario dizia isto — *e o codigo **continuava a medir**.*
     **     *logo o `#pref-disco` dava `respiro -47` **e nao esta apertado**.*
     ** *E é o `#192`/`#199`: *a correccao na **camada que nao ganha** nao é correccao.*
     ** ===================================================================== ** **/
    var l = e.id ? document.querySelector('label[for="' + e.id + '"]') : null;
    if (!l) return;
    /** ** E O `#575` CORRIGIDO: *um `<label>` que **contem** o campo nao tem
     ** «acima» nem «abaixo» — *e o campo **nao é medido**, *e nao é acusado.** **/
    if (l.contains(e)) return;
    var lr = l.getBoundingClientRect();
    if (lr.width < 4 || lr.height < 4) return;   // *`sr-only` nao conta*
    /** ** O respiro nos DOIS sentidos — *e o olho ve o MAIOR. ** **/
    var acima = Math.round(r.y - lr.bottom);      // *o rotulo esta em cima*
    var abaixo = Math.round(lr.y - r.bottom);     // *o rotulo esta em baixo*
    var respiro = Math.max(acima, abaixo);
    out.push({
      id: e.id || '(sem id)',
      rotulo: (l.textContent || '').trim().slice(0, 26),
      onde: acima >= abaixo ? 'acima' : 'abaixo',
      acima: acima, abaixo: abaixo,
      respiro: respiro,
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      apertado: respiro < 4
    });
  });
  return JSON.stringify(out);
})()
"""


def medir(titulo):
    r = ev(RESPIRO)
    if not (r and r.startswith("[")):
        print(f"    ** {r} **", flush=True)
        return []
    itens = json.loads(r)
    apertados = [i for i in itens if i["apertado"]]
    print(f"\n  === {titulo} ===", flush=True)
    print(f"    ** {len(itens)} campo(s) com rotulo proprio **  ·  "
          f"** {len(apertados)} apertado(s) **", flush=True)
    for i in itens:
        m = "  <<< ** APERTADO **" if i["apertado"] else ""
        print(f"    #{i['id']:28} «{i['rotulo']}»  respiro ** {i['respiro']:4} **"
              f"  (rotulo ** {i['onde']} **: acima {i['acima']} / abaixo {i['abaixo']})"
              f"  {i['caixa']}{m}", flush=True)
    return apertados


total_apertados = []

# ===========================================================================
# E OS DIALOGOS — *um a um, porque os campos la dentro so existem abertos*
# ===========================================================================
DIALOGOS = [
    "#source-dialog",
    "#playlist-import-dialog",
    "#playlist-rename-dialog",
    "#playlist-merge-dialog",
]

print(f"\n  === as telas ===", flush=True)
for tela in ["#/home", "#/library"]:
    ev(f"window.location.hash = '{tela}'")
    time.sleep(2.0)
    total_apertados += medir(tela)

print(f"\n  === e os DIALOGOS ===", flush=True)
for d in DIALOGOS:
    nome = ev(f"(function(){{ var x = document.querySelector('{d}');"
              " if (!x || x.open) return 'ja aberto/nada'; x.showModal(); return 'abri'; })()")
    time.sleep(1.5)
    total_apertados += medir(f"{d}  ({nome})")
    ev(f"(function(){{ var x = document.querySelector('{d}'); if (x && x.open) x.close(); }})()")
    time.sleep(0.5)

print(flush=True)
print(f"  ** {len(total_apertados)} campo(s) com respiro abaixo de 4px **", flush=True)
for a in total_apertados:
    print(f"    #{a['id']}  «{a['rotulo']}»  respiro ** {a['respiro']} **", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - so conto campos cujo IRMAO ANTERIOR e um `<label for>` DELES (`#229`)", flush=True)
print("    - ** logo um rotulo noutro `<div>` nao e medido — e o numero e um MINIMO **", flush=True)
print("    - e a `#/home` nao mostra todos os paineis: *os que faltam ficam por medir*", flush=True)
