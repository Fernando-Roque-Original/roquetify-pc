"""
AS LETRAS — o ANTES, medido com versos INJECTADOS.

***A vitrine copia os versos do painel, e sem musica nao ha versos.***
*Mas o CSS nao depende da musica: injectar `<p class="lyrics-line">` no
*contentor faz o CSS aplicar-se, e o `Range` mede as letras.*

> ***"Para medir um estilo nao e preciso o conteudo real: *e preciso a ESTRUTURA real."***

***E a sonda confirma a versao antes de medir.***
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
m = re.search(r"styles\.css\?v=(\d+)", h)
V_DISCO = m.group(1) if m else "?"

INJECTAR = r"""
(function(){
  var caixa = document.getElementById('vitrine-letra');
  if (!caixa) return '** sem #vitrine-letra';
  // **Cinco versos, e um deles longo** - *para ver o que acontece quando o texto enche a linha.*
  var versos = [
    'Shine on you crazy diamond',
    'Pile on many more layers',
    'And I will be joining you there',
    'Shine on you crazy diamond',
    'Come on you painter, you piper, you prisoner, and shine'
  ];
  caixa.replaceChildren(...versos.map(function(t){
    var p = document.createElement('p');
    p.className = 'lyrics-line';
    p.textContent = t;
    return p;
  }));
  return 'injectei ' + versos.length + ' versos';
})()
"""

MEDIR = r"""
(function(){
  var out = [];
  function px(v){ return Math.round(v * 10) / 10; }
  var caixa = document.getElementById('vitrine-letra');
  if (!caixa) return '** sem caixa';
  var cs = getComputedStyle(caixa);
  var rc = caixa.getBoundingClientRect();
  out.push('  O CONTENTOR  <div#vitrine-letra>');
  out.push('    caixa ............... ' + px(rc.width) + 'x' + px(rc.height));
  out.push('    padding ............. cima=' + cs.paddingTop + '  dir=' + cs.paddingRight +
           '  baixo=' + cs.paddingBottom + '  esq=' + cs.paddingLeft);
  out.push('    e ele e uma grelha/flex? display=' + cs.display + '  gap=' + cs.rowGap);
  out.push('');
  var versos = caixa.querySelectorAll('.lyrics-line');
  out.push('  OS VERSOS (' + versos.length + ')');
  var cab = '    ' + 'o verso'.padEnd(26) + 'largura  esq  dir  respiro  linha';
  out.push(cab);
  out.push('    ' + '-'.repeat(68));
  var pior = null;
  for (var i = 0; i < versos.length; i++) {
    var v = versos[i];
    var r = v.getBoundingClientRect();
    var cv = getComputedStyle(v);
    // **O RANGE: a caixa das LETRAS.**
    var faixa = document.createRange();
    faixa.selectNodeContents(v);
    var rl = faixa.getBoundingClientRect();
    var esq = rl.left - r.left;
    var dir = r.right - rl.right;
    var respiro = Math.min(esq, dir);
    out.push('    ' + (v.textContent.trim().slice(0, 24)).padEnd(26) +
             px(rl.width).toString().padStart(6) +
             px(esq).toString().padStart(6) +
             px(dir).toString().padStart(6) +
             px(respiro).toString().padStart(8) +
             cv.lineHeight.padStart(8));
    if (!pior || respiro < pior.respiro) {
      pior = { texto: v.textContent.trim().slice(0,24), respiro: respiro, esq: esq, dir: dir,
               cor: cv.color, tamanho: cv.fontSize, linha: cv.lineHeight, margem: cv.marginBottom,
               largura: rl.width, caixa: r.width };
    }
  }
  out.push('');
  out.push('  E O PIOR:');
  out.push('    "' + pior.texto + '"');
  out.push('    respiro lateral ..... **' + px(pior.respiro) + 'px**');
  out.push('      esquerda=' + px(pior.esq) + '   direita=' + px(pior.dir));
  out.push('    cor ................. ' + pior.cor);
  out.push('    tamanho da letra .... ' + pior.tamanho + '   altura de linha ' + pior.linha);
  out.push('    margem de baixo ..... ' + pior.margem);
  out.push('    largura das letras .. ' + px(pior.largura) + '  (a caixa tem ' + px(pior.caixa) + ')');
  return out.join(String.fromCharCode(10));
})()
"""

ws = None
try:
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
    r = cmd("Browser.getWindowForTarget")
    wid = (r.get("result") or {}).get("windowId")
    if wid:
        cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
        time.sleep(2)
    cmd("Page.bringToFront")

    # =====================================================================
    # ***E A VERIFICACAO QUE **TRAVA**, e nao a que so avisa***
    # =====================================================================
    # **MEDIDO em 22/10/2026:** *a versao desta sonda dizia «disco=170,
    # *pagina=169» e **media na mesma** — *e eu quase li o numero velho como
    # *se fosse o novo.*
    #
    # > ***"Uma verificacao que avisa mas nao trava nao e uma verificacao:
    # > e um comentario."***
    #
    # ***Entao ela RECARREGA, e so mede quando a versao da pagina e a do disco
    # sao a mesma.***
    # =====================================================================
    cmd("Page.reload", ignoreCache=True)
    time.sleep(13)

    V = ev("""(function(){
      for (var i = 0; i < document.styleSheets.length; i++) {
        var fl = document.styleSheets[i];
        if (fl.href && fl.href.indexOf('styles.css') >= 0) return fl.href.split('?v=')[1];
      }
      return '?';
    })()""")
    print(f"  disco: styles.css?v={V_DISCO}   pagina: v={V}  (depois do reload)")

    if str(V).strip() != V_DISCO:
        print()
        print(f"  ** A VERSAO NAO BATE: disco={V_DISCO}  pagina={V}")
        print("  ** NAO VOU MEDIR: a medicao seria do ficheiro ANTIGO.")
        raise SystemExit(1)
    print("  ok: a versao bate. A medir.")

    # **A vitrine tem de estar aberta.**
    ev("""(function(){
      var b = document.getElementById('vitrine-toggle');
      var v = document.getElementById('vitrine');
      if (v && v.hidden && b) { b.click(); return 'abri'; }
      return 'ja estava';
    })()""")
    time.sleep(2)

    print()
    print("  " + str(ev(INJECTAR)))
    time.sleep(1)

    print()
    print("=" * 78)
    print("  AS LETRAS — O ANTES")
    print("=" * 78)
    print(str(ev(MEDIR)))

    print()
    print("  --- PROVA NEGATIVA ---")
    print("    - os versos foram INJECTADOS: nao vieram da letra real da musica")
    print("    - nao mede o respiro VERTICAL entre versos (so a margem de baixo)")
    print("    - e so a vitrine aberta em 1920x1009: outras larguras nao entraram")
finally:
    if ws:
        ws.close()
