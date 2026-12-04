"""A VITRINE ABERTA DE VERDADE - e o `.is-desktop` de 62106px.

O ERRO DA MEDICAO ANTERIOR, e ele e o mesmo de sempre
=============================================================================
    ===== B. COM A VITRINE ABERTA =====
        A VITRINE: aberta=** false **      <<< NAO ABRIU

**Eu cliquei no `#vitrine-toggle` com o `queue-panel` aberto — e o app fecha um
quando abre o outro.** *Medi o estado errado, de novo.*

**A CORRECAO, e ela vai no corpo desta sonda:**

    1. fecha TUDO pelos botoes de fechar (nao escrevendo `hidden` na mao)
    2. clica no que eu quero abrir
    3. **CONFERE que abriu** — e se nao abriu, NAO MEDE
    4. so entao varre

**A PROVA NEGATIVA:** *cada bloco comeca com a linha `ABRIU: true/false`.*
*Se for `false`, o bloco inteiro e descartado — em vez de virar conclusao.*

O SEGUNDO ACHADO, e ele e grande
=============================================================================
    ===== C. COM A FILA ABERTA =====
        [2] .is-desktop   1889x**62106**  em(0,-200)

> ***Sessenta e dois mil pixels de altura.*** *E a fila tem 45 faixas.*

**Se o `.is-desktop` cresce com a fila, o `height` dele nao esta contido** — *e
e isso que empurra o conteudo e faz coisas aparecerem onde nao deviam.*
"""

import io
import json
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


# ===========================================================================
# O ESTADO - uma unica fonte, e ela e sempre conferida
# ===========================================================================
ESTADO = r"""
(function () {
  function aberto(id) {
    var e = document.getElementById(id);
    if (!e) return 'ausente';
    return (!e.hidden && e.getBoundingClientRect().width > 0) ? 'ABERTO' : 'fechado';
  }
  var d = document.querySelector('.is-desktop');
  return {
    vitrine: aberto('vitrine'),
    fila: aberto('queue-panel'),
    letra: aberto('lyrics-panel'),
    eq: aberto('eq-panel'),
    pref: aberto('preferences-dialog') !== 'ausente' ? aberto('preferences-dialog') : '-',
    isDesktop: d ? Math.round(d.getBoundingClientRect().height) : -1,
    bodyH: Math.round(document.body.getBoundingClientRect().height),
    janela: innerWidth + 'x' + innerHeight
  };
})()
"""

FECHAR_TUDO = r"""
(function () {
  var ids = ['vitrine-close','queue-close','lyrics-close','eq-close'];
  for (var i = 0; i < ids.length; i++) {
    var b = document.getElementById(ids[i]);
    if (!b) continue;
    var p = b.closest('[id$="-panel"], #vitrine');
    if (p && !p.hidden) b.click();
  }
  ['vitrine','queue-panel','lyrics-panel','eq-panel'].forEach(function (id) {
    var e = document.getElementById(id);
    if (e) e.hidden = true;
  });
  return 1;
})()
"""


def mostrar(rotulo, c):
    est = c.ev(ESTADO)
    if not isinstance(est, dict):
        print(f"    {rotulo}: ** estado ilegivel: {est}")
        return None
    print(f"    {rotulo}: vitrine={est['vitrine']}  fila={est['fila']}  "
          f"letra={est['letra']}  eq={est['eq']}")
    print(f"        .is-desktop={est['isDesktop']}px   body={est['bodyH']}px   janela={est['janela']}")
    return est


def main():
    print("=" * 78)
    print("  A VITRINE ABERTA DE VERDADE — e o `.is-desktop` de 62106px")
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
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.8)
    time.sleep(3)
    print("  instrumento ok")
    print()

    # ---------------------------------------------------------------------
    # 0. LIMPO
    # ---------------------------------------------------------------------
    c.ev(FECHAR_TUDO)
    time.sleep(1.5)
    print("  --- 0. TUDO FECHADO ---")
    est = mostrar("o estado", c)
    if est:
        print(f"        >>> o `.is-desktop` com tudo fechado: {est['isDesktop']}px")
    print()

    # ---------------------------------------------------------------------
    # 1. A VITRINE - abrir, CONFERIR, e so entao medir
    # ---------------------------------------------------------------------
    print("  --- 1. ABRINDO A VITRINE ---")
    c.ev("(function(){var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 1;})()")
    time.sleep(3)
    est = mostrar("o estado", c)
    if not est or est["vitrine"] != "ABERTO":
        print("        ** NAO ABRIU — nao vou medir **")
    else:
        print("        >>> ABRIU. Medindo:")
        d = c.ev("""(function(){
          var v = document.getElementById('vitrine');
          var f = document.getElementById('vitrine-fonte');
          var d2 = document.querySelector('.is-desktop');
          var out = [];
          out.push('  o #vitrine-fonte: texto=' + JSON.stringify(String(f ? f.textContent : '').trim().slice(0,40)));
          if (f) { var b = f.getBoundingClientRect();
            out.push('    caixa=' + Math.round(b.width) + 'x' + Math.round(b.height) +
              '  em(' + Math.round(b.x) + ',' + Math.round(b.y) + ')'); }
          out.push('  o .is-desktop: ' + (d2 ? Math.round(d2.getBoundingClientRect().height) : -1) + 'px');
          out.push('  a .vitrine-fila: ' + (function(){
            var q = document.getElementById('vitrine-fila');
            if (!q) return 'ausente';
            var b2 = q.getBoundingClientRect();
            return Math.round(b2.width) + 'x' + Math.round(b2.height) + ' em(' + Math.round(b2.x) + ',' + Math.round(b2.y) + ')';
          })());
          var t = document.getElementById('vtr-transporte');
          out.push('  o transporte da vitrine: ' + (t ? 'presente' : 'AUSENTE'));
          var tm = document.getElementById('vtr-progresso');
          out.push('  a barra de tempo da vitrine: ' + (tm ? 'presente' : 'AUSENTE'));
          return out.join('\\n');
        })()""")
        for linha in str(d).split("\n"):
            print(f"    {linha}")
    print()

    # ---------------------------------------------------------------------
    # 2. A FILA - e o is-desktop cresce com ela?
    # ---------------------------------------------------------------------
    c.ev(FECHAR_TUDO)
    time.sleep(1.5)
    print("  --- 2. ABRINDO A FILA ---")
    c.ev("(function(){var b=document.getElementById('queue-toggle'); if(b) b.click(); return 1;})()")
    time.sleep(2.5)
    est = mostrar("o estado", c)
    if not est or est["fila"] != "ABERTO":
        print("        ** NAO ABRIU — nao vou medir **")
    else:
        print("        >>> ABRIU. Medindo a fila:")
        d = c.ev("""(function(){
          var q = document.getElementById('queue-panel');
          var d2 = document.querySelector('.is-desktop');
          var itens = q ? q.querySelectorAll('li, [role="listitem"], .queue-item').length : 0;
          var out = [];
          out.push('  itens na fila: ' + itens);
          out.push('  o .is-desktop: ' + (d2 ? Math.round(d2.getBoundingClientRect().height) : -1) + 'px');
          /* **o que ROLA dentro da fila** */
          var rolantes = q ? q.querySelectorAll('*') : [];
          var achou = 0;
          for (var i = 0; i < rolantes.length; i++) {
            var c3 = getComputedStyle(rolantes[i]);
            if (c3.overflowY === 'auto' || c3.overflowY === 'scroll') {
              achou++;
              if (achou <= 3) {
                var b3 = rolantes[i].getBoundingClientRect();
                out.push('    rola: ' + (rolantes[i].id ? '#' + rolantes[i].id : '.' + String(rolantes[i].className).split(/\\s+/)[0]) +
                  '  ' + Math.round(b3.width) + 'x' + Math.round(b3.height) +
                  '  scroll=' + Math.round(rolantes[i].scrollHeight) + 'px');
              }
            }
          }
          out.push('  quantos rolam: ' + achou);
          /* **e o botao SEM DESENHO** */
          var bt = q ? q.querySelectorAll('button') : [];
          for (var j = 0; j < bt.length; j++) {
            var b4 = bt[j];
            var r4 = b4.getBoundingClientRect();
            if (!r4.width || !r4.height) continue;
            var svg4 = b4.querySelector('svg');
            var txt = '';
            for (var k = 0; k < b4.childNodes.length; k++) {
              if (b4.childNodes[k].nodeType === 3) txt += b4.childNodes[k].textContent;
            }
            var pinta = false;
            if (svg4) {
              var fs = svg4.querySelectorAll('path, circle, rect, line, polyline, polygon, use');
              for (var m = 0; m < fs.length; m++) { if (!fs[m].hasAttribute('hidden')) { pinta = true; break; } }
            }
            if (txt.trim().length > 0) pinta = true;
            var img4 = b4.querySelector('img');
            if (img4 && img4.getBoundingClientRect().width > 0) pinta = true;
            if (!pinta) {
              out.push('    ** SEM DESENHO: ' + (b4.id ? '#' + b4.id : '(sem id)') +
                '  rotulo=' + JSON.stringify((b4.getAttribute('aria-label') || '').slice(0, 30)) +
                '  ' + Math.round(r4.width) + 'x' + Math.round(r4.height) +
                '  classe=' + JSON.stringify(String(b4.className).slice(0, 34)) +
                '  html=' + JSON.stringify(b4.innerHTML.slice(0, 50)));
            }
          }
          return out.join('\\n');
        })()""")
        for linha in str(d).split("\n"):
            print(f"    {linha}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
