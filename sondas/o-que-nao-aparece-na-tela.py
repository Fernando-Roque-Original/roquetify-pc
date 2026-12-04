"""O QUE EXISTE NO HTML E NAO APARECE NA TELA.

A LACUNA QUE O PRINT REVELOU
=============================================================================
**A `auditar-os-icones.py` mede os botoes **visiveis**, e pergunta:**

    "dos que aparecem, quantos estao quebrados?"       ->  hoje: ** 0 **

**E ela NAO pergunta:**

    "quantos botoes existem no HTML e NAO aparecem?"   <<< **A PERGUNTA QUE FALTAVA**

**MEDIDO em 22/10/2026, e o print `a-fila-DOS-x-em-svg.png` mostrou:**

    o painel da fila tem, no cabecalho: "Proximas / Fila" e DOIS botoes a direita
    -> mas NENHUM deles e o `#queue-close`, que eu acabei de virar `svg`

> ***O `#queue-close` existe no HTML, tem `svg`, e **nao esta visivel**.***

**E e o MESMO padrao do `#vitrine-toggle` que media `0x0`** - *o defeito (b) da
Fase 2 do goal.*

O QUE ESTA SONDA MEDE
=============================================================================
    1. **todos os `<button>` do HTML** e o `rect` de cada um
    2. **os que medem `0x0`** ............... *existem e nao ocupam espaco*
    3. **os que estao `display: none`** ..... *o proprio ou um ancestral*
    4. **os `visibility: hidden`** .......... *ocupam espaco e nao se veem*
    5. **os `opacity: 0`** .................. *estao la, e nao se veem*
    6. **os cobertos** ...................... *`elementFromPoint` da o que esta POR CIMA*

**A PROVA NEGATIVA:** *para cada um ela imprime o `rect`, o `display` e o
`elementFromPoint` do centro.* *"Nao aparece" e adjetivo; **`0x0` e um fato**.*

> ***E ela fecha os paineis e abre o que precisa, porque "fechado" nao e
> "quebrado".***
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
    function nome(e) {
      if (e.id) return '#' + e.id;
      var c = typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '';
      return c ? '.' + c : e.tagName.toLowerCase();
    }
    /* **o rotulo legivel**: aria-label, title, ou o texto */
    function rotulo(e) {
      var a = e.getAttribute('aria-label') || e.getAttribute('title') || (e.textContent || '').trim();
      return a.slice(0, 34);
    }
    /* **por que nao aparece** - sobe a arvore procurando o culpado */
    function porque(e) {
      var n = e, culpado = null;
      while (n && n.nodeType === 1) {
        var c = getComputedStyle(n);
        if (c.display === 'none') { culpado = nome(n) + ' display:none'; break; }
        if (c.visibility === 'hidden') { culpado = nome(n) + ' visibility:hidden'; break; }
        if (parseFloat(c.opacity) === 0) { culpado = nome(n) + ' opacity:0'; break; }
        n = n.parentElement;
      }
      if (culpado) return culpado;
      var r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return 'MEDE 0x0';
      return null;
    }

    var botoes = document.querySelectorAll('button[id]');
    var invisiveis = [], cobertos = [];
    for (var i = 0; i < botoes.length; i++) {
      var b = botoes[i];
      var r = b.getBoundingClientRect();
      var c = getComputedStyle(b);
      var motivo = porque(b);
      if (motivo) {
        invisiveis.push({ id: nome(b), rot: rotulo(b), motivo: motivo,
          w: Math.round(r.width), h: Math.round(r.height),
          hidden: b.hasAttribute('hidden') ? 'hidden' : '' });
        continue;
      }
      /* **e ele esta COBERTO?** - o `elementFromPoint` do centro */
      var x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) {
        invisiveis.push({ id: nome(b), rot: rotulo(b), motivo: 'FORA DA JANELA',
          w: Math.round(r.width), h: Math.round(r.height), hidden: '' });
        continue;
      }
      var topo = document.elementFromPoint(x, y);
      if (topo && topo !== b && !b.contains(topo) && !topo.contains(b)) {
        cobertos.push({ id: nome(b), rot: rotulo(b), por: nome(topo),
          w: Math.round(r.width), h: Math.round(r.height) });
      }
    }

    var s = [];
    s.push('  total de <button id=...> no HTML: ' + botoes.length);
    s.push('');
    s.push('  *** 1. EXISTEM E NAO APARECEM *** ' + invisiveis.length);
    for (var k = 0; k < invisiveis.length; k++) {
      var o = invisiveis[k];
      s.push('    ' + (o.id + '                             ').slice(0, 30) +
        o.motivo.padEnd(26) + ' ' + o.w + 'x' + o.h +
        '  "' + o.rot + '"');
    }
    s.push('');
    s.push('  *** 2. APARECEM, MAS TEM ALGO POR CIMA *** ' + cobertos.length);
    for (var m = 0; m < Math.min(12, cobertos.length); m++) {
      var q = cobertos[m];
      s.push('    ' + (q.id + '                             ').slice(0, 30) +
        'coberto por ' + (q.por + '                      ').slice(0, 22) +
        ' ' + q.w + 'x' + q.h + '  "' + q.rot + '"');
    }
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


FECHAR_TUDO = """(function(){
  ['playlist-import-dialog','galeria-dialog','playlist-rename-dialog','source-dialog',
   'recording-dialog','playlist-merge-dialog'].forEach(function(x){
    var e = document.getElementById(x);
    if (e && e.tagName === 'DIALOG' && e.open) { try { e.close(); } catch (err) {} } });
  ['vitrine','queue-panel','lyrics-panel','eq-panel'].forEach(function(x){
    var f = document.getElementById(x); if (f) f.hidden = true; });
  return 1; })()"""

# **e o que abrir antes de medir, porque "fechado" nao e "quebrado"**
CENARIOS = [
    ("A base (sem painel aberto)", []),
    ("Com a FILA aberta", ["queue-toggle"]),
    ("Com o EQUALIZADOR aberto", ["eq-toggle"]),
    ("Com a LETRA aberta", ["lyrics-toggle"]),
    ("Com a VITRINE aberta", ["vitrine-toggle"]),
]


def main():
    print("=" * 78)
    print("  O QUE EXISTE NO HTML E NAO APARECE NA TELA")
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
        time.sleep(1)
        if c.ev("1+1") == 2:
            break
    time.sleep(4)
    print(f"  quem respondeu: {str(c.ev('document.title'))[:44]!r}")
    print()

    for nome, abrir in CENARIOS:
        print(f"  ===== {nome} =====")
        c.ev(FECHAR_TUDO)
        time.sleep(1)
        for botao in abrir:
            c.ev(f"(function(){{var b=document.getElementById('{botao}'); if(b) b.click(); return 1;}})()")
            time.sleep(2)
        for linha in str(c.ev(MEDIR)).split("\n"):
            print(linha)
        print()

    c.ev(FECHAR_TUDO)
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
