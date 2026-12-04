"""
AS LETRAS ESTRANGULADAS — o padding real, linha por linha.

***O operador disse-o duas vezes, e a segunda foi mais precisa:***

> *"AS LETRAS MUITO COLADAS NA DIV OU SEJA ESTRANGULADAS"*
> *"letras ainda fora de escopo na div estao muito perto das boardas nao estao
> sendo redimensiondas ou entao com elegancia de ui premium"*

--------------------------------------------------------------------------
E POR QUE A SONDA MEDE **LINHA POR LINHA**, e nao a caixa toda
--------------------------------------------------------------------------
***"Estrangulada" nao e uma medida da caixa: e uma medida do RESPIRO.***
*O que interessa e a distancia entre o **texto pintado** e a **borda**.*

***E o `getBoundingClientRect` de um `<li>` nao da o texto:*** *da a caixa, que
*pode ser mais larga do que as letras.*

> ***"O `range` do texto e o unico que sabe onde as letras comecam e acabam."***

***Entao a sonda usa o `document.createRange()` sobre o no de texto*** — *e mede
*a caixa **real** das letras.*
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

# **A versao, antes de medir** - *a licao `#2` como codigo.*
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
m = re.search(r"styles\.css\?v=(\d+)", h)
V_DISCO = m.group(1) if m else "?"


def ligar():
    alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
    alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                           max_size=200 * 1024 * 1024, suppress_origin=True)
    n = [0]
    resp = {}

    def ler():
        while True:
            try:
                mm = json.loads(ws.recv())
            except Exception:
                return
            if "id" in mm:
                resp[mm["id"]] = mm

    threading.Thread(target=ler, daemon=True).start()

    def cmd(met, **p):
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": met, "params": p}))
        t0 = time.time()
        while time.time() - t0 < 70:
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
    return ws, cmd, ev


MEDIR = r"""
(function(){
  var out = [];
  function px(v){ return Math.round(v * 10) / 10; }

  // **1. ACHAR A LETRA.** *Varios nomes possiveis: o modulo mudou de nome algumas vezes.*
  var caixas = document.querySelectorAll('.vitrine-letra, #vitrine-letra, .vitrine-lyrics, [data-letra]');
  out.push('  os contentores da letra: **' + caixas.length + '**');
  caixas.forEach(function(c, i){
    var r = c.getBoundingClientRect();
    var cs = getComputedStyle(c);
    out.push('    ' + i + '. <' + c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') +
             '.' + (c.className || '').toString().split(' ').slice(0,2).join('.') + '>');
    out.push('       caixa: ' + px(r.width) + 'x' + px(r.height) + '  em x=' + px(r.x) +
             '  padding=' + cs.paddingTop + ' ' + cs.paddingRight + ' ' + cs.paddingBottom + ' ' + cs.paddingLeft);
    out.push('       overflow-y=' + cs.overflowY + '  gap=' + cs.rowGap + '  ' + cs.columnGap);
  });
  out.push('');

  // **2. OS VERSOS.** *E o `Range` mede as LETRAS, e nao a caixa.*
  var versos = document.querySelectorAll('.lyrics-line');
  out.push('  os versos: **' + versos.length + '**');
  if (versos.length) {
    var caixa = versos[0].parentElement;
    var rc = caixa.getBoundingClientRect();
    var cc = getComputedStyle(caixa);
    out.push('    o pai deles: <' + caixa.tagName.toLowerCase() + '.' + (caixa.className||'').toString().split(' ')[0] + '>');
    out.push('      padding: cima=' + cc.paddingTop + '  dir=' + cc.paddingRight +
             '  baixo=' + cc.paddingBottom + '  esq=' + cc.paddingLeft);
    out.push('      e a largura: ' + px(rc.width));
    out.push('');
    out.push('    verso                      largura  esq->borda  dir->borda  respiro');
    out.push('    -------------------------  -------  ----------  ----------  -------');
    var piores = [];
    for (var i = 0; i < Math.min(8, versos.length); i++) {
      var v = versos[i];
      var r = v.getBoundingClientRect();
      // **O RANGE: a caixa das LETRAS, e nao a do `<li>`.**
      var faixa = document.createRange();
      var nos = v.childNodes;
      var alvo = null;
      for (var k = 0; k < nos.length; k++) {
        if (nos[k].nodeType === 3 && nos[k].textContent.trim()) { alvo = nos[k]; break; }
        if (nos[k].nodeType === 1) { alvo = nos[k]; break; }
      }
      var rl;
      if (alvo) { faixa.selectNodeContents(alvo); rl = faixa.getBoundingClientRect(); }
      else { rl = r; }
      var esq = rl.left - r.left;
      var dir = r.right - rl.right;
      var respiro = Math.min(esq, dir);
      var texto = (v.textContent || '').trim().slice(0, 24);
      out.push('    ' + texto.padEnd(25) + '  ' + px(rl.width).toString().padStart(6) +
               '  ' + px(esq).toString().padStart(10) + '  ' + px(dir).toString().padStart(10) +
               '  ' + px(respiro).toString().padStart(7));
      piores.push({ i: i, texto: texto, esq: esq, dir: dir, respiro: respiro, larguraCaixa: r.width });
    }
    out.push('');
    var min = 999, qual = null;
    piores.forEach(function(p){ if (p.respiro < min) { min = p.respiro; qual = p; } });
    if (qual) {
      out.push('    ** o MAIS estrangulado: "' + qual.texto + '"');
      out.push('       esquerda=' + px(qual.esq) + '  direita=' + px(qual.dir) +
               '  -> respiro de **' + px(min) + 'px**');
    }
  } else {
    out.push('    ** nenhum `.lyrics-line` na pagina — a vitrine esta fechada?');
  }
  return out.join(String.fromCharCode(10));
})()
"""

ws, cmd, ev = ligar()
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

V_PAGINA = ev("""(function(){
  for (var i = 0; i < document.styleSheets.length; i++) {
    var fl = document.styleSheets[i];
    if (fl.href && fl.href.indexOf('styles.css') >= 0) return fl.href.split('?v=')[1];
  }
  return '?';
})()""")
print(f"  disco: styles.css?v={V_DISCO}   pagina: v={V_PAGINA}")

# **Abrir a vitrine**, que e onde a letra vive.
print()
print("  a abrir a vitrine ...")
print("    " + str(ev("""(function(){
  // **O botao da vitrine.** *Varios nomes possiveis.*
  var b = document.getElementById('vitrine-abrir') || document.querySelector('[aria-label*="vitrine" i]');
  if (b) { b.click(); return 'cliquei em #' + (b.id || b.className); }
  var v = document.getElementById('vitrine');
  if (v) { v.hidden = false; document.body.dataset.vitrine = 'aberta'; return 'abri por atributo'; }
  return '** nao achei o gatilho da vitrine';
})()""")))
time.sleep(3)

print()
print("=" * 78)
print("  AS LETRAS, LINHA POR LINHA")
print("=" * 78)
print(str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `Range` mede o no de texto; se o verso tiver varios nos, mede o primeiro")
print("    - nao mede o respiro VERTICAL entre versos (o `row-gap` da caixa)")
print("    - e so a vitrine: a letra noutras telas nao entrou")
ws.close()
