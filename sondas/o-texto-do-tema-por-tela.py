"""O `(12)` — O TEXTO DO TEMA, por TELA, e so onde NAO ha fundo proprio.

***Os erros `#30`, `#31` e `#32`, todos da mesma sonda:***

    #30  escolhi o `h1` do `.home-hero` e comparei-o com o fundo do CORPO
    #31  a minha `fundoDe()` so aceita `backgroundColor` - e o hero tem um
         ** `linear-gradient` ** - logo ela subiu a arvore e parou no `.desktop-shell`
    #32  (a evitar agora) escolher outra vez um elemento com fundo proprio

> ***"Os tres sao o mesmo: *medi o texto contra um fundo que NAO e o dele."***

***E o `L784` mostra que o hero esta CERTO:***

    .home-hero { color: white; background: linear-gradient(135deg, #414141, #1a1a1a 66%); }

***branco sobre `#1a1a1a` = `17:1`. *Nao ha defeito no hero.***

***Esta sonda mede SO os elementos cujo FUNDO EFETIVO e o do TEMA*** -
*e diz, para cada um, em que bloco vive.*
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
  // **O FUNDO EFETIVO - e agora aceita gradiente, dizendo que e imagem.**
  function fundoDe(e){
    var n = e, sobe = 0;
    while (n && sobe < 12) {
      var cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') {
        // **Um gradiente NAO e uma cor: nao posso medir contraste contra ele.**
        return { tipo: 'imagem', valor: cs.backgroundImage.slice(0, 50),
                 quem: (n.id || n.className || n.tagName).toString().slice(0, 22), sobe: sobe };
      }
      var c = cs.backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') {
        return { tipo: 'cor', valor: c,
                 quem: (n.id || n.className || n.tagName).toString().slice(0, 22), sobe: sobe };
      }
      n = n.parentElement; sobe++;
    }
    return { tipo: 'nenhum', valor: null, quem: '(raiz)', sobe: sobe };
  }
  // **AS TELAS, uma a uma** - *e so os elementos SEM fundo proprio.*
  var rotas = ['#/home', '#/library', '#/search', '#/history'];
  var out = { tema: document.documentElement.getAttribute('data-theme'), telas: {} };
  rotas.forEach(function(rota){
    var vista = document.querySelector('#' + rota.replace('#/', '') + '-view');
    if (!vista) { out.telas[rota] = '(sem vista)'; return; }
    var achados = [];
    // **Leio cada titulo e cada texto da vista, e so guardo os que caem no FUNDO DO TEMA.**
    vista.querySelectorAll('h1, h2, h3, p, span, a, li, small, strong').forEach(function(e){
      if (!e.textContent || !e.textContent.trim()) return;
      var r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      var f = fundoDe(e);
      if (f.tipo !== 'cor') return;                 // **gradiente: nao meco.**
      if (f.sobe > 2) return;                       // **fundo de um bloco: nao meco.**
      var raz_ = raz(getComputedStyle(e).color, f.valor);
      if (raz_ === null) return;
      achados.push({ quem: (e.id || e.className || e.tagName).toString().slice(0, 26),
                     cor: getComputedStyle(e).color, fundo: f.valor, razao: raz_ });
    });
    // **E fico so com os PIORES tres** - *o resto e ruido.*
    achados.sort(function(a,b){ return a.razao - b.razao; });
    out.telas[rota] = { medidos: achados.length, piores: achados.slice(0, 3) };
  });
  return JSON.stringify(out, null, 1);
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

for tema in ("hazy", "mint", "dark"):
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(6.5)
    print(f"\n{'=' * 96}\n  O TEMA ** {tema} ** — o PIOR contraste de cada tela\n{'=' * 96}")
    d = ev(MEDIR)
    try:
        o = json.loads(d)
        for rota, info in o["telas"].items():
            if not isinstance(info, dict):
                print(f"  {rota:12} {info}")
                continue
            print(f"  {rota:12} medidos={info['medidos']:4}   piores:")
            for p in info["piores"]:
                aviso = "  ** FALHA" if p["razao"] < 4.5 else ""
                print(f"      {p['quem']:26} {p['cor']:22} sobre {p['fundo']:22} = {p['razao']}{aviso}")
    except Exception as e:
        print("  ** " + str(e)[:100])
        print(str(d)[:600])

print()
print("  --- PROVA NEGATIVA ---")
print("    - so meco elementos cujo fundo e uma COR e cujo bloco esta a <=2 niveis:")
print("      * um texto sobre gradiente fica DE FORA, e e de proposito")
print("    - e so 4 rotas: as outras telas nao entraram")
ws.close()
