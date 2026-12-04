"""O DIALOGO DE IMPORTAR: quem e MAIS LARGO que o painel.

O QUE O PRINT REVELOU, e as minhas tres medicoes nao
=============================================================================
**A sonda v3 mediu, no dialogo de importar:**

    (1) VAZA DA CAIXA ......... 0
    (2) CORTA SEM RETICENCIAS . 0
    (3) NAO ENCOLHE ........... 0

**E o PRINT mostra:**

    - uma barra de rolagem **HORIZONTAL** dentro do dialogo
    - "Cancelar leitura" **cortado** pela borda direita
    - e o conteudo **cortado** no meio

> ***TRES ZEROS, E O DEFEITO ESTAVA NA TELA.***

POR QUE AS TRES DERAM ZERO
=============================================================================
**Porque as tres mediam o elemento CONTRA SI MESMO:**

    e.scrollWidth > e.clientWidth      <<< o texto apertado dentro da SUA caixa

**E o defeito real e um filho mais largo que o PAI:**

    filho.getBoundingClientRect().width > painel.clientWidth

***A sonda perguntava "este texto cabe na sua caixa?" - e a resposta era sim.***
***A pergunta certa e "este filho cabe no painel?" - e a resposta e nao.***

E E A LICAO Nº 2 DO GOAL, pela oitava vez
=============================================================================
> *"Medir a RELACAO entre as coisas, nao cada peca."*

**A PROVA NEGATIVA:** *para cada elemento ela imprime a **largura dele**, a
**largura do painel**, e a **diferenca**.* *"Estoura" e adjetivo; **`612 > 560` e
um fato.*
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
    var p = document.getElementById(id);
    if (!p) return 'AUSENTE';
    var aberto = p.tagName === 'DIALOG' ? p.open : !p.hidden;
    if (!aberto) return 'FECHADO';

    var rp = p.getBoundingClientRect();
    var cp = getComputedStyle(p);

    /* **a largura UTIL do painel**: o que sobra depois do padding */
    var util = p.clientWidth - parseFloat(cp.paddingLeft) - parseFloat(cp.paddingRight);

    var s = [];
    s.push('  o PAINEL: ' + Math.round(rp.width) + 'px de fora, ' + p.clientWidth +
      'px de cliente, ' + Math.round(util) + 'px UTEIS');
    s.push('  padding=' + cp.padding + '  overflowX=' + cp.overflowX);
    s.push('');
    s.push('  E ele ROLA na horizontal? ' +
      (p.scrollWidth > p.clientWidth + 1
        ? '** SIM - ' + (p.scrollWidth - p.clientWidth) + 'px a mais (scrollWidth=' +
          p.scrollWidth + ', clientWidth=' + p.clientWidth + ') **'
        : 'nao (scrollWidth=' + p.scrollWidth + ')'));
    s.push('');

    /* **QUEM ESTOURA A LARGURA** - a pergunta que faltava */
    s.push('  --- os elementos MAIS LARGOS que o painel (a pergunta certa) ---');
    var estouram = [];
    var todos = p.querySelectorAll('*');
    for (var i = 0; i < todos.length; i++) {
      var e = todos[i];
      var r = e.getBoundingClientRect();
      if (!r.width) continue;
      var c = getComputedStyle(e);
      if (c.display === 'none' || c.visibility === 'hidden') continue;
      /* **a largura que ele QUER** - o scrollWidth, que ignora o corte */
      var quer = Math.max(r.width, e.scrollWidth);
      if (quer > util + 1) {
        var nome = e.id ? '#' + e.id :
          (typeof e.className === 'string' && e.className.trim()
            ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : e.tagName.toLowerCase());
        var pai = e.parentElement;
        var nomePai = pai ? (pai.id ? '#' + pai.id :
          (typeof pai.className === 'string' && pai.className.trim()
            ? '.' + pai.className.trim().split(/\s+/)[0] : pai.tagName.toLowerCase())) : '?';
        estouram.push({ txt: nome, largura: Math.round(quer), pai: nomePai,
          minWidth: c.minWidth, whiteSpace: c.whiteSpace,
          sobra: Math.round(quer - util),
          temTexto: (e.textContent || '').trim().slice(0, 22) });
      }
    }
    estouram.sort(function (a, b) { return b.sobra - a.sobra; });
    s.push('  ** ' + estouram.length + ' elemento(s) mais largo(s) que os ' +
      Math.round(util) + 'px uteis **');
    for (var k = 0; k < Math.min(14, estouram.length); k++) {
      var o = estouram[k];
      s.push('    ' + (o.txt + '                              ').slice(0, 32) +
        'quer=' + String(o.largura).padStart(5) +
        '  sobra=+' + String(o.sobra).padStart(4) +
        '  pai=' + (o.pai + '                    ').slice(0, 22) +
        '  ws=' + (o.whiteSpace + '        ').slice(0, 10) +
        '  "' + o.temTexto + '"');
    }

    /* **e os FILHOS DIRETOS, que sao quem empurra o pai** */
    s.push('');
    s.push('  --- os filhos DIRETOS, e a largura de cada um ---');
    for (var m = 0; m < p.children.length; m++) {
      var f = p.children[m];
      var rf = f.getBoundingClientRect();
      if (!rf.height) continue;
      var cf = getComputedStyle(f);
      var nf = f.id ? '#' + f.id :
        (typeof f.className === 'string' && f.className.trim()
          ? '.' + f.className.trim().split(/\s+/)[0] : f.tagName.toLowerCase());
      var q = Math.max(rf.width, f.scrollWidth);
      s.push('    ' + (nf + '                              ').slice(0, 32) +
        'caixa=' + String(Math.round(rf.width)).padStart(5) +
        '  quer=' + String(Math.round(q)).padStart(5) +
        '  min-width=' + (cf.minWidth + '         ').slice(0, 9) +
        (q > util + 1 ? '   ** ESTOURA +' + Math.round(q - util) + ' **' : ''));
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


DIALOGOS = [
    ("A IMPORTAR PLAYLIST", "playlist-import-dialog", "playlist-import-open"),
    ("A GALERIA DE VISUAIS", "galeria-dialog", "galeria-abrir"),
    ("A FILA", "queue-panel", "queue-toggle"),
    ("O EQUALIZADOR", "eq-panel", "eq-toggle"),
]

FECHAR = """(function(){
  ['playlist-import-dialog','galeria-dialog'].forEach(function(x){
    var e = document.getElementById(x);
    if (e && e.tagName === 'DIALOG' && e.open) { try { e.close(); } catch (err) {} } });
  ['vitrine','queue-panel','lyrics-panel','eq-panel'].forEach(function(x){
    var f = document.getElementById(x); if (f) f.hidden = true; });
  return 1; })()"""


def main():
    print("=" * 78)
    print("  QUEM E MAIS LARGO QUE O PAINEL — a pergunta que as tres anteriores nao fizeram")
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

    # =======================================================================
    # **RECARREGAR ANTES DE MEDIR** - e imprimir o `?v=` que chegou
    # =======================================================================
    # ***A licao nº 6 do goal, e ela me pegou DUAS vezes no mesmo dia.***
    #
    # **MEDIDO em 22/10/2026, e o estrago foi grave:**
    #
    #     === ANTES do reload ===   styles.css?v=**124**   <<< a pagina de pe
    #     === DEPOIS do reload ===  styles.css?v=**125**   <<< a que eu escrevi
    #
    # > ***A sonda mediu a pagina VELHA, e eu li o `+48px` como se fosse do
    # > CSS novo.*** *E eu quase revertí uma correcao BOA - que e exatamente a
    # > licao nº 3 do goal ("o contador de chaves reverteu uma correcao boa").*
    #
    # ***Agora a sonda RECARREGA, e imprime o `?v=`: sem isso, o numero nao vale.***
    # =======================================================================
    print("  recarregando a pagina (e a licao nº 6)...")
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(40):
        time.sleep(1)
        if c.ev("1+1") == 2:
            break
    time.sleep(4)

    versao = c.ev("""(function(){
      var out = [];
      for (var i = 0; i < document.styleSheets.length; i++) {
        var s = document.styleSheets[i];
        out.push((s.href || 'inline').split('/').pop());
      }
      return out.join('  |  '); })()""")
    print(f"  quem respondeu: {str(c.ev('document.title'))[:46]!r}")
    print(f"  e o CSS que a PAGINA carregou: {versao}")
    print()

    for nome, idp, botao in DIALOGOS:
        print(f"  ===== {nome} =====")
        c.ev(FECHAR)
        time.sleep(0.8)
        if botao:
            c.ev(f"(function(){{var b=document.getElementById('{botao}'); if(b) b.click(); return 1;}})()")
            time.sleep(2.5)
        for linha in str(c.ev(f"({MEDIR})('{idp}')")).split("\n"):
            print(linha)
        print()

    c.ev(FECHAR)
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
