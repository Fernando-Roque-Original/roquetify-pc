"""AS GUIAS ESTRANGULADAS - v3: os DIALOGOS NATIVOS, abertos de verdade.

O ERRO DA v2
=============================================================================
**A v2 deu `FECHADO` nos quatro `<dialog>`** - *porque ela punha `hidden = true`,
e um `<dialog>` **tem o proprio estado**: o atributo `open`.*

    <dialog id="playlist-import-dialog" class="source-dialog import-dialog" ...>

***E o certo e `showModal()` - que e o que o app faz:***

    qol-ui.mjs:451   byId('playlist-import-open').addEventListener('click', () => openImport());
    qol-ui.mjs:449   if (!dialog.open) dialog.showModal(); input.focus();

**Entao a v3 CLICA no botao de verdade, e confere que abriu.**

E ela REMEDE as tres coisas que importam
=============================================================================
    (1) VAZA DA CAIXA ........ `overflow: visible` com texto passando
    (2) CORTA SEM RETICENCIAS  `overflow: hidden` sem `ellipsis`/`nowrap`
    (3) *** NAO ENCOLHE ***    `min-width: auto` num item de grid/flex
        -> **ESTA e o "estrangulado" que o operador nomeou**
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

# **o botao REAL que abre cada dialogo** - *lido do `qol-ui.mjs` e do `app.js`*
DIALOGOS = [
    ("A IMPORTAR PLAYLIST", "playlist-import-dialog", "playlist-import-open"),
    ("A GALERIA DE VISUAIS", "galeria-dialog", "galeria-abrir"),
    ("O RENOMEAR PLAYLIST", "playlist-rename-dialog", None),
    ("A FONTE", "source-dialog", None),
    ("A FILA", "queue-panel", "queue-toggle"),
    ("O EQUALIZADOR", "eq-panel", "eq-toggle"),
    ("A LETRA", "lyrics-panel", "lyrics-toggle"),
]

MEDIR = r"""
(function (id) {
  try {
    var painel = document.getElementById(id);
    if (!painel) return 'AUSENTE';
    var rp = painel.getBoundingClientRect();
    var cp = getComputedStyle(painel);
    var aberto = painel.tagName === 'DIALOG' ? painel.open : !painel.hidden;
    var visivel = rp.width > 0 && rp.height > 0 && cp.display !== 'none';
    if (!aberto || !visivel) return 'FECHADO (open=' + aberto + ' ' +
      Math.round(rp.width) + 'x' + Math.round(rp.height) + ')';

    function nome(e) {
      if (e.id) return '#' + e.id;
      var c = typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '';
      return c ? '.' + c : e.tagName.toLowerCase();
    }
    function vis(e) {
      var r = e.getBoundingClientRect();
      var c = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden';
    }

    var vaza = [], semRet = [], naoEncolhe = [];
    var todos = painel.querySelectorAll('*');
    for (var i = 0; i < todos.length; i++) {
      var e = todos[i];
      if (!vis(e)) continue;
      var txt = '';
      for (var k = 0; k < e.childNodes.length; k++) {
        if (e.childNodes[k].nodeType === 3) txt += e.childNodes[k].textContent;
      }
      txt = txt.trim();
      if (txt.length < 3) continue;

      var c = getComputedStyle(e);
      if (!(e.scrollWidth > e.clientWidth + 2)) continue;

      var linha = nome(e) + '  precisa=' + e.scrollWidth + ' tem=' + e.clientWidth +
        '  "' + txt.slice(0, 26) + '"' +
        '  [min-width=' + c.minWidth + ' overflow=' + c.overflowX +
        ' ellipsis=' + c.textOverflow + ' ws=' + c.whiteSpace + ']';

      if (c.overflowX === 'visible') { vaza.push(linha); continue; }
      if (c.textOverflow !== 'ellipsis' || c.whiteSpace !== 'nowrap') semRet.push(linha);

      var pai = e.parentElement;
      if (pai) {
        var cpai = getComputedStyle(pai);
        if ((cpai.display.indexOf('grid') >= 0 || cpai.display.indexOf('flex') >= 0) &&
            c.minWidth === 'auto') {
          naoEncolhe.push(nome(e) + '  min-width=auto  pai=' + cpai.display +
            '  precisa=' + e.scrollWidth + ' tem=' + e.clientWidth);
        }
      }
    }

    /* **e o painel em si: ele vaza do seu conteudo?** */
    var s = [];
    s.push('  o painel: ' + Math.round(rp.width) + 'x' + Math.round(rp.height) +
      '  em(' + Math.round(rp.x) + ',' + Math.round(rp.y) + ')' +
      '  display=' + cp.display + '  overflow=' + cp.overflow +
      '  padding=' + cp.padding);
    s.push('  (1) VAZA DA CAIXA (sem overflow) ......... ' + vaza.length);
    for (var a = 0; a < Math.min(6, vaza.length); a++) s.push('      ' + vaza[a]);
    s.push('  (2) CORTA SEM RETICENCIAS ................ ' + semRet.length);
    for (var b = 0; b < Math.min(6, semRet.length); b++) s.push('      ' + semRet[b]);
    s.push('  (3) *** NAO ENCOLHE (min-width: auto) ***  ' + naoEncolhe.length +
      (naoEncolhe.length ? '   <<< ISTO e o "estrangulado"' : ''));
    for (var d = 0; d < Math.min(8, naoEncolhe.length); d++) s.push('      ' + naoEncolhe[d]);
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


FECHAR = """(function(){
  ['playlist-import-dialog','galeria-dialog','playlist-rename-dialog',
   'source-dialog','recording-dialog','playlist-merge-dialog'].forEach(function(x){
    var e = document.getElementById(x);
    if (e && e.tagName === 'DIALOG' && e.open) { try { e.close(); } catch (err) {} }
  });
  ['vitrine','queue-panel','lyrics-panel','eq-panel'].forEach(function(x){
    var f = document.getElementById(x); if (f) f.hidden = true; });
  return 1; })()"""


def main():
    print("=" * 78)
    print("  AS GUIAS ESTRANGULADAS — v3: os dialogos NATIVOS, abertos pelo botao real")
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
    print("  instrumento ok (e a pagina e a de agora)")
    print()

    for nome, id_painel, botao in DIALOGOS:
        print(f"  ===== {nome}  ({id_painel}) =====")
        c.ev(FECHAR)
        time.sleep(0.8)
        if botao:
            # **clica, e CONFERE que abriu** - *a licao de medir o estado certo*
            r = c.ev(f"""(function(){{
              var b = document.getElementById('{botao}');
              if (!b) return 'SEM BOTAO {botao}';
              b.click();
              return 'cliquei em {botao}'; }})()""")
            if str(r).startswith("SEM"):
                print(f"    ** {r}")
            time.sleep(2.5)
            estado = c.ev(f"""(function(){{
              var e = document.getElementById('{id_painel}');
              if (!e) return 'ausente';
              return (e.tagName === 'DIALOG' ? ('open=' + e.open) : ('hidden=' + e.hidden)); }})()""")
            print(f"    (o botao: {botao} -> {estado})")
        medida = c.ev(f"({MEDIR})('{id_painel}')")
        for linha in str(medida).split("\n"):
            print(f"  {linha}")
        print()

    c.ev(FECHAR)
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
