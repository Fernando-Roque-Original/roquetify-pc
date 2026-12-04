"""A BARRA DO SPOTIFY, MEDIDA - o numero que faltava.

A PORTA 9222 ESTA ABERTA NO SPOTIFY
=============================================================================
    porta ** 9222 **  pid=22368     <<< o Spotify rodando com CDP
    e a janela: em(0,0)  1920x1020

> ***Eu tenho o instrumento, e ele esta apontado para a REFERENCIA.***

O QUE EU VOU EXTRAIR, e sao os quatro numeros que o operador cobrou
=============================================================================
    "no spotify original as coisas sao visiveis, o do nosso: desalinhado,
     texto solto, icones invisiveis, botoes que n sei pra que servem"

    1. a COR de cada icone da barra dele     -> comparar com o nosso `rgb(179,179,179)`
    2. o TAMANHO de cada alvo                -> comparar com os nossos `44x44`/`27x27`
    3. o ESPACAMENTO entre eles              -> comparar com o nosso `gap: 4px 6px`
    4. a ALTURA da barra                     -> comparar com os nossos `92px` em QUATRO linhas

**A PROVA NEGATIVA:** *ela imprime o `contraste` calculado de cada icone.*
*Um icone "invisivel" tem contraste baixo - e o numero diz se o problema e a COR
ou o TAMANHO.*

E ELA NAO CONFUNDE OS DOIS APPS
=============================================================================
**Ela conecta na `9222` (o Spotify) e imprime `o titulo da pagina`** - *para eu
nao medir o app errado e chamar de referencia.*
*E a licao numero 4 deste goal, aplicada ao instrumento.*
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

# **9222 = o Spotify. 9333 = o Roquetify. Nao confundir.**
CDP_SPOTIFY = "http://127.0.0.1:9222"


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
        while time.time() - t0 < 25:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.05)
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
            return "** " + " | ".join(p for p in partes if p)[:250]
        return (res.get("result") or {}).get("value")


# ===========================================================================
# A MEDICAO DA BARRA - e ela tenta os dois caminhos
# ===========================================================================
BARRA = r"""
(function () {
  try {
    function lum(cor) {
      var m = String(cor).match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
      if (!m) return null;
      var c = [1, 2, 3].map(function (i) {
        var v = Number(m[i]) / 255;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
    }
    function contraste(a, b) {
      var la = lum(a), lb = lum(b);
      if (la === null || lb === null) return null;
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }
    function fundoDe(el) {
      var n = el;
      for (var i = 0; i < 12 && n; i++) {
        var c = getComputedStyle(n).backgroundColor;
        if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
        n = n.parentElement;
      }
      return 'rgb(0,0,0)';
    }

    var s = [];
    s.push('A PAGINA: ' + document.title + '   URL: ' + location.href.slice(0, 60));

    /* **1. ACHAR A BARRA** - o Spotify chama de "now playing bar" */
    var cands = [
      '[data-testid="now-playing-bar"]',
      '.Root__now-playing-bar',
      'footer',
      '[class*="now-playing-bar"]'
    ];
    var barra = null;
    for (var i = 0; i < cands.length; i++) {
      var e = document.querySelector(cands[i]);
      if (e && e.getBoundingClientRect().height > 40) { barra = e; s.push('A BARRA: ' + cands[i]); break; }
    }
    if (!barra) {
      s.push('** NAO ACHEI A BARRA com os seletores conhecidos.');
      var fs = document.querySelectorAll('footer, [class*="playback"], [class*="now-playing"]');
      for (var j = 0; j < fs.length && j < 8; j++) {
        var bf = fs[j].getBoundingClientRect();
        s.push('     candidato: ' + fs[j].tagName + '.' + String(fs[j].className).slice(0, 50) +
          '  ' + Math.round(bf.width) + 'x' + Math.round(bf.height));
      }
      return s.join('\n');
    }
    var bb = barra.getBoundingClientRect();
    var cb = getComputedStyle(barra);
    s.push('  caixa=' + Math.round(bb.width) + 'x' + Math.round(bb.height) +
      '  em(' + Math.round(bb.x) + ',' + Math.round(bb.y) + ')');
    s.push('  display=' + cb.display + '  background=' + cb.backgroundColor +
      '  padding=' + cb.padding + '  gap=' + cb.columnGap);
    s.push('');

    /* **2. OS BOTOES** - com a cor e o tamanho */
    var botoes = barra.querySelectorAll('button');
    s.push('OS BOTOES DA BARRA: ' + botoes.length);
    var visiveis = 0;
    for (var k = 0; k < botoes.length; k++) {
      var b = botoes[k];
      var r = b.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      var c = getComputedStyle(b);
      var svg = b.querySelector('svg');
      var cor = svg ? getComputedStyle(svg).color : c.color;
      var fundo = fundoDe(b);
      var ct = contraste(cor, fundo);
      visiveis++;
      var rotulo = b.getAttribute('aria-label') || b.getAttribute('title') || '';
      s.push('  ' + String(b.getAttribute('data-testid') || b.className).slice(0, 34).padEnd(34) +
        ' ' + Math.round(r.width) + 'x' + Math.round(r.height) +
        '  em(' + Math.round(r.x) + ',' + Math.round(r.y) + ')' +
        '  cor=' + cor +
        (ct === null ? '' : '  contraste=' + ct.toFixed(1) + ':1') +
        (rotulo ? '  "' + rotulo.slice(0, 22) + '"' : ''));
    }
    s.push('  visiveis: ' + visiveis);
    s.push('');

    /* **3. O ESPACAMENTO** - o `gap` do container dos botoes */
    var paiDosBotoes = botoes.length ? botoes[0].parentElement : null;
    if (paiDosBotoes) {
      var cp = getComputedStyle(paiDosBotoes);
      var bp = paiDosBotoes.getBoundingClientRect();
      s.push('O CONTAINER DOS BOTOES:');
      s.push('  ' + Math.round(bp.width) + 'x' + Math.round(bp.height) +
        '  display=' + cp.display + '  gap=' + cp.rowGap + ' ' + cp.columnGap +
        '  align-items=' + cp.alignItems);
      /* **e a distancia REAL entre dois botoes vizinhos** */
      if (botoes.length >= 3) {
        var b1 = botoes[1].getBoundingClientRect();
        var b2 = botoes[2].getBoundingClientRect();
        s.push('  a distancia REAL entre o 1o e o 2o botao: ' +
          Math.round(b2.x - (b1.x + b1.width)) + 'px');
      }
    }
    s.push('');

    /* **4. E A COR DO TEXTO** - o titulo e o artista */
    var titulo = barra.querySelector('[data-testid="context-item-info-title"], [class*="Title"], a[href*="/track"]');
    if (titulo) {
      var ct2 = getComputedStyle(titulo);
      var rt = titulo.getBoundingClientRect();
      s.push('O TITULO: "' + String(titulo.textContent).trim().slice(0, 26) + '"' +
        '  cor=' + ct2.color + '  font-size=' + ct2.fontSize +
        '  font-weight=' + ct2.fontWeight + '  ' + Math.round(rt.width) + 'x' + Math.round(rt.height));
    }
    var link = barra.querySelectorAll('a[href*="/artist"], [class*="Artist"], [class*="subtitle"]');
    if (link.length) {
      var cl = getComputedStyle(link[0]);
      s.push('O ARTISTA: "' + String(link[0].textContent).trim().slice(0, 26) + '"' +
        '  cor=' + cl.color + '  font-size=' + cl.fontSize);
    }

    return s.join('\n');
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 300); }
})()
"""


def main():
    print("=" * 78)
    print("  A BARRA DO SPOTIFY, MEDIDA — na porta 9222")
    print("=" * 78)
    print()

    try:
        alvos = json.loads(urllib.request.urlopen(f"{CDP_SPOTIFY}/json/list", timeout=8).read())
    except Exception as e:
        print(f"  ** nao consegui falar com a 9222: {e}")
        return 1

    print(f"  alvos na 9222: {len(alvos)}")
    for a in alvos[:8]:
        print(f"    [{a.get('type')}] {a.get('title','')[:40]!r}  {a.get('url','')[:56]}")

    alvo = next((a for a in alvos if a.get("type") == "page" and a.get("url", "").startswith("https://open.spotify.com")), None)
    if not alvo:
        alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9222")
        return 1
    print()
    print(f"  >>> vou medir: {alvo.get('url','')[:70]}")
    print()

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    for _ in range(20):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    print("  instrumento ok")
    print()

    for linha in str(c.ev(BARRA)).split("\n"):
        print(f"  {linha}")
    print()
    print("=" * 78)
    try:
        c.ws.close()
    except Exception:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
