"""A BARRA: QUEM OCUPA CADA PIXEL DOS 113.

O ALVO, medido no Spotify (CDP 9222)
=============================================================================
    a barra ......... ** 72px **
    os botoes ....... ** 32x32 **  (o nosso: 44x44)
    as linhas de y .. ** 2 **      (o nosso: ** 4 **)
    `<select>` ...... ** 0 **      (o nosso: ** 3 ** de 17px)

**E o operador disse:** *"a barra inferior mt ruim e com botoes dificeis de ver"*.

POR QUE ESTA SONDA EXISTE
=============================================================================
**Eu mexi no `flex-wrap` QUATRO vezes, e nenhuma funcionou** - *porque eu nunca
medi QUEM ocupa a altura.*

> ***Um `flex-wrap: wrap` faz os itens DESCEREEM. Ele nao faz a barra encolher.***
> ***Para encolher, eu preciso saber o que esta ocupando espaco.***

O QUE ELA MEDE
=============================================================================
    1. **a altura do `#player-dock`** e a de cada filho DIRETO
    2. **a altura de CADA filho da `.player-tools`** - *quem empurra a barra*
    3. **as linhas de `y`** - *o numero que o operador ve como "desalinhado"*
    4. **e a conta**: `soma + gaps + padding = ?`

**A PROVA NEGATIVA:** *a soma das alturas tem de dar a altura da barra.*
*Se nao der, ha padding ou margin escondido - e ela imprime a diferenca.*
"""

import json
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"

MEDIR = r"""
(function () {
  try {
    var dock = document.getElementById('player-dock');
    if (!dock) return 'SEM #player-dock';
    var rd = dock.getBoundingClientRect();
    var cd = getComputedStyle(dock);

    var s = [];
    s.push('  ===== O DOCK =====');
    s.push('  ' + Math.round(rd.width) + 'x' + Math.round(rd.height) +
      '  em(0,' + Math.round(rd.y) + ')' +
      '   display=' + cd.display + '  padding=' + cd.padding +
      '  gap=' + cd.gap);
    s.push('  grid-template-rows: ' + cd.gridTemplateRows);
    s.push('  grid-template-columns: ' + cd.gridTemplateColumns);

    function nome(e) {
      if (e.id) return '#' + e.id;
      var c = typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '';
      return c ? '.' + c : e.tagName.toLowerCase();
    }

    /* **1. os filhos DIRETOS do dock** */
    s.push('');
    s.push('  --- os filhos DIRETOS do dock (a grade) ---');
    var somaFilhos = 0;
    var linhasY = {};
    for (var i = 0; i < dock.children.length; i++) {
      var f = dock.children[i];
      var rf = f.getBoundingClientRect();
      if (!rf.height) continue;
      var cf = getComputedStyle(f);
      var gc = cf.gridColumn, gr = cf.gridRow;
      s.push('    ' + (nome(f) + '                          ').slice(0, 28) +
        'h=' + String(Math.round(rf.height)).padStart(4) +
        '  y=' + String(Math.round(rf.y)).padStart(4) +
        '  w=' + String(Math.round(rf.width)).padStart(5) +
        '  col=' + gc + '  row=' + gr);
    }

    /* **2. e CADA filho da .player-tools - quem empurra a barra** */
    var ferramentas = dock.querySelector('.player-tools');
    if (ferramentas) {
      var rt = ferramentas.getBoundingClientRect();
      var ct = getComputedStyle(ferramentas);
      s.push('');
      s.push('  ===== A .player-tools =====');
      s.push('  ' + Math.round(rt.width) + 'x' + Math.round(rt.height) +
        '  em(' + Math.round(rt.x) + ',' + Math.round(rt.y) + ')' +
        '   display=' + ct.display + '  flex-wrap=' + ct.flexWrap +
        '  gap=' + ct.gap + '  padding=' + ct.padding +
        '  align-items=' + ct.alignItems);
      s.push('');
      s.push('  --- CADA filho, e a altura dele ---');
      var alturas = [];
      for (var k = 0; k < ferramentas.children.length; k++) {
        var g = ferramentas.children[k];
        var rg = g.getBoundingClientRect();
        var cg = getComputedStyle(g);
        if (!rg.height) continue;
        alturas.push(Math.round(rg.height));
        linhasY[Math.round(rg.y)] = 1;
        s.push('    ' + (nome(g) + '                          ').slice(0, 28) +
          'h=' + String(Math.round(rg.height)).padStart(4) +
          '  y=' + String(Math.round(rg.y)).padStart(4) +
          '  w=' + String(Math.round(rg.width)).padStart(4) +
          '  display=' + cg.display +
          (cg.display === 'none' ? '   <<< ESCONDIDO' : ''));
      }
      s.push('');
      var distintas = linhasY ? Object.keys(linhasY).map(Number).sort(function(a,b){return a-b;}) : [];
      s.push('  *** AS LINHAS DE y (o "desalinhado") *** ' + distintas.length +
        '  ->  ' + distintas.join(', '));
      s.push('  *** e o ALVO do Spotify e ** 2 ** ***');
    }

    /* **3. e os `<select>`, que o Spotify nao tem** */
    s.push('');
    s.push('  --- os <select> do dock (o Spotify tem ZERO) ---');
    var sels = dock.querySelectorAll('select');
    for (var m = 0; m < sels.length; m++) {
      var q = sels[m];
      var rq = q.getBoundingClientRect();
      var paiS = q.parentElement;
      s.push('    #' + q.id + '  ' + Math.round(rq.width) + 'x' + Math.round(rq.height) +
        '  em y=' + Math.round(rq.y) +
        '   pai=' + (paiS ? nome(paiS) + ' (' + Math.round(paiS.getBoundingClientRect().height) + 'px)' : '?'));
    }
    s.push('  total de <select>: ' + sels.length);

    /* **4. e a CONTA: os filhos cabem na altura do dock?** */
    s.push('');
    s.push('  ===== A CONTA =====');
    s.push('  a altura do dock ...... ' + Math.round(rd.height));
    var padTopo = parseFloat(cd.paddingTop), padBase = parseFloat(cd.paddingBottom);
    s.push('  padding do dock ....... ' + cd.paddingTop + ' + ' + cd.paddingBottom);
    var alturasDosFilhos = [];
    for (var n = 0; n < dock.children.length; n++) {
      var h = dock.children[n].getBoundingClientRect().height;
      if (h) alturasDosFilhos.push(Math.round(h));
    }
    s.push('  a altura de cada filho  ' + alturasDosFilhos.join(' + '));
    var maior = alturasDosFilhos.length ? Math.max.apply(null, alturasDosFilhos) : 0;
    s.push('  o MAIOR filho ......... ' + maior);
    var sobra = Math.round(rd.height) - maior - padTopo - padBase;
    s.push('  >>> a barra tem ' + Math.round(rd.height) + ', o maior filho tem ' + maior +
      ', e o padding soma ' + (padTopo + padBase));
    s.push('  >>> *** ' + sobra + 'px de sobra ***' +
      (sobra > 4 ? '   <<< ** a barra e mais alta que o necessario **' : ''));

    return s.join('\n');
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 220); }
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
        try:
            self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        except Exception:
            return {}
        t0 = time.time()
        while time.time() - t0 < 20:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.04)
        return {}

    def ev(self, expr):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            return "** " + str(ex.get("text") or "")[:200]
        return (res.get("result") or {}).get("value")


def main():
    print("=" * 78)
    print("  A BARRA: QUEM OCUPA CADA PIXEL DOS 113  (o alvo do Spotify e 72)")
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
    # **A LICAO Nº 6: recarregar, e conferir o `?v=`**
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(40):
        time.sleep(1)
        if c.ev("1+1") == 2:
            break
    time.sleep(4)
    versao = c.ev("""(function(){var o=[];for(var i=0;i<document.styleSheets.length;i++){
      o.push((document.styleSheets[i].href||'inline').split('/').pop());}
      return o.join('  |  ');})()""")
    print(f"  quem respondeu: {str(c.ev('document.title'))[:44]!r}")
    print(f"  o CSS carregado: {versao}")
    print()

    for linha in str(c.ev(MEDIR)).split("\n"):
        print(linha)

    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
