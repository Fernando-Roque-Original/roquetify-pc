"""AS GUIAS ESTRANGULADAS - v2, medindo o que IMPORTA.

O ERRO DA v1, e ele e a licao nº 4 deste goal
=============================================================================
**A v1 imprimia `ESTRANGULADOS: 18` na fila - e ela estava medindo a coisa
ERRADA.**

    SMALL   precisa=605   tem=283   "Ricardo Fort, Edwin Bonill"

> ***`scrollWidth > clientWidth` e a ASSINATURA DE UM `ellipsis` FUNCIONANDO.***
> *Um texto longo numa caixa estreita **deve** ser cortado, com reticencias.*

**E a v1 acertou por acidente na segunda acusacao:** *ela dizia*
`SEM min-width: 0: 18` - *e **essa** era a real.* *Agora ela da `0`, porque eu
corrigi.*

O QUE A v2 MEDE, e sao TRES coisas diferentes
=============================================================================
    1. **VAZA** - o texto passa da caixa e NAO ha `overflow: hidden`
       -> *isso e defeito: o texto invade o vizinho*

    2. **CORTA SEM RETICENCIAS** - ha `overflow: hidden`, mas falta
       `text-overflow: ellipsis` ou `white-space: nowrap`
       -> *o texto some no meio de uma palavra, sem aviso*

    3. **`min-width: auto` NUM ITEM DE GRID/FLEX** com conteudo maior que a caixa
       -> *a licao nº 1: o item nao encolhe, e o `ellipsis` nunca acontece*
       ***ESTA e a que o operador chamou de "estrangulada".***

**A PROVA NEGATIVA:** *para cada caso ela imprime as QUATRO propriedades da
receita* - `min-width`, `overflow`, `text-overflow`, `white-space`.
*Nao ha adjetivo: ha quatro valores.*

E ELA RECARREGA ANTES DE MEDIR
=============================================================================
*A pagina de pe carrega o CSS de antes, e ja me enganou.*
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
# OS DIALOGOS DO APP - com os ids REAIS, lidos do index.html
# ===========================================================================
DIALOGOS = [
    ("A IMPORTAR PLAYLIST", "playlist-import-dialog", "playlist-import-open"),
    ("A GALERIA DE VISUAIS", "galeria-dialog", "galeria-abrir"),
    ("O RENOMEAR PLAYLIST", "playlist-rename-dialog", None),
    ("A FONTE", "source-dialog", None),
    ("A FILA", "queue-panel", "queue-toggle"),
    ("O EQUALIZADOR", "eq-panel", "eq-toggle"),
    ("A LETRA", "lyrics-panel", "lyrics-toggle"),
    ("A VITRINE", "vitrine", "vitrine-toggle"),
]

MEDIR = r"""
(function (id) {
  try {
    var painel = document.getElementById(id);
    if (!painel) return 'AUSENTE';
    var rp = painel.getBoundingClientRect();
    var cp = getComputedStyle(painel);
    var visivel = rp.width > 0 && rp.height > 0 && cp.display !== 'none' && cp.visibility !== 'hidden';
    if (!visivel) return 'FECHADO';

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

    var vaza = [], semReticencias = [], naoEncolhe = [];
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
      var passa = e.scrollWidth > e.clientWidth + 2;
      if (!passa) continue;

      var r = e.getBoundingClientRect();
      var linha = nome(e) +
        '  precisa=' + e.scrollWidth + ' tem=' + e.clientWidth +
        '  "' + txt.slice(0, 24) + '"' +
        '  [min-width=' + c.minWidth + ' overflow=' + c.overflowX +
        ' text-overflow=' + c.textOverflow + ' white-space=' + c.whiteSpace + ']';

      /* --- 1. VAZA: passa e nao esconde --- */
      if (c.overflowX === 'visible') { vaza.push(linha); continue; }

      /* --- 2. CORTA SEM RETICENCIAS --- */
      if (c.textOverflow !== 'ellipsis' || c.whiteSpace !== 'nowrap') {
        semReticencias.push(linha);
      }

      /* --- 3. E NAO ENCOLHE: item de grid/flex com min-width auto --- */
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

    var s = [];
    s.push('  o painel: ' + Math.round(rp.width) + 'x' + Math.round(rp.height) +
      '  display=' + cp.display + '  overflow=' + cp.overflow);
    s.push('  (1) VAZA DA CAIXA (sem overflow) ......... ' + vaza.length);
    for (var a = 0; a < Math.min(6, vaza.length); a++) s.push('      ' + vaza[a]);
    s.push('  (2) CORTA SEM RETICENCIAS ................ ' + semReticencias.length);
    for (var b = 0; b < Math.min(6, semReticencias.length); b++) s.push('      ' + semReticencias[b]);
    s.push('  (3) *** NAO ENCOLHE (min-width: auto) ***  ' + naoEncolhe.length +
      (naoEncolhe.length ? '   <<< ISTO e o "estrangulado"' : ''));
    for (var d = 0; d < Math.min(8, naoEncolhe.length); d++) s.push('      ' + naoEncolhe[d]);
    return s.join('\n');
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 200); }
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
    print("  AS GUIAS ESTRANGULADAS — v2: vaza, corta sem reticencias, ou nao encolhe")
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

    # **fecha tudo antes de comecar**
    c.ev("""(function(){
      ['vitrine','queue-panel','lyrics-panel','eq-panel','galeria-dialog',
       'playlist-import-dialog','playlist-rename-dialog','source-dialog'].forEach(function(x){
        var e = document.getElementById(x);
        if (e) { if (e.tagName === 'DIALOG') { try { e.close(); } catch (err) {} } e.hidden = true; }
      });
      return 1; })()""")
    time.sleep(1.5)

    for nome, id_painel, botao in DIALOGOS:
        print(f"  ===== {nome}  ({id_painel}) =====")
        if botao:
            c.ev(f"(function(){{var b=document.getElementById('{botao}'); if(b) b.click(); return 1;}})()")
            time.sleep(2)
        medida = c.ev(f"({MEDIR})('{id_painel}')")
        if medida == "FECHADO" and botao:
            c.ev(f"(function(){{var b=document.getElementById('{botao}'); if(b) b.click(); return 1;}})()")
            time.sleep(2)
            medida = c.ev(f"({MEDIR})('{id_painel}')")
        for linha in str(medida).split("\n"):
            print(f"  {linha}")
        print()
        # **fecha o painel para o proximo nao medir junto**
        c.ev(f"""(function(){{
          var e = document.getElementById('{id_painel}');
          if (e) {{ if (e.tagName === 'DIALOG') {{ try {{ e.close(); }} catch (err) {{}} }} e.hidden = true; }}
          ['vitrine','queue-panel','lyrics-panel','eq-panel'].forEach(function(x){{
            var f = document.getElementById(x); if (f && x !== '{id_painel}') f.hidden = true; }});
          return 1; }})()""")
        time.sleep(1)

    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
