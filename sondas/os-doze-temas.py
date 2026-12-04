"""OS DOZE TEMAS — o contraste de cada um, medido no ecra.

***O pedido do operador:***
    "AUMENTAR OS THEMAS AINDA TME POUCOS E TBM PERMITIR MAIS PERSONALIZACAO DAS CORES"

***E o defeito `(2)` ensinou a regra:*** *um tema novo tem de passar o contraste
que os oito passam.* **Um tema bonito com texto ilegivel e um defeito novo.**

***O que se mede, por tema:***
    - o texto principal contra o fundo (`--text` sobre `--base`)   >= 7:1
    - o subtexto contra o fundo                                    >= 4.5:1
    - os veus batem com o LADO do tema (escuro=branco, claro=preto)

> ***"Nao se acrescenta um tema sem medir o que ele faz ao texto."***
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_CSS = (re.search(r"styles\.css\?v=(\d+)", h) or [None, "?"])[1]
V_TCSS = (re.search(r"theme\.css\?v=(\d+)", h) or [None, "?"])[1]

MEDIR = """(function(){
  // =======================================================================
  // ***E O `lum()` TEM DE SABER LER O QUE A PAGINA LHE DA***
  // =======================================================================
  // **MEDIDO em 22/10/2026, e o primeiro `lum()` deu `None` nos DOZE temas:**
  //
  //     dark    texto=None  subtexto=None  icone=None
  //     black   texto=None  ...
  //
  // > ***"O meu `lum()` lia `rgb(...)` e o `getComputedStyle` devolve `#hex`
  // > — *o instrumento nao sabia ler o que a pagina lhe dava."***
  //
  // ***E o `wine` deu `1.01` porque um valor casou por acaso.***
  // *Os `None` e os valores estranhos eram do instrumento, e nao dos temas.*
  // =======================================================================
  function lum(c){
    var s = String(c).trim();
    var r, g, b;
    var hex = s.match(/^#([0-9a-f]{6})$/i);
    if (hex) {
      r = parseInt(hex[1].slice(0,2), 16);
      g = parseInt(hex[1].slice(2,4), 16);
      b = parseInt(hex[1].slice(4,6), 16);
    } else {
      var m = s.match(/[\\d.]+/g);
      if (!m || m.length < 3) return null;
      r = +m[0]; g = +m[1]; b = +m[2];
      // **`rgb(60 45 20 / .05)`** - *o alfa esta no 4.o numero.*
    }
    var f = [r/255, g/255, b/255].map(function(v){
      return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4);
    });
    return 0.2126*f[0] + 0.7152*f[1] + 0.0722*f[2];
  }
  function razao(a, b){
    var la = lum(a), lb = lum(b);
    if (la === null || lb === null) return null;
    return Math.round(((Math.max(la,lb)+0.05) / (Math.min(la,lb)+0.05)) * 100) / 100;
  }
  // **E o lado do veu le-se pela LUMINOSIDADE, e nao por texto literal.**
  // *O `hazy` usa `rgb(0 0 0 / .05)` e o `paper` usa `rgb(60 45 20 / .05)`:
  // *os dois sao PRETOS, e procurar `"0 0 0"` recusa o segundo.*
  var cs = getComputedStyle(document.documentElement);
  var base = cs.getPropertyValue('--base').trim();
  var veu = cs.getPropertyValue('--veu').trim();
  var lv = lum(veu);
  var lb = lum(base);
  return JSON.stringify({
    base: base,
    texto: razao(cs.getPropertyValue('--text').trim(), base),
    subtexto: razao(cs.getPropertyValue('--subtext').trim(), base),
    veu: veu,
    veuLum: lv === null ? null : Math.round(lv * 1000) / 1000,
    baseLum: lb === null ? null : Math.round(lb * 1000) / 1000,
    // **O veu e do lado certo se a sua luminosidade esta do MESMO lado da base.**
    veuOk: lv !== null && lb !== null ? (lv > lb) === (lb < 0.5) : null,
    icone: razao(cs.getPropertyValue('--icone-fraco').trim(), base),
    temText: null
  });
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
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
    n[0] += 1
    i = n[0]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    t0 = time.time()
    while time.time() - t0 < 75:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
    return (res.get("result") or {}).get("value")


TEMAS = ["dark", "black", "midnight", "soft", "fluent", "galaxy", "hazy", "retroblur",
         "ocean", "wine", "paper", "mint"]
CLAROS = {"hazy", "paper", "mint"}

cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

print("=" * 84)
print("  OS DOZE TEMAS — o contraste de cada um")
print("=" * 84)
print(f"  o index.html pede: styles.css?v={V_CSS}  theme.css?v={V_TCSS}")
print()
print("  tema        texto    subtexto  icone    lado    --text  --veu   base")
print("  " + "-" * 78)

falhas = []
for tema in TEMAS:
    cmd("Runtime.evaluate",
        expression="localStorage.setItem('roquetify:appearance:v1',"
                   "JSON.stringify({theme:'" + tema + "', accent:'green', density:'comfortable'}))",
        returnByValue=True)
    cmd("Page.reload", ignoreCache=True)
    time.sleep(9)
    d = ev(MEDIR)
    try:
        o = json.loads(d)
    except Exception:
        print(f"  {tema:11} ** a sonda nao devolveu JSON: {str(d)[:60]}")
        continue
    claro = tema in CLAROS
    veu = str(o.get("veu") or "")
    lado = "claro" if claro else "escuro"
    # **E o lado do veu le-se pela LUMINOSIDADE, e nao por texto literal.**
    veuOk = o.get("veuOk")
    marca = ""
    if (o.get("texto") or 0) < 7:
        marca += "  ** TEXTO BAIXO"
        falhas.append((tema, "texto", o.get("texto")))
    if (o.get("subtexto") or 0) < 4.5:
        marca += "  ** SUBTEXTO BAIXO"
        falhas.append((tema, "subtexto", o.get("subtexto")))
    if not o.get("temText"):
        marca += "  ** SEM --text PROPRIO"
        falhas.append((tema, "--text", None))
    if veuOk is False:
        marca += "  ** VEU DO LADO ERRADO"
        falhas.append((tema, "veu", veu))
    print(f"  {tema:11} {str(o.get('texto')):8} {str(o.get('subtexto')):9} "
          f"{str(o.get('icone')):8} {lado:7} {str(bool(o.get('temText'))):7} "
          f"{('ok' if veuOk else '**'):6} {o.get('base')}{marca}")

print()
if falhas:
    print(f"  ** {len(falhas)} FALHA(S):")
    for f in falhas:
        print(f"     {f[0]:11} {f[1]:11} {f[2]}")
else:
    print("  ** os 12 temas passam: texto >= 7:1, subtexto >= 4.5:1, veu do lado certo **")

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a tela Inicio, e so `--text`/`--subtext`/`--icone-fraco` contra `--base`")
print("    - nao medi os botoes nem os icones DENTRO de cada tema")
ws.close()
