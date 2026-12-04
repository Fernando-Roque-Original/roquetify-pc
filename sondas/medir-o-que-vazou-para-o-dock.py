"""O QUE VAZOU PARA O DOCK - e o botao da fila que nao tem desenho.

DOIS ACHADOS, dos prints e da auditoria
=============================================================================
**1. O print do operador, com a vitrine ABERTA e a musica tocando:**

    na base da tela, no canto DIREITO:
        🎚  📋  "YouTube · busca direta"    <<< O TEXTO VAZOU PARA O DOCK

> ***O `#vitrine-fonte` e um elemento DA VITRINE - e ele apareceu no dock.***

**2. E a auditoria dos icones, na fila:**

    SEM DESENHO .......... 1     <<< UM botao, e so na fila

***Um botao sem desenho nenhum, que so aparece com a fila aberta.***

ESTA SONDA RESPONDE OS DOIS
=============================================================================
    1. o `#vitrine-fonte`: onde ele esta, qual o pai, e `DENTRO DA VITRINE`?
    2. **e o que esta no canto direito do dock** - *`elementFromPoint`*
    3. e o botao da fila sem desenho: qual e, e o que tem dentro

**A PROVA NEGATIVA:** *ela mede a vitrine ABERTA e FECHADA.*
*Um elemento que "vaza" esta em lugar diferente nos dois estados - *e e assim
que se distingue "vazou" de "sempre esteve ali".*
"""

import io
import json
import os
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"

EXPR = r"""
(function () {
  try {
    var s = [];
    var vit = document.getElementById('vitrine');
    var aberta = vit && !vit.hidden && vit.getBoundingClientRect().width > 0;
    s.push('A VITRINE: aberta=' + aberta);

    /* --- 1. O #vitrine-fonte --- */
    var f = document.getElementById('vitrine-fonte');
    if (!f) { s.push('O #vitrine-fonte = AUSENTE'); }
    else {
      var b = f.getBoundingClientRect();
      var c = getComputedStyle(f);
      var pai = f.parentElement;
      s.push('O #vitrine-fonte:');
      s.push('  caixa=' + Math.round(b.width) + 'x' + Math.round(b.height) +
        '  em(' + Math.round(b.x) + ',' + Math.round(b.y) + ')');
      s.push('  position=' + c.position + '  z-index=' + c.zIndex +
        '  display=' + c.display + '  hidden=' + f.hidden);
      s.push('  texto=' + JSON.stringify(String(f.textContent || '').trim().slice(0, 40)));
      s.push('  o PAI = ' + (pai ? (pai.id ? '#' + pai.id : '.' + String(pai.className).split(/\s+/)[0]) : 'nada') +
        '  e o pai esta DENTRO da vitrine? ' + (pai && vit.contains(pai)));
      /* **e o que esta naquele ponto da tela** */
      if (b.width > 4 && b.height > 4) {
        var cx = Math.round(b.x + b.width / 2), cy = Math.round(b.y + b.height / 2);
        var topo = document.elementFromPoint(cx, cy);
        s.push('  NO CENTRO (' + cx + ',' + cy + '): ' +
          (topo ? (topo.id ? '#' + topo.id : '.' + String(topo.className).split(/\s+/)[0]) : 'nada') +
          (topo === f || (topo && f.contains(topo)) ? '  (ele mesmo)' : '  <<< OUTRO POR CIMA'));
      }
    }
    s.push('');

    /* --- 2. O canto direito do DOCK, por coordenada --- */
    var d = document.getElementById('player-dock');
    if (d) {
      var rd = d.getBoundingClientRect();
      var px = Math.round(rd.right - 60);
      var py = Math.round(rd.bottom - 30);
      var topo2 = document.elementFromPoint(px, py);
      s.push('O CANTO INFERIOR DIREITO DO DOCK (' + px + ',' + py + '):');
      s.push('  ' + (topo2 ? (topo2.id ? '#' + topo2.id : (typeof topo2.className === 'string' && topo2.className ? '.' + topo2.className.trim().split(/\s+/)[0] : topo2.tagName)) : 'nada'));
      var n = topo2;
      for (var i = 0; i < 4 && n; i++) {
        var rn = n.getBoundingClientRect();
        s.push('    [' + i + '] ' + (n.id ? '#' + n.id : (typeof n.className === 'string' && n.className ? '.' + n.className.trim().split(/\s+/)[0] : n.tagName)) +
          '  ' + Math.round(rn.width) + 'x' + Math.round(rn.height) +
          '  em(' + Math.round(rn.x) + ',' + Math.round(rn.y) + ')');
        n = n.parentElement;
      }
      /* **e todos os filhos do dock que estao FORA dele** */
      s.push('  FILHOS DO DOCK FORA DO DOCK:');
      var fora = 0;
      var todos = d.querySelectorAll('*');
      for (var j = 0; j < todos.length; j++) {
        var e = todos[j];
        var re = e.getBoundingClientRect();
        if (!re.width && !re.height) continue;
        if (re.bottom > rd.bottom + 2 || re.top < rd.top - 2 || re.right > rd.right + 2) {
          fora++;
          if (fora <= 6) {
            s.push('    ' + (e.id ? '#' + e.id : (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : e.tagName)) +
              '  ' + Math.round(re.width) + 'x' + Math.round(re.height) +
              '  em(' + Math.round(re.x) + ',' + Math.round(re.y) + ')');
          }
        }
      }
      s.push('    total: ' + fora);
    }
    s.push('');

    /* --- 3. O botao da fila SEM DESENHO --- */
    var qp = document.getElementById('queue-panel');
    if (qp && !qp.hidden) {
      s.push('OS BOTOES DA FILA SEM DESENHO:');
      var bt = qp.querySelectorAll('button');
      var achou = 0;
      for (var k = 0; k < bt.length; k++) {
        var b3 = bt[k];
        var r3 = b3.getBoundingClientRect();
        if (!r3.width || !r3.height) continue;
        var svg3 = b3.querySelector('svg');
        var img3 = b3.querySelector('img');
        var txt = '';
        for (var m = 0; m < b3.childNodes.length; m++) {
          if (b3.childNodes[m].nodeType === 3) txt += b3.childNodes[m].textContent;
        }
        txt = txt.trim();
        var pinta = false;
        if (svg3) {
          var fs = svg3.querySelectorAll('path, circle, rect, line, polyline, polygon, use');
          for (var q = 0; q < fs.length; q++) { if (!fs[q].hasAttribute('hidden')) { pinta = true; break; } }
        }
        if (img3 && img3.getBoundingClientRect().width > 0) pinta = true;
        if (txt.length > 0) pinta = true;
        if (!pinta) {
          achou++;
          s.push('  ' + (b3.id ? '#' + b3.id : '(sem id)') +
            '  rotulo=' + JSON.stringify((b3.getAttribute('aria-label') || '').slice(0, 34)) +
            '  ' + Math.round(r3.width) + 'x' + Math.round(r3.height) +
            '  classes=' + JSON.stringify(String(b3.className).slice(0, 40)) +
            '  filhos=' + b3.querySelectorAll('*').length +
            '  html=' + JSON.stringify(b3.innerHTML.slice(0, 60)));
        }
      }
      s.push('  total sem desenho: ' + achou + '  (de ' + bt.length + ' botoes)');
    } else {
      s.push('A FILA esta FECHADA - abra para medir os botoes');
    }

    return s.join('\n');
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 250); }
})()
"""


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=80 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp = 0, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 20:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            partes = [str(ex.get("text") or "")]
            if ex.get("exception"):
                partes.append(str(ex["exception"].get("description") or ""))
            return "** " + " | ".join(p for p in partes if p)[:200]
        return (res.get("result") or {}).get("value")


def main():
    print("=" * 78)
    print("  O QUE VAZOU PARA O DOCK — e o botao da fila sem desenho")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos
                 if a.get("type") == "page" and "sw.js" not in a.get("url", "")), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    # **recarrega: o instrumento que mede a pagina velha nao e instrumento**
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.8)
    time.sleep(2.5)
    print("  instrumento ok (e a pagina e a de agora)")
    print()

    # =====================================================================
    # A: com a VITRINE FECHADA
    # =====================================================================
    c.ev("""(function(){
      ['lyrics-panel','queue-panel','eq-panel'].forEach(function(id){
        var e = document.getElementById(id); if (e) e.hidden = true; });
      var v = document.getElementById('vitrine'); if (v) v.hidden = true;
      return 1; })()""")
    time.sleep(1.5)
    print("  ===== A. COM A VITRINE FECHADA =====")
    for linha in str(c.ev(EXPR)).split("\n"):
        print(f"    {linha}")
    print()

    # =====================================================================
    # B: com a VITRINE ABERTA
    # =====================================================================
    c.ev("(function(){var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 1;})()")
    time.sleep(3)
    print("  ===== B. COM A VITRINE ABERTA =====")
    for linha in str(c.ev(EXPR)).split("\n"):
        print(f"    {linha}")
    print()

    # =====================================================================
    # C: e com a FILA aberta
    # =====================================================================
    c.ev("(function(){var v=document.getElementById('vitrine'); if(v) v.hidden=true; return 1;})()")
    time.sleep(1)
    c.ev("(function(){var b=document.getElementById('queue-toggle'); if(b) b.click(); return 1;})()")
    time.sleep(2.5)
    print("  ===== C. COM A FILA ABERTA =====")
    for linha in str(c.ev(EXPR)).split("\n"):
        print(f"    {linha}")
    print()

    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
