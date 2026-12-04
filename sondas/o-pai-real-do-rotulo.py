"""O `#302` — *perguntar ao BROWSER qual e o pai REAL, e que regra ganha.*

=============================================================================
O QUE FICOU POR EXPLICAR
=============================================================================
***MEDIDO em 23/10/2026, com `sondas/onde-esta-o-rotulo.py`:***

    #spotify-client-id ... label ** `inline` ** 136x22   <<< ** continua `inline` **

***E o que eu ja sabia:***

    L2622  `.tutorial-corpo > label { display: block }`   <<< ** a regra esta escrita **
    e o meu contador de tags diz que o pai e o `.tutorial-corpo`

> ### ***"E logo a regra **devia** ganhar — *e nao ganha."***

=============================================================================
E O `#303`: *contar tags com uma regex NAO e perguntar ao browser*
=============================================================================
***Eu contei `<div class=…>` e `</div>` com uma expressao regular. *O browser
constroi uma **arvore** — *e as duas **nao concordam sempre**.***

> ### ***"E é o `#192` outra vez: *ler a logica nao e correr a logica — *e
> ### **contar tags nao e perguntar ao browser**."***

=============================================================================
O QUE ESTA SONDA FAZ, e sao QUATRO perguntas ao browser
=============================================================================
   1. ** qual e o `parentElement` REAL do `<label>`? **   (*e o `tagName` dele*)
   2. ** o `<label>` casa com o selector `.tutorial-corpo > label`? **  (*`matches`*)
   3. ** que regras o browser ve para este `<label>`? **  (*`getMatchedCSSRules` nao existe;
      mas o `display` computado diz o resultado*)
   4. ** e o `display` computado, *que e a RESPOSTA final. ** *

> ### ***"E a pergunta 2 e a decisiva: *se o `matches` for `false`, *entao o pai
> ### real **nao** e o `.tutorial-corpo` — *e o meu contador mentiu."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  O `#302` — O PAI REAL, PERGUNTADO AO BROWSER", flush=True)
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

ev("(function(){ var d = document.getElementById('playlist-import-dialog');"
   " if (d && !d.open) d.showModal(); return 'ok'; })()")
time.sleep(1.6)

# ===========================================================================
# AS QUATRO PERGUNTAS — *e a segunda e a decisiva*
# ===========================================================================
PAI = """
(function(){
  var ids = ['spotify-client-id', 'playlist-import-token', 'playlist-import-name',
             'playlist-import-input'];
  var out = [];
  ids.forEach(function(id){
    var e = document.getElementById(id);
    if (!e) { out.push({ id: id, erro: 'nao existe' }); return; }
    var l = document.querySelector('label[for="' + id + '"]');
    if (!l) { out.push({ id: id, erro: 'sem label[for]' }); return; }
    var p = l.parentElement;
    /** ** A CORRENTE de pais, ate 5 niveis — *para ver onde ela difere. ** **/
    var corrente = [];
    var n = l;
    for (var k = 0; k < 5 && n; k++) {
      corrente.push(n.tagName.toLowerCase()
        + (n.id ? '#' + n.id : '')
        + (n.className && typeof n.className === 'string'
            ? '.' + n.className.trim().split(/\\s+/).join('.') : ''));
      n = n.parentElement;
    }
    out.push({
      id: id,
      paiReal: p ? p.tagName.toLowerCase() + (p.id ? '#' + p.id : '')
        + (p.className && typeof p.className === 'string'
            ? '.' + p.className.trim().split(/\\s+/).join('.') : '') : '(sem pai)',
      corrente: corrente,
      /** ** A PERGUNTA DECISIVA: *o selector casa? ** **/
      casa: l.matches('.tutorial-corpo > label'),
      casaFrouxo: l.matches('.tutorial-corpo label'),
      /** ** E que regras o browser tem para ele. ** **/
      display: getComputedStyle(l).display,
      /** ** O pai e grelha? ** **/
      paiDisplay: p ? getComputedStyle(p).display : '?',
      paiGap: p ? getComputedStyle(p).gap : '?'
    });
  });
  return JSON.stringify(out);
})()
"""

print(f"\n  === o pai REAL, e se o selector casa ===", flush=True)
r = ev(PAI)
if r and r.startswith("["):
    for i in json.loads(r):
        if i.get("erro"):
            print(f"    #{i['id']}: {i['erro']}", flush=True)
            continue
        print(f"\n    ** #{i['id']} **", flush=True)
        print(f"      pai REAL ......... ** {i['paiReal']} **", flush=True)
        print(f"      casa `.tutorial-corpo > label` ..... ** {i['casa']} **", flush=True)
        print(f"      casa `.tutorial-corpo label` ....... ** {i['casaFrouxo']} **", flush=True)
        print(f"      `display` do label ................ ** {i['display']} **", flush=True)
        print(f"      pai: `{i['paiDisplay']}`  gap=`{i['paiGap']}`", flush=True)
        print(f"      a corrente ....... {' < '.join(i['corrente'])}", flush=True)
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
print("    - o `matches` diz se o SELECTOR casa, e nao se a REGRA ganha", flush=True)
print("    - ** e o `display` computado e o resultado final: *se ele diz `inline`,", flush=True)
print("      nenhuma regra de `display: block` ganhou — *seja por que razao for ***", flush=True)
