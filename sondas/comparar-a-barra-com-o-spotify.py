"""A BARRA: O NOSSO E O SPOTIFY, LADO A LADO - na mesma rodada.

O QUE ISTO RESOLVE
=============================================================================
**MEDIDO no Spotify** (a referencia, via CDP na 9222):

    a barra ......... 1904x**72**
    os botoes ....... **32x32**, com `rgb(179,179,179)` e contraste `10:1`
    as linhas de y .. **2**  (`948` e `960`)
    o titulo ........ `14px`, `rgb(255,255,255)`, peso 400
    o artista ....... `12px`, `rgb(179,179,179)`
    e **NENHUM `<select>`**

**E o operador disse:** *"desalinhado sem divs premium texto solto icones
invisiveis botoes que n sei pra quer servem"*

**Esta sonda mede OS DOIS na mesma rodada, no mesmo formato** - *porque medir um
de cada vez foi o erro do dia.*

A PROVA NEGATIVA
=============================================================================
**Ela imprime `QUEM RESPONDEU`** em cada porta, antes de medir:

    9222 -> o Spotify     (a referencia)
    9333 -> o Roquetify   (o nosso)

*Se as duas conexoes caírem no mesmo app, a comparacao e uma mentira - e eu ja
medi o app errado chamando de referencia.*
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


# ===========================================================================
# A MEDICAO - os quatro numeros, nos dois apps
# ===========================================================================
MEDIR = r"""
(function () {
  try {
    var barra = document.querySelector('[data-testid="now-playing-bar"]')
             || document.querySelector('.Root__now-playing-bar')
             || document.getElementById('player-dock')
             || document.querySelector('.player-dock');
    if (!barra) {
      var fs = document.querySelectorAll('footer, [class*="now-playing"], .player-dock');
      for (var i = 0; i < fs.length; i++) {
        if (fs[i].getBoundingClientRect().height > 40) { barra = fs[i]; break; }
      }
    }
    if (!barra) return 'BARRA NAO ACHADA';

    var bb = barra.getBoundingClientRect();
    var s = [];
    s.push('a barra: ' + Math.round(bb.width) + 'x' + Math.round(bb.height) +
      '   em(' + Math.round(bb.x) + ',' + Math.round(bb.y) + ')');

    /* --- os botoes, e as LINHAS de `y` --- */
    var bt = barra.querySelectorAll('button');
    var ys = {}, tamanhos = {}, n = 0;
    for (var j = 0; j < bt.length; j++) {
      var b = bt[j];
      var r = b.getBoundingClientRect();
      if (!r.width || !r.height || r.height < 8) continue;
      n++;
      ys[Math.round(r.y)] = (ys[Math.round(r.y)] || 0) + 1;
      var chave = Math.round(r.width) + 'x' + Math.round(r.height);
      tamanhos[chave] = (tamanhos[chave] || 0) + 1;
    }
    var linhas = Object.keys(ys).sort(function (a, b) { return a - b; });
    s.push('os botoes visiveis: ' + n);
    s.push('LINHAS DE y: ' + linhas.length + '   ->  ' + linhas.join(', '));

    /* --- os tamanhos, do mais comum ao menos --- */
    var ord = Object.keys(tamanhos).sort(function (a, b) { return tamanhos[b] - tamanhos[a]; });
    s.push('OS TAMANHOS: ' + ord.map(function (k) { return k + ' x' + tamanhos[k]; }).join('  |  '));

    /* --- e os `select` - o que o Spotify NAO tem --- */
    var sel = barra.querySelectorAll('select');
    s.push('OS <select>: ' + sel.length +
      (sel.length ? '  ->  ' + Array.prototype.map.call(sel, function (e) {
        var r = e.getBoundingClientRect();
        return Math.round(r.width) + 'x' + Math.round(r.height);
      }).join(', ') : ''));

    /* --- a cor mais comum dos icones ---
       =======================================================================
       O DEFEITO DESTA SONDA, medido em 22/10/2026, e ele me custou uma hora
       =======================================================================
       ERA:

           var svg = bt[k].querySelector('svg');
           if (!svg) continue;                       <<< PULA o botao
           var c = getComputedStyle(svg).color;      <<< a cor do SVG

       **E o `#queue-toggle` NAO TEM `<svg>`** — medido:

           button color = rgba(255, 255, 255, 0.7)
           svg existe?  **false**

       > ***A sonda PULAVA todos os botoes sem `svg`*** — *que sao justamente os
       > das ferramentas, os que eu tinha acabado de pintar de branco 70%.*

       ***E o resultado foi o pior possivel:*** *a sonda disse "10 iguais de cinza"
       enquanto o `getComputedStyle(button)` dizia `rgba(255,255,255,0.7)`.*

       > ***"Medir o estado ERRADO e ler o numero como se fosse do certo"** — a
       > licao `#4` da minha lista, pela nona vez.*

       **A correcao:** *mede a cor do PROPRIO BOTAO.* *O `<svg>` herda por
       `currentColor`, entao a cor efetiva e a do botao — e ele sempre existe.*
       ======================================================================= */
    var cores = {};
    for (var k = 0; k < bt.length; k++) {
      var rb = bt[k].getBoundingClientRect();
      if (!rb.width || !rb.height || rb.height < 8) continue;
      // *A cor do BOTAO: e ele que carrega o `color`, e o `<svg>` so o herda.*
      var c = getComputedStyle(bt[k]).color;
      cores[c] = (cores[c] || 0) + 1;
    }
    s.push('AS CORES DOS ICONES: ' + Object.keys(cores).map(function (c) {
      return c + ' x' + cores[c];
    }).join('  |  '));

    /* --- o titulo e o artista --- */
    var t = document.querySelector('[data-testid="context-item-info-title"], #player-title, .player-copy strong');
    var a2 = document.querySelector('[data-testid="context-item-info-artist"], #player-artist, .player-copy span');
    if (t) { var ct = getComputedStyle(t);
      s.push('o TITULO ... "' + String(t.textContent).trim().slice(0, 22) + '"  ' +
        ct.fontSize + '  ' + ct.color + '  peso ' + ct.fontWeight); }
    if (a2) { var ca = getComputedStyle(a2);
      s.push('o ARTISTA .. "' + String(a2.textContent).trim().slice(0, 22) + '"  ' +
        ca.fontSize + '  ' + ca.color); }

    return s.join('\n');
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 240); }
})()
"""


def conectar(porta, rotulo, exige):
    """Conecta, e CONFERE que e o app certo antes de medir."""
    try:
        alvos = json.loads(urllib.request.urlopen(
            f"http://127.0.0.1:{porta}/json/list", timeout=8).read())
    except Exception as e:
        return None, f"  {rotulo}: ** a porta {porta} nao respondeu ({e})"
    paginas = [a for a in alvos if a.get("type") == "page"]
    if not paginas:
        return None, f"  {rotulo}: ** sem pagina na porta {porta}"
    # **a que casa com o esperado** - *e se nenhuma casar, eu DIGO*
    alvo = None
    for a in paginas:
        if exige in a.get("url", ""):
            alvo = a
            break
    if not alvo:
        urls = " | ".join(a.get("url", "")[:44] for a in paginas[:3])
        return None, (f"  {rotulo}: ** nenhuma pagina casa com {exige!r}\n"
                      f"      as paginas sao: {urls}")
    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    for _ in range(20):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.5)
    return c, None


def main():
    print("=" * 78)
    print("  A BARRA: O NOSSO E O SPOTIFY, LADO A LADO")
    print("=" * 78)
    print()

    # =====================================================================
    # A REFERENCIA - o Spotify
    # =====================================================================
    print("  === 1. A REFERENCIA (o Spotify, porta 9222) ===")
    c1, erro = conectar(9222, "Spotify", "spotify.com")
    if erro:
        print(erro)
    else:
        titulo = c1.ev("document.title")
        print(f"    quem respondeu: {str(titulo)[:56]!r}")
        for linha in str(c1.ev(MEDIR)).split("\n"):
            print(f"    {linha}")
        try:
            c1.ws.close()
        except Exception:
            pass
    print()

    # =====================================================================
    # O NOSSO
    # =====================================================================
    print("  === 2. O NOSSO (o Roquetify, porta 9333) ===")
    c2, erro = conectar(9333, "Roquetify", "41730")
    if erro:
        print(erro)
    else:
        titulo = c2.ev("document.title")
        print(f"    quem respondeu: {str(titulo)[:56]!r}")
        for linha in str(c2.ev(MEDIR)).split("\n"):
            print(f"    {linha}")
        try:
            c2.ws.close()
        except Exception:
            pass
    print()
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
