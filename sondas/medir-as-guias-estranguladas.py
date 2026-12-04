"""AS GUIAS ESTRANGULADAS - todos os nossos dialogos, medidos.

O QUE O OPERADOR DISSE
=============================================================================
    "tambem tem as melhorias nas letras estranguladas nas guias que foram
     criadas por nos tipo a de importar playlist la tao estranguladas,
     coloque isso como correçao"

**"Guias" = os dialogos.** *E ele nomeou um: a de **importar playlist**.*
*E disse que sao "as que foram criadas por NOS" - ou seja, os NOSSOS paineis,
e nao os do sistema.*

O QUE ESTA SONDA MEDE, em cada dialogo
=============================================================================
    1. **o texto ESTRANGULADO**: um elemento cuja largura e MENOR que o texto
       que ele contem - `scrollWidth > clientWidth`, ou altura de mais
    2. **o `padding` do painel** - *um painel com padding grande espreme o
       conteudo*
    3. **a largura de cada filho** contra a do painel
    4. **e o `min-width`** de cada item de grid/flex - *a licao nº 1 do dia*

**A PROVA NEGATIVA:** *para cada elemento ela imprime o `scrollWidth` E o
`clientWidth`.* *"Estranho" e um adjetivo; **um numero a mais e um fato**.*

    scrollWidth 480  clientWidth 200   ->  o texto precisa de 480 e tem 200
"""

import io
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

# ===========================================================================
# OS DIALOGOS DO APP - todos os que NOS criamos
# ===========================================================================
# MEDIDO em 22/10/2026: TRES destas guias davam **AUSENTE**, e o defeito era
# DESTA SONDA — os `id` estavam inventados.
#
#     o que a sonda procurava   |  o `id` de verdade (do index.html)
#     --------------------------|--------------------------------------
#     import-playlist           |  **playlist-import-dialog**
#     preferences               |  **nao existe** (e o `#appearance-*` no painel)
#     galeria                   |  **galeria-dialog**
#
# > ***"Uma sonda que diz `AUSENTE` em tres guias nao mediu nada delas"*** —
# > *e eu quase registrei "as guias do operador estao ausentes".*
#
# ***Os `id` abaixo vieram do `index.html`, e nao da minha memoria.***
# ===========================================================================
DIALOGOS = [
    ("A importar playlist", "playlist-import-dialog", "playlist-import-open"),
    ("A galeria de visuais", "galeria-dialog", "galeria-abrir"),
    ("A renomear playlist", "playlist-rename-dialog", None),
    ("A juntar playlists", "playlist-merge-dialog", None),
    ("A gravacao", "recording-dialog", None),
    ("A fonte", "source-dialog", None),
    ("Mais ferramentas", "tools-panel", "tools-toggle"),
    ("A letra", "lyrics-panel", "lyrics-toggle"),
    ("A fila", "queue-panel", "queue-toggle"),
    ("O equalizador", "eq-panel", "eq-toggle"),
    ("A vitrine", "vitrine", "vitrine-toggle"),
]

MEDIR = r"""
(function () {
  function visivel(e) {
    if (!e) return false;
    var r = e.getBoundingClientRect();
    var c = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden';
  }
  return function (id) {
    try {
      var painel = document.getElementById(id)
        || document.querySelector('[id$="' + id + '"]')
        || document.querySelector('.' + id);
      if (!painel) return 'AUSENTE';
      if (!visivel(painel)) return 'FECHADO';

      var s = [];
      var rp = painel.getBoundingClientRect();
      var cp = getComputedStyle(painel);
      s.push('  o painel: ' + Math.round(rp.width) + 'x' + Math.round(rp.height) +
        '  em(' + Math.round(rp.x) + ',' + Math.round(rp.y) + ')');
      s.push('  padding=' + cp.padding + '  overflow=' + cp.overflow +
        '  display=' + cp.display);

      /* **1. O TEXTO ESTRANGULADO - o que a sonda procura** */
      var apertados = [];
      var todos = painel.querySelectorAll('*');
      for (var i = 0; i < todos.length; i++) {
        var e = todos[i];
        if (!visivel(e)) continue;
        var c = getComputedStyle(e);
        /* **so quem tem texto proprio** */
        var txt = '';
        for (var k = 0; k < e.childNodes.length; k++) {
          if (e.childNodes[k].nodeType === 3) txt += e.childNodes[k].textContent;
        }
        txt = txt.trim();
        if (txt.length < 3) continue;
        var eixo = null, precisa = 0, tem = 0;
        if (e.scrollWidth > e.clientWidth + 2) {
          eixo = 'largura'; precisa = e.scrollWidth; tem = e.clientWidth;
        } else if (e.scrollHeight > e.clientHeight + 2 && c.overflowY !== 'auto' && c.overflowY !== 'scroll') {
          eixo = 'altura'; precisa = e.scrollHeight; tem = e.clientHeight;
        }
        if (eixo) {
          var r = e.getBoundingClientRect();
          apertados.push((e.id ? '#' + e.id : (e.className ? '.' + String(e.className).trim().split(/\s+/)[0] : e.tagName)) +
            '  ' + eixo + ' precisa=' + precisa + ' tem=' + tem +
            '  caixa=' + Math.round(r.width) + 'x' + Math.round(r.height) +
            '  "' + txt.slice(0, 26) + '"');
        }
      }
      s.push('  ESTRANGULADOS: ' + apertados.length);
      for (var j = 0; j < Math.min(8, apertados.length); j++) {
        s.push('    ' + apertados[j]);
      }

      /* **2. E O `min-width` FALTANDO** - a licao nº 1 */
      var semMin = [];
      var filhos = painel.querySelectorAll('*');
      for (var m = 0; m < filhos.length; m++) {
        var f = filhos[m];
        if (!visivel(f)) continue;
        var cf = getComputedStyle(f);
        var pai = f.parentElement;
        if (!pai) continue;
        var cpai = getComputedStyle(pai);
        var emGridOuFlex = (cpai.display.indexOf('grid') >= 0 || cpai.display.indexOf('flex') >= 0);
        if (!emGridOuFlex) continue;
        /* **um item de grid/flex com `min-width: auto` e conteudo largo** */
        if (cf.minWidth === 'auto' && f.scrollWidth > f.clientWidth + 2) {
          semMin.push((f.id ? '#' + f.id : (f.className ? '.' + String(f.className).trim().split(/\s+/)[0] : f.tagName)) +
            '  min-width=auto  filho-de=' + cpai.display +
            '  conteudo=' + f.scrollWidth + '  caixa=' + f.clientWidth);
        }
      }
      s.push('  SEM `min-width: 0` (item de grid/flex que nao encolhe): ' + semMin.length);
      for (var n = 0; n < Math.min(6, semMin.length); n++) {
        s.push('    ' + semMin[n]);
      }

      /* **3. E AS LARGURAS DOS FILHOS DIRETOS** */
      var larg = [];
      for (var q = 0; q < painel.children.length; q++) {
        var ch = painel.children[q];
        var rch = ch.getBoundingClientRect();
        if (!rch.width && !rch.height) continue;
        larg.push((ch.id ? '#' + ch.id : (ch.className ? '.' + String(ch.className).trim().split(/\s+/)[0] : ch.tagName)) +
          '=' + Math.round(rch.width));
      }
      s.push('  filhos diretos (largura): ' + larg.join('  '));

      return s.join('\n');
    } catch (e) { return 'ERRO: ' + String(e).slice(0, 200); }
  };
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

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            return "** " + str(ex.get("text") or "")[:200]
        return (res.get("result") or {}).get("value")


def main():
    print("=" * 78)
    print("  AS GUIAS ESTRANGULADAS — todos os nossos dialogos, medidos")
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
    # **recarrega: o HTML de pe pode ser o de antes**
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.8)
    time.sleep(3)
    print("  instrumento ok (e a pagina e a de agora)")
    print()

    # **quais dialogos existem no HTML?**
    print("  --- os dialogos que existem (por id) ---")
    ids = c.ev("""(function(){
      var out = [];
      var todos = document.querySelectorAll('[id]');
      for (var i = 0; i < todos.length; i++) {
        var id = todos[i].id;
        if (/panel|dialog|galeria|import|prefer|vitrine|modal|sheet/i.test(id)) out.push(id);
      }
      return out.join(', ');
    })()""")
    print(f"    {ids}")
    print()

    for nome, id_ou_classe, botao in DIALOGOS:
        print(f"  ===== {nome} ({id_ou_classe}) =====")
        # **abre pelo botao, se houver**
        if botao:
            c.ev(f"""(function(){{
              // fecha tudo antes
              ['vitrine','queue-panel','lyrics-panel','eq-panel'].forEach(function(x){{
                var e = document.getElementById(x); if (e) e.hidden = true; }});
              var b = document.getElementById('{botao}');
              if (b) b.click();
              return 1; }})()""")
            time.sleep(2)
        medida = c.ev(f"({MEDIR})('{id_ou_classe}')")
        if medida == "FECHADO" and botao:
            # **tenta abrir de novo, e confere**
            c.ev(f"(function(){{var b=document.getElementById('{botao}'); if(b) b.click(); return 1;}})()")
            time.sleep(2)
            medida = c.ev(f"({MEDIR})('{id_ou_classe}')")
        for linha in str(medida).split("\n"):
            print(f"  {linha}")
        print()

    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
