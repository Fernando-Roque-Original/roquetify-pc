"""O `(12)` — «FUNDO PRETO COM O NOME PRETO». A varredura do PADRAO.

***As palavras dele:***
    "o fundo ta preto e o nome ta preto nao da pra ler"   (no cartao do "djonga")

***E o padrao ja tem nome, depois de tres vezes hoje:***
    ** quem tem fundo do TEMA tem de ter texto do TEMA **
    ** e quem tem cor FIXA tem de ter fundo FIXO **

***O `(13)` era exactamente isto - *`white` + `#282828` fixos com filhos a `var(--text)`.*
***Logo o `(12)` e provavelmente o MESMO, noutro sitio.***

***Esta sonda: ***
    1. percorre TODOS os elementos visiveis
    2. calcula o contraste do texto contra o fundo COMPOSTO
    3. ** e separa os que tem cor FIXA dos que seguem o tema **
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

# **A VARREDURA: todos os elementos com texto, e o contraste COMPOSTO.**
VARRER = """(function(){
  function lum(cor){
    var m = String(cor).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    var p = m[1].split(',').map(parseFloat);
    if (p.length > 3 && p[3] < 0.35) return null;   // **quase transparente: nao conta.**
    function c(v){ v = v/255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }
    return 0.2126*c(p[0]) + 0.7152*c(p[1]) + 0.0722*c(p[2]);
  }
  function razao(a, b){
    var x = lum(a), y = lum(b);
    if (x === null || y === null) return null;
    return Math.round(((Math.max(x,y)+0.05)/(Math.min(x,y)+0.05))*100)/100;
  }
  // **O FUNDO: sobe a arvore, e COMPOE os veus translucidos.**
  function fundoComposto(e){
    var camadas = [], n = e, sobe = 0;
    while (n && sobe < 14) {
      var cs = getComputedStyle(n);
      var c = cs.backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') {
        camadas.push({ cor: c, quem: (n.id || n.className || n.tagName).toString().slice(0, 24) });
        var m = c.match(/rgba?\\(([^)]+)\\)/);
        // **Se for OPACO, para aqui** - *e este e o fundo.*
        if (m && (m[1].split(',').length < 4 || parseFloat(m[1].split(',')[3]) > 0.95)) break;
      }
      n = n.parentElement; sobe++;
    }
    if (!camadas.length) return null;
    // **Compoe de baixo para cima.**
    var base = camadas[camadas.length - 1].cor.match(/rgba?\\(([^)]+)\\)/);
    var r = parseFloat(base[1].split(',')[0]), g = parseFloat(base[1].split(',')[1]), b = parseFloat(base[1].split(',')[2]);
    for (var i = camadas.length - 2; i >= 0; i--) {
      var m2 = camadas[i].cor.match(/rgba?\\(([^)]+)\\)/);
      var p2 = m2[1].split(',').map(parseFloat);
      var alfa = p2.length > 3 ? p2[3] : 1;
      r = p2[0]*alfa + r*(1-alfa); g = p2[1]*alfa + g*(1-alfa); b = p2[2]*alfa + b*(1-alfa);
    }
    return { rgb: 'rgb(' + Math.round(r) + ', ' + Math.round(g) + ', ' + Math.round(b) + ')',
             onde: camadas[0].quem };
  }
  var maus = [], vistos = 0;
  document.querySelectorAll('*').forEach(function(e){
    // **So elementos com texto PROPRIO** - *e visiveis.*
    var temTexto = false;
    for (var i = 0; i < e.childNodes.length; i++) {
      if (e.childNodes[i].nodeType === 3 && e.childNodes[i].textContent.trim()) { temTexto = true; break; }
    }
    if (!temTexto) return;
    var r = e.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return;
    var cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.opacity === '0') return;
    var f = fundoComposto(e);
    if (!f) return;
    var razao_ = razao(cs.color, f.rgb);
    if (razao_ === null) return;
    vistos++;
    if (razao_ < 4.5) {
      maus.push({
        quem: (e.id || e.className || e.tagName).toString().slice(0, 34),
        texto: (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 26),
        cor: cs.color, fundo: f.rgb, fundoDe: f.onde, razao: razao_,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
      });
    }
  });
  maus.sort(function(a,b){ return a.razao - b.razao; });
  return { tema: document.documentElement.getAttribute('data-theme'),
           medidos: vistos, piores: maus.slice(0, 12), total: maus.length };
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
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
    while time.time() - t0 < 40:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:100])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

TEMAS = ("hazy", "mint", "paper", "dark")
for tema in TEMAS:
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(7)
    print(f"\n{'=' * 100}\n  O TEMA ** {tema} ** — a varredura do padrao «fundo e nome iguais»\n{'=' * 100}", flush=True)
    try:
        o = ev(VARRER)
        if not isinstance(o, dict):
            o = json.loads(o)
        print(f"  elementos com texto medidos: ** {o['medidos']} **   abaixo de 4.5: ** {o['total']} **", flush=True)
        for m in o["piores"]:
            print(f"    {m['quem']:34} {m['cor']:20} sobre {m['fundo']:20} = ** {m['razao']} **", flush=True)
            print(f"      o texto: {m['texto']!r:30} o fundo vem de: {m['fundoDe']}", flush=True)
            print(f"      em {m['rect']}", flush=True)
    except Exception as e:
        print("  ** " + str(e)[:120], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - so meco elementos com texto PROPRIO (um no de texto directo)", flush=True)
print("    - e a composicao ignora `background-image`: um texto sobre gradiente fica fora", flush=True)
ws.close()
