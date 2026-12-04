"""OS DOZE TEMAS, COM RECARGA CADA UM — e a cor RESOLVIDA, nao a variavel.

***Os erros `#27` e `#28`, e sao os piores de todos:***

    a primeira versao desta sonda leu as variaveis CSS e procurou `rgba?(...)`
    -> as variaveis sao ** HEX ** (`"#10221e"`)
    -> a `lum()` devolveu `None` nos DOZE temas
    -> e o veredito escreveu ** «nenhum tema falhou» **

> ***"A sonda nao mediu NADA e o resultado disse que estava tudo bem. *Se eu
> tivesse fechado ali, teria escrito «os doze passam» pela SEGUNDA vez."***

***E a licao `#7` continua valida:*** *nao se trocam 12 temas sem recarregar.*

***A CORRECCAO: medir a cor RESOLVIDA de elementos reais.***
    `getComputedStyle(el).color` devolve **sempre** `rgb(...)`,
    seja qual for a forma de origem - *e um elemento que nao existe
    faz a sonda FALHAR em vez de escrever `OK`.*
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

TEMAS = ["dark", "black", "midnight", "soft", "fluent", "galaxy",
         "hazy", "retroblur", "ocean", "wine", "paper", "mint"]

# **A cor RESOLVIDA de elementos reais** - *e nao a variavel crua.*
MEDIR = """(function(){
  function lum(cor){
    var m = String(cor).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    var p = m[1].split(',').map(parseFloat);
    if (p.length > 3 && p[3] === 0) return null;
    function c(v){ v = v/255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }
    return 0.2126*c(p[0]) + 0.7152*c(p[1]) + 0.0722*c(p[2]);
  }
  function raz(a, b){
    var x = lum(a), y = lum(b);
    if (x === null || y === null) return null;
    return Math.round(((Math.max(x,y)+0.05)/(Math.min(x,y)+0.05))*100)/100;
  }
  function fundoDe(e){
    var n = e;
    while (n) {
      var c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
      n = n.parentElement;
    }
    return null;
  }
  // **ELEMENTOS REAIS** - *se algum nao existir, isto LANCA, e a sonda falha.*
  var h1 = document.querySelector('h1') || document.querySelector('.topbar h2');
  if (!h1) throw new Error('sem h1: nao posso medir o texto principal');
  var corpo = document.body;
  var cartao = document.querySelector('.album-card, .track-row, .card, .workspace > *');
  var secundario = document.querySelector('.welcome-state, .source-status, small, .muted') || h1;
  var marca = document.querySelector('.spotify-button, .play-button, [class*=brand]');

  var fCorpo = fundoDe(corpo);
  var fCartao = cartao ? fundoDe(cartao) : fCorpo;
  var fMarca = marca ? fundoDe(marca) : fCorpo;

  return JSON.stringify({
    temaNoHtml: document.documentElement.getAttribute('data-theme'),
    contraste: {
      // **1. O texto principal sobre o fundo.**
      h1_sobre_corpo: raz(getComputedStyle(h1).color, fCorpo),
      // **2. O texto de um CARTAO sobre o fundo DELE.** *E o par que falha mais.*
      cartao_texto: cartao ? raz(getComputedStyle(cartao).color, fCartao) : null,
      // **3. O texto secundario.**
      secundario: raz(getComputedStyle(secundario).color, fundoDe(secundario)),
      // **4. O rotulo da marca sobre o botao.**
      marca: marca ? raz(getComputedStyle(marca).color, fMarca) : null
    },
    // **E as cores, para eu poder conferir a mao se um numero sair estranho.**
    cores: {
      h1: getComputedStyle(h1).color,
      corpo: fCorpo,
      cartao_texto: cartao ? getComputedStyle(cartao).color : null,
      cartao_fundo: fCartao
    }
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
    while time.time() - t0 < 90:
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


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

print("=" * 108)
print("  OS DOZE TEMAS — com RECARGA cada um, e a cor RESOLVIDA")
print("=" * 108)
print(f"\n  {'tema':10} {'noHtml':10} {'h1/corpo':10} {'cartao':8} {'secundario':11} {'marca':7}  veredito")
print("  " + "-" * 104)

falhas = []
semNumero = []
for tema in TEMAS:
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(6.0)
    d = ev(MEDIR)
    if str(d).startswith("** ") or str(d).startswith("null"):
        print(f"  {tema:10} ** A SONDA FALHOU: {str(d)[:60]}")
        semNumero.append(tema)
        continue
    try:
        o = json.loads(d)
        c = o["contraste"]
        # **UM NUMERO NULO E UMA SONDA QUE FALHOU** - *e nao um tema que passou.*
        nulos = [k for k, v in c.items() if v is None]
        if nulos:
            print(f"  {tema:10} {o['temaNoHtml']:10} ** SEM NUMERO em: {', '.join(nulos)}")
            semNumero.append(tema)
            continue
        piores = []
        if c["h1_sobre_corpo"] < 4.5: piores.append("h1/corpo=" + str(c["h1_sobre_corpo"]))
        if c["cartao_texto"] < 4.5: piores.append("cartao=" + str(c["cartao_texto"]))
        if c["secundario"] < 4.5: piores.append("secundario=" + str(c["secundario"]))
        if c["marca"] < 3: piores.append("marca=" + str(c["marca"]))
        veredito = "OK" if not piores else ("** FALHA: " + ", ".join(piores))
        if piores:
            falhas.append((tema, piores, o["cores"]))
        igual = "=" if o["temaNoHtml"] == tema else ("** " + str(o["temaNoHtml"]))
        print(f"  {tema:10} {igual:10} {c['h1_sobre_corpo']:10} {c['cartao_texto']:8} "
              f"{c['secundario']:11} {c['marca']:7}  {veredito}")
    except Exception as e:
        print(f"  {tema:10} ** {str(e)[:70]}")
        semNumero.append(tema)

print()
print(f"  ** temas COM FALHA: {len(falhas)} **")
for t, p, cores in falhas:
    print(f"     {t}: {', '.join(p)}")
    print(f"        {json.dumps(cores)}")
print(f"  ** temas SEM NUMERO (a sonda nao mediu): {len(semNumero)} **")
if semNumero:
    print("     " + ", ".join(semNumero))

print()
print("  --- PROVA NEGATIVA ---")
print("    - meco QUATRO pares: nao varri todos os filhos da pagina")
print("    - e o `4.5` e o minimo da WCAG para texto normal: um texto grande passa com 3")
ws.close()

