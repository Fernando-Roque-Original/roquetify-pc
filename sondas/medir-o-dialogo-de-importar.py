"""O DIALOGO DE IMPORTAR - ele passa da tela, e por quanto?

O NUMERO QUE EU QUERO EXPLICAR
=============================================================================
**MEDIDO na v3, com o dialogo aberto de verdade:**

    ===== A IMPORTAR PLAYLIST =====
      (o botao: playlist-import-open -> open=true)
      o painel: **560x915**  em(665,47)  overflow=auto  **padding=0px**

**E a janela do app tem `883px` de altura util** *(o `#player-dock` comeca em
`880`)*.

    915 - 883 = **32px passando da tela**

> ***E o `padding=0px` no painel: o conteudo encosta nas bordas.***

**E o `em(665,47)` diz mais:** *o dialogo comeca a `47px` do topo, entao ele
termina em `47 + 915 = 962` — **e a tela tem `960` de altura.**

O QUE ESTA SONDA MEDE
=============================================================================
    1. **a janela e o painel**: `innerHeight` contra o `rect` do dialogo
    2. **os filhos DIRETOS**: quem e o ultimo, e onde ele termina
    3. **quem tem `overflow: auto`** - *e se e um FILHO ou o proprio `<dialog>`*
    4. **e o ultimo elemento visivel**: ele cabe, ou esta cortado?

**A PROVA NEGATIVA:** *para cada filho ela imprime o `top` e o `bottom` em
relacao a janela.* *"Vaza" e adjetivo; **`bottom=962` numa janela de `960` e um
fato**.*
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
(function (id) {
  try {
    var d = document.getElementById(id);
    if (!d) return 'AUSENTE';
    var aberto = d.tagName === 'DIALOG' ? d.open : !d.hidden;
    if (!aberto) return 'FECHADO';

    var vh = window.innerHeight, vw = window.innerWidth;
    var r = d.getBoundingClientRect();
    var c = getComputedStyle(d);

    var s = [];
    s.push('  a JANELA .............. ' + vw + 'x' + vh);
    s.push('  o DIALOGO ............. ' + Math.round(r.width) + 'x' + Math.round(r.height) +
      '  top=' + Math.round(r.top) + '  bottom=' + Math.round(r.bottom));
    s.push('  e ele cabe? ........... ' +
      (r.bottom <= vh + 1 && r.top >= -1 ? 'SIM' :
       '** NAO - passa ' + Math.round(Math.max(0, r.bottom - vh)) + 'px embaixo' +
       (r.top < -1 ? ' e ' + Math.round(-r.top) + 'px em cima' : '') + ' **'));
    s.push('  padding do painel ..... ' + c.padding);
    s.push('  overflow do painel .... ' + c.overflowY);
    s.push('  quem ROLA ............. ' + (c.overflowY === 'auto' || c.overflowY === 'scroll'
      ? 'o proprio <' + d.tagName.toLowerCase() + '>' : 'nao e o painel'));

    /* **os filhos diretos, e onde cada um termina** */
    s.push('  --- os filhos diretos, e onde cada um termina (janela = ' + vh + ') ---');
    var ultimoFim = 0, cortados = [];
    for (var i = 0; i < d.children.length; i++) {
      var f = d.children[i];
      var rf = f.getBoundingClientRect();
      if (!rf.height) continue;
      var cf = getComputedStyle(f);
      var nome = f.id ? '#' + f.id :
        (typeof f.className === 'string' && f.className.trim()
          ? '.' + f.className.trim().split(/\s+/)[0] : f.tagName.toLowerCase());
      var passa = rf.bottom > vh + 1;
      if (rf.bottom > ultimoFim) ultimoFim = rf.bottom;
      s.push('    ' + (nome + '                                  ').slice(0, 34) +
        'top=' + String(Math.round(rf.top)).padStart(6) +
        ' bottom=' + String(Math.round(rf.bottom)).padStart(6) +
        ' h=' + String(Math.round(rf.height)).padStart(5) +
        '  overflowY=' + cf.overflowY +
        (passa ? '   ** PASSA ' + Math.round(rf.bottom - vh) + 'px **' : ''));
      if (passa) cortados.push(nome);
    }
    s.push('  --- o ULTIMO filho termina em ' + Math.round(ultimoFim) +
      ', e a janela tem ' + vh + ' ---');
    if (cortados.length) {
      s.push('  ** ' + cortados.length + ' filho(s) passam da janela: ' + cortados.join(', ') + ' **');
    } else {
      s.push('  >>> nenhum filho passa da janela');
    }

    /* **e quem ROLA de verdade: o painel ou um filho?** */
    s.push('  --- quem ROLA de verdade ---');
    s.push('    o painel: scrollHeight=' + d.scrollHeight + ' clientHeight=' + d.clientHeight +
      (d.scrollHeight > d.clientHeight + 1 ? '   ** ROLA (' +
        (d.scrollHeight - d.clientHeight) + 'px escondidos) **' : '   nao rola'));
    for (var k = 0; k < d.children.length; k++) {
      var g = d.children[k];
      var cg = getComputedStyle(g);
      if (cg.overflowY === 'auto' || cg.overflowY === 'scroll') {
        var ng = g.id ? '#' + g.id :
          (typeof g.className === 'string' && g.className.trim()
            ? '.' + g.className.trim().split(/\s+/)[0] : g.tagName.toLowerCase());
        s.push('    ' + ng + ': scrollHeight=' + g.scrollHeight +
          ' clientHeight=' + g.clientHeight +
          (g.scrollHeight > g.clientHeight + 1 ? '   ** ROLA (+' +
            (g.scrollHeight - g.clientHeight) + ') **' : '   nao rola'));
      }
    }
    return s.join('\n');
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 220); }
})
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
    print("  O DIALOGO DE IMPORTAR — ele passa da tela, e por quanto?")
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
    print(f"  quem respondeu: {str(c.ev('document.title'))[:50]!r}")
    print()

    # **abre pelo botao real, e CONFERE**
    print(c.ev("""(function(){var b=document.getElementById('playlist-import-open');
      if(!b) return '  ** sem o botao playlist-import-open';
      b.click(); return '  cliquei em #playlist-import-open'; })()"""))
    time.sleep(2.5)
    estado = c.ev("""(function(){var d=document.getElementById('playlist-import-dialog');
      return d ? ('  o dialogo: open=' + d.open) : '  ** ausente'; })()""")
    print(estado)
    print()

    for linha in str(c.ev(f"({MEDIR})('playlist-import-dialog')")).split("\n"):
        print(linha)

    print()
    print("=" * 78)
    c.ev("""(function(){var d=document.getElementById('playlist-import-dialog');
      if(d && d.open) d.close(); return 1;})()""")
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
