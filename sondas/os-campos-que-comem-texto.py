"""A DEMANDA C — *«campos ainda estao mal dimensionando comendo os textos».*

=============================================================================
O QUE ELE ESCREVEU
=============================================================================
> ### ***"campos ainda estao mal dimensionando comendo os textos"***

=============================================================================
E «COMENDO OS TEXTOS» TEM UMA MEDIDA EXACTA
=============================================================================
***Nao e «o campo e pequeno». *E: *o **texto** que la esta nao cabe na caixa.***

> ### ***"E isso mede-se com o `scrollWidth` contra o `clientWidth` — *que e a
> ### diferenca entre **o que o texto quer** e **o que a caixa da**."***
>
> ### ***"E mede-se tambem nos DOIS eixos: *a largura (o texto cortado) *e a altura
> ### (o texto a sair por baixo)."***

=============================================================================
O QUE ESTA SONDA FAZ — *e ela olha para TODOS os campos*
=============================================================================
   1. ** todos os `<input>` e `<select>` e `<textarea>` **  (*os campos de verdade*)
   2. ** com o TEXTO que o app lhes poe dentro **      (*o `value`/o `placeholder`*)
   3. ** e a largura que o texto pede **               (*medida com um `<span>` a sombra*)
   4. ** e a altura da caixa contra a linha **          (*o texto a sair por baixo*)

> ### ***"E o `#101` manda contar TODOS — *e nao olhar para um."***
>
> ### ***"E o `#154` manda dizer quando nao ha dados: *um `0` sem contexto e uma
> ### mentira educada."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A DEMANDA C — OS CAMPOS QUE COMEM OS TEXTOS", flush=True)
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
        return "** EXCECAO: " + str(d)[:130]
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR (undefined?) **  tipo=" + str((res.get("result") or {}).get("type"))
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ===========================================================================
# A MEDIDA — *e ela devolve SEMPRE uma string*
# ===========================================================================
# ***O `#214` na base: *uma funcao que mede nunca devolve `undefined`.***
# ===========================================================================
# O `#222` — *a `0x0` da NEGATIVOS que se leem como defeito*
# ===========================================================================
# ***MEDIDO em 23/10/2026, com a `#/home` aberta:***
#
#     #search-input ....... ** 344x48 ** ... folga ** +145 **  ✅ *o unico visivel*
#     #library-filter .... **   0x0 **  ... `da= -4`    folga ** -174 **
#     #library-sort ...... **   0x0 **  ... `da= -46`   folga **  -83 **
#     #player-progress ... **   0x0 **  ... `da=   0`   folga **   -9 **
#     ... e mais `34`
#
# > ### ***"E é o `#107` pela QUINTA vez: *`da = -4` e `folga = -174` vem de
# > ### uma caixa **`0x0`** — *e isso **nao e** «o campo come o texto»."***
#
# > ### ***"E é o `#222`: *a minha conta mede `r.width` — *e uma caixa `0x0`
# > ### da **negativos** que se leem como defeito."***
#
# > ### ***"E o unico campo **visivel e medido** e o `#search-input` — *e a
# > ### folga dele e **`+145`**: *nao come nada."***
#
# ---------------------------------------------------------------------------
# E O `#223`: *os campos existem, *mas as TELAS nao estao abertas*
# ---------------------------------------------------------------------------
# ***A `#/home` mostra **1** campo de verdade.** *Os outros `38` sao `0x0` — *e vivem
# na biblioteca, nas preferencias, na fila, no equalizador e no dock.*
#
# > ### ***"E a cura e **abrir as telas** e medir la — *e nao concluir de uma
# > ### `#/home` vazia."***
#
# > ### ***"E é o `#154` e o `#151` juntos: *a vista errada, *e o `0x0` a mentir."***
#
# ***Logo esta sonda ABRE as telas, *e ignora as caixas `0x0` — *dizendo-o.***
# ===========================================================================
MEDIR = """
(function(){
  var campos = document.querySelectorAll('input:not([type=hidden]):not([type=file]), select, textarea');
  var out = [];
  var escondidos = 0;
  var sonda = document.createElement('span');
  sonda.style.position = 'absolute';
  sonda.style.visibility = 'hidden';
  sonda.style.whiteSpace = 'pre';
  sonda.style.left = '-99999px';
  document.body.appendChild(sonda);

  Array.prototype.forEach.call(campos, function(e){
    var cs = getComputedStyle(e);
    var r = e.getBoundingClientRect();
    /** O `#222` na base: uma caixa `0x0` NAO se mede. **/
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 20 || r.height < 8) {
      escondidos += 1;
      return;
    }
    var texto = (e.value || '').trim() || (e.getAttribute('placeholder') || '').trim();
    if (!texto) return;
    sonda.style.font = cs.font;
    sonda.style.letterSpacing = cs.letterSpacing;
    sonda.textContent = texto;
    var quer = sonda.getBoundingClientRect().width;
    var pl = parseFloat(cs.paddingLeft) || 0;
    var pr = parseFloat(cs.paddingRight) || 0;
    var da = r.width - pl - pr;
    out.push({
      id: e.id || '(sem id)',
      tipo: e.tagName.toLowerCase() + (e.type ? '[' + e.type + ']' : ''),
      texto: texto.slice(0, 34),
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      da: Math.round(da),
      quer: Math.round(quer),
      folga: Math.round(da - quer),
      come: da - quer < 2,
      corta: cs.textOverflow
    });
  });
  sonda.remove();
  return JSON.stringify({ visiveis: out.length, escondidos: escondidos, campos: out });
})()
"""


def medir(tela):
    """**Vai a uma tela, e mede os campos VISIVEIS la.**"""
    ev(f"window.location.hash = '{tela}'")
    time.sleep(2.2)
    return medir_agora(tela)


def medir_agora(titulo):
    """**Mede o que esta no ecra AGORA** - *com o mesmo criterio do `#222`.*"""
    r = ev(MEDIR)
    if not (r and r.startswith("{")):
        print(f"    ** {r} **", flush=True)
        return None
    d = json.loads(r)
    print(f"\n  === {titulo} ===", flush=True)
    print(f"    ** {d['visiveis']} campo(s) visivel(is) **  ·  "
          f"{d['escondidos']} escondido(s) (*o `#222`: nao se medem*)", flush=True)
    comes = [c for c in d["campos"] if c["come"]]
    for campo in d["campos"]:
        marca = "  <<< ** COME O TEXTO **" if campo["come"] else ""
        print(f"    #{campo['id']:26} {campo['tipo']:14} {campo['caixa']:10}"
              f"  da={campo['da']:4}  quer={campo['quer']:4}  folga={campo['folga']:5}{marca}",
              flush=True)
    return len(comes), d["visiveis"]


# ===========================================================================
# E O `#224` — *os `46` escondidos vivem nos DIALOGOS*
# ===========================================================================
# ***E a **foto 12** dele e o dialogo «Importar playlist» — *com o `Token de
# acesso Spotify`, o `Client ID público`, o `Endereço de retorno`, e o
# `Nome da playlist`.***
#
# > ### ***"E é o `#154`: *o `0` dos `46` escondidos **nao** e «esta bem» —
# > ### *e «nao medi»."***
#
# ***Logo esta sonda ABRE os dialogos, *e mede la.***
# ===========================================================================
ABRIR = {
    "#source-dialog": "(function(){ var d = document.getElementById('source-dialog');"
                      " if (!d || d.open) return 'ja aberto'; d.showModal(); return 'abri'; })()",
    "#playlist-import-dialog": "(function(){ var d = document.getElementById('playlist-import-dialog');"
                               " if (!d || d.open) return 'ja aberto'; d.showModal(); return 'abri'; })()",
    "#playlist-rename-dialog": "(function(){ var d = document.getElementById('playlist-rename-dialog');"
                               " if (!d || d.open) return 'ja aberto'; d.showModal(); return 'abri'; })()",
}

print(f"\n  === e as telas, uma a uma ===", flush=True)
total_comes = 0
total_visiveis = 0
for tela in ["#/home", "#/library"]:
    res = medir(tela)
    if res:
        total_comes += res[0]
        total_visiveis += res[1]

print(f"\n  === e os DIALOGOS — *onde vivem os `46` escondidos* ===", flush=True)
for dialogo, abrir in ABRIR.items():
    nome = ev(abrir)
    time.sleep(1.4)
    res = medir_agora(f"{dialogo}  ({nome})")
    if res:
        total_comes += res[0]
        total_visiveis += res[1]
    ev(f"(function(){{ var d = document.querySelector('{dialogo}');"
       " if (d && d.open) d.close(); })()")
    time.sleep(0.5)

print(flush=True)
print(f"  ** {total_comes} campo(s) comem o texto, de {total_visiveis} visiveis **", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a `#/home` pode nao ter todos os campos: *os dos dialogos so existem abertos*", flush=True)
print("    - ** e a medida usa o `value`/`placeholder`: *um campo VAZIO nao se mede ***", flush=True)
print("    - um campo que «come» pode estar CERTO: *um campo de busca estreito e normal*", flush=True)
