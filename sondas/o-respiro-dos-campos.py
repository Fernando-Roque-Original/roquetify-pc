"""O `#227` — *«comendo os textos» e o RESPIRO, e nao a largura.*

=============================================================================
ONDE EU CHEGUEI
=============================================================================
***MEDIDO em 23/10/2026, com `sondas/os-campos-que-comem-texto.py`, em `21`
campos visiveis (3 telas + 3 dialogos):***

    ** 0 campos de TEXTO comem o seu conteudo **
       #search-input ............ 344x48   folga ** +145 **
       #library-filter .......... 874x42   folga ** +701 **
       #youtube-api-key ......... 495x46   folga ** +425 **
       #spotify-link ............ 495x46   folga ** +235 **
       #playlist-import-input ... 555x89   folga ** +237 **
       *e o `#pref-eq-ligado` — que e um `checkbox` de `20x20`, *e nao um campo de texto*

> ### ***"E o `#225`: *um `checkbox` e um `input[range]` **nao tem texto para comer** —
> ### *e o «`+1`» e o `on` do `value`.*"***

> ### ***"E o `#226`: *nenhum campo de texto come o seu conteudo — *e o maior tem
> ### **`701px`** de folga."***

=============================================================================
E O `#227`: *«comendo os textos» e o ESPACO, e nao a LARGURA*
=============================================================================
***E a **foto 12** dele mostra o que sobra: *o `Client ID público`, *o *Endereco de
retorno*, *e o aviso a negrito — *uns por cima dos outros.***

> ### ***"E o defeito nao e um campo cortado: *e o **texto de ajuda** a encostar no
> ### campo, *sem respiro."***

***Logo esta sonda mede o RESPIRO, e sao tres distancias:***
   1. ** o `<label>` de cima ate ao campo **   (*o `margin-bottom` do label + o `margin-top` do campo*)
   2. ** o campo ate ao texto a seguir **      (*a distancia real, no ecra*)
   3. ** e o `line-height` do texto de ajuda ** (*o que faz as linhas a colarem*)

> ### ***"E o criterio sai do **swiftify**: *o Material 3 Expressive usa `8px` como
> ### unidade base — *e o minimo entre um rotulo e o seu campo e **`4px`**."***
>
> ### ***"E **abaixo de `4px`** o olho le as duas coisas como **uma so**."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  O `#227` — O RESPIRO ENTRE O ROTULO, O CAMPO E O AVISO", flush=True)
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
    """**Devolve o valor, OU a excepcao POR PALAVRAS** - *nunca `None` sem dizer por que.*"""
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        d = ((e2.get("exception") or {}).get("description") or e2.get("text") or "?")
        return "** EXCECAO: " + str(d)[:120]
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR **  tipo=" + str((res.get("result") or {}).get("type"))
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ***O `#224` na base: *abrir o dialogo, *senao mede-se o vazio.***
ev("(function(){ var d = document.getElementById('source-dialog');"
   " if (d && !d.open) d.showModal(); return 'ok'; })()")
time.sleep(1.6)

# ===========================================================================
# A MEDIDA DO RESPIRO — *e ela olha para CADA campo com rotulo*
# ===========================================================================
RESPIRO = """
(function(){
  var campos = document.querySelectorAll('#source-dialog input:not([type=hidden]), '
    + '#source-dialog select, #source-dialog label');
  var out = [];
  Array.prototype.forEach.call(campos, function(e){
    var r = e.getBoundingClientRect();
    if (r.width < 20 || r.height < 8) return;
    var cs = getComputedStyle(e);
    /** ** 1. O respiro de CIMA: *o que esta antes dele. ** **/
    var antes = e.previousElementSibling;
    var ra = antes ? antes.getBoundingClientRect() : null;
    /** ** 2. E o respiro de BAIXO. ** **/
    var depois = e.nextElementSibling;
    var rd = depois ? depois.getBoundingClientRect() : null;
    out.push({
      id: e.id || (e.tagName.toLowerCase() + ' (sem id)'),
      tag: e.tagName.toLowerCase(),
      texto: (e.textContent || e.value || '').trim().slice(0, 26),
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      y: Math.round(r.y),
      /** ** O respiro medido NO ECRA, e nao no CSS. ** **/
      respiroCima: ra ? Math.round(r.y - ra.bottom) : null,
      respiroBaixo: rd ? Math.round(rd.y - r.bottom) : null,
      /** ** E o que o CSS diz, para comparar. ** **/
      marginTop: cs.marginTop,
      marginBottom: cs.marginBottom,
      gapDoPai: getComputedStyle(e.parentElement || e).rowGap
        || getComputedStyle(e.parentElement || e).gap || null,
      linha: cs.lineHeight
    });
  });
  return JSON.stringify({ quantos: out.length, itens: out });
})()
"""

print(f"\n  === o respiro dos campos das PREFERENCIAS ===", flush=True)
r = ev(RESPIRO)
if r and r.startswith("{"):
    d = json.loads(r)
    print(f"    ** {d['quantos']} elemento(s) **", flush=True)
    apertados = [i for i in d["itens"]
                 if (i["respiroCima"] is not None and i["respiroCima"] < 4)
                 or (i["respiroBaixo"] is not None and i["respiroBaixo"] < 2)]
    for i in d["itens"]:
        m = ""
        if i["respiroCima"] is not None and i["respiroCima"] < 4:
            m = "  <<< ** APERTADO EM CIMA **"
        elif i["respiroBaixo"] is not None and i["respiroBaixo"] < 2:
            m = "  <<< ** APERTADO EM BAIXO **"
        print(f"    {i['tag']:8} #{str(i['id'])[:24]:24} y={i['y']:5} {i['caixa']:10}"
              f"  cima={str(i['respiroCima']):>5}  baixo={str(i['respiroBaixo']):>5}{m}",
              flush=True)
        if m:
            print(f"        «{i['texto']}»   (gap do pai: {i['gapDoPai']})", flush=True)
    print(flush=True)
    print(f"    ** {len(apertados)} elemento(s) com respiro abaixo do minimo **", flush=True)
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
print("    - o `getBoundingClientRect` mede a CAIXA, e nao o texto dentro dela", flush=True)
print("    - ** um `y` igual pode ser correto: *dois elementos lado a lado ***", flush=True)
print("    - e o criterio dos `4px` vem do Material 3, e nao de uma medida do app", flush=True)
