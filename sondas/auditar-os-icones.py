"""A AUDITORIA DOS ICONES - todos, de todas as telas, com a prova.

O PEDIDO DO OPERADOR, e ele nomeou isto duas vezes
=============================================================================
    "esses icones que nao tem nada"
    "icones mal feitos"
    "ao final lembre de fazer a auditoria dos icones ta"

**E a Fase 2 do goal, item (a):**

    "botao SEM conteudo visual (aria-label e nenhum filho desenhado)"

O QUE ESTA SONDA FAZ, em TODAS as rotas e TODOS os dialogos
=============================================================================
    1. **botao SEM desenho**     - tem `aria-label` e nenhum filho que pinte
    2. **icone com cor do fundo** - o `fill`/`stroke` == o `background`
    3. **elemento 0x0**           - existe e nao aparece
    4. **contraste abaixo de 3:1** - o numero, e nao o adjetivo

**A PROVA NEGATIVA:** *para cada botao ela imprime QUANTOS filhos desenhaveis
tem, e a COR computada do `currentColor`.*
*Um botao "sem nada" tem `0` filhos OU a cor do pai.*
"""

import io
import json
import os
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

# ===========================================================================
# A VARREDURA - um so corpo, aplicado a tela inteira
# ===========================================================================
VARRER = r"""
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
      for (var i = 0; i < 10 && n; i++) {
        var c = getComputedStyle(n).backgroundColor;
        if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
        n = n.parentElement;
      }
      return 'rgb(18,18,18)';
    }
    function nome(e) {
      if (e.id) return '#' + e.id;
      var cl = typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '';
      return (cl ? '.' + cl : e.tagName.toLowerCase());
    }
    function visivel(e) {
      var r = e.getBoundingClientRect();
      var c = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && c.display !== 'none' &&
        c.visibility !== 'hidden' && Number(c.opacity) > 0.05;
    }

    var achados = { semDesenho: [], caractereSozinho: [], corDoFundo: [], zero: [], contraste: [] };
    var todos = document.querySelectorAll('button, [role="button"]');
    var total = 0;

    for (var i = 0; i < todos.length; i++) {
      var b = todos[i];
      if (!visivel(b)) continue;
      total++;
      var rotulo = b.getAttribute('aria-label') || b.getAttribute('title') || '';
      var r = b.getBoundingClientRect();
      var c = getComputedStyle(b);

      /* --- 1. SEM DESENHO --- */
      // =====================================================================
      // E O FALSO POSITIVO DE 90 BOTOES - o que a primeira versao acusou
      // =====================================================================
      // *A primeira versao contava `querySelectorAll('*')` — **e texto nao e
      // elemento.*** *Os 90 "sem desenho" da fila eram botoes com*
      //
      //     remove.textContent = "×";
      //
      // > ***Um instrumento que acusa 90 coisas certas e pior que nenhum:***
      // > ele manda consertar o que nao esta quebrado, e esconde os 3 que estao.
      //
      // **Agora TEXTO CONTA como desenho** — *e o caso oposto ganha acusacao
      // propria: `caractere-sozinho`, que e quando o desenho depende de a fonte
      // ter o glifo.*
      var svg = b.querySelector('svg');
      var img = b.querySelector('img');
      var texto = '';
      for (var k = 0; k < b.childNodes.length; k++) {
        if (b.childNodes[k].nodeType === 3) texto += b.childNodes[k].textContent;
      }
      texto = texto.trim();
      var filhos = b.querySelectorAll('*').length;

      var pinta = false;
      var comoPinta = 'nada';
      if (svg) {
        var formas = svg.querySelectorAll('path, circle, rect, line, polyline, polygon, use');
        for (var f = 0; f < formas.length; f++) {
          if (!formas[f].hasAttribute('hidden')) { pinta = true; comoPinta = 'svg'; break; }
        }
      }
      if (!pinta && img && img.getBoundingClientRect().width > 0) {
        pinta = true; comoPinta = 'img';
      }
      if (!pinta && texto.length > 0) {
        pinta = true;
        comoPinta = texto.length === 1 ? 'caractere' : 'texto';
      }

      if (!pinta) {
        achados.semDesenho.push(nome(b) + ' (' + Math.round(r.width) + 'x' + Math.round(r.height) +
          ', rotulo=' + JSON.stringify(rotulo.slice(0, 26)) + ', filhos=' + filhos + ')');
      } else if (comoPinta === 'caractere') {
        // **O caso que o operador viu:** *`⇩` `☷` `▦` `×` — um caractere que so
        // desenha se a FONTE tiver o glifo.*
        var cf = getComputedStyle(b);
        achados.caractereSozinho.push(nome(b) + ' ' + JSON.stringify(texto) +
          ' (U+' + texto.codePointAt(0).toString(16).toUpperCase() + ')' +
          ' fonte=' + cf.fontFamily.split(',')[0] +
          ' tamanho=' + cf.fontSize +
          ' caixa=' + Math.round(r.width) + 'x' + Math.round(r.height));
      }

      /* --- 2. A COR DO ICONE CONTRA O FUNDO --- */
      var alvo = svg || img || b;
      var cor = getComputedStyle(alvo).color;
      var fundo = fundoDe(b);
      var ct = contraste(cor, fundo);
      if (ct !== null && ct < 3) {
        achados.corDoFundo.push(nome(b) + ' cor=' + cor + ' fundo=' + fundo +
          ' contraste=' + ct.toFixed(1) + ':1');
      } else if (ct !== null && ct < 4.5) {
        achados.contraste.push(nome(b) + ' ' + ct.toFixed(1) + ':1');
      }
    }

    /* --- 3. ELEMENTOS 0x0 QUE DEVERIAM APARECER --- */
    // **Os que tem `hidden` de proposito NAO contam** - *so os que deveriam estar.*
    var suspeitos = document.querySelectorAll('[id]');
    for (var j = 0; j < suspeitos.length; j++) {
      var e = suspeitos[j];
      if (e.hasAttribute('hidden')) continue;
      var c2 = getComputedStyle(e);
      if (c2.display === 'none' || c2.visibility === 'hidden') continue;
      var r2 = e.getBoundingClientRect();
      if ((r2.width === 0 || r2.height === 0) && e.offsetParent !== null) {
        achados.zero.push(nome(e) + '  ' + Math.round(r2.width) + 'x' + Math.round(r2.height));
      }
    }

    return JSON.stringify({
      total: total,
      semDesenho: achados.semDesenho,
      caractereSozinho: achados.caractereSozinho,
      corDoFundo: achados.corDoFundo,
      contraste: achados.contraste,
      zero: achados.zero
    });
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 250); }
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


def relatar(rotulo, bruto):
    print(f"  --- {rotulo} ---")
    if not isinstance(bruto, str) or not bruto.startswith("{"):
        print(f"    {bruto}")
        return
    d = json.loads(bruto)
    print(f"    botoes visiveis: {d['total']}")
    print(f"    SEM DESENHO .......... {len(d['semDesenho'])}")
    for x in d["semDesenho"][:12]:
        print(f"        {x}")
    print(f"    CARACTERE SOZINHO .... {len(d.get('caractereSozinho', []))}   <<< depende da FONTE ter o glifo")
    for x in d.get("caractereSozinho", [])[:12]:
        print(f"        {x}")
    print(f"    COR DO FUNDO (<3:1) .. {len(d['corDoFundo'])}")
    for x in d["corDoFundo"][:12]:
        print(f"        {x}")
    print(f"    CONTRASTE 3-4.5 ...... {len(d['contraste'])}")
    for x in d["contraste"][:8]:
        print(f"        {x}")
    print(f"    ELEMENTOS 0x0 ........ {len(d['zero'])}")
    for x in d["zero"][:10]:
        print(f"        {x}")
    print()


def main():
    print("=" * 78)
    print("  A AUDITORIA DOS ICONES — todas as telas, com a prova")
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
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    print("  instrumento ok")

    # =======================================================================
    # E AGORA RECARREGA - porque a pagina de pe tem o HTML de ONTEM
    # =======================================================================
    # **Este `reload` faltava, e o custo foi medir o passado:** *cinco
    # caracteres viraram `svg`, e a sonda continuou acusando os cinco.*
    #
    # > ***Um instrumento que mede a pagina velha nao e um instrumento.***
    #
    # **E a espera e ate `1+1 === 2`** - *e nao um `sleep` fixo: depois de um
    # `Page.reload` o contexto de execucao MUDA, e a avaliacao falha por um
    # tempo indeterminado.*
    print("  recarregando a pagina (o HTML de pe pode ser o de antes)...")
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.8)
    else:
        print("  ** o instrumento nao voltou depois do reload")
        return 1
    time.sleep(2.5)
    print("  instrumento ok, e a pagina e a de AGORA")
    print()

    # **fecha tudo, para comecar limpo**
    c.ev("""(function(){
      ['lyrics-panel','queue-panel','eq-panel','vitrine'].forEach(function(id){
        var e = document.getElementById(id); if (e) e.hidden = true; });
      return 1; })()""")
    time.sleep(1)

    rotas = [("Inicio", "#/home"), ("Buscar", "#/search"),
             ("Biblioteca", "#/library"), ("Recentes", "#/recent")]
    for nome, rota in rotas:
        c.ev(f"(function(){{ location.hash = '{rota}'; return 1; }})()")
        time.sleep(2)
        relatar(nome, c.ev(VARRER))

    # **A VITRINE**
    c.ev("(function(){var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 1;})()")
    time.sleep(3)
    relatar("A vitrine", c.ev(VARRER))
    c.ev("(function(){ document.getElementById('vitrine').hidden = true; return 1; })()")
    time.sleep(1)

    # **OS DIALOGOS**
    dialogos = [
        ("A fila", "queue-toggle", "queue-panel"),
        ("O equalizador", "eq-toggle", "eq-panel"),
        ("A letra", "lyrics-toggle", "lyrics-panel"),
    ]
    for nome, botao, painel in dialogos:
        c.ev(f"(function(){{var b=document.getElementById('{botao}'); if(b) b.click(); return 1;}})()")
        time.sleep(2)
        relatar(nome, c.ev(VARRER))
        c.ev(f"(function(){{var e=document.getElementById('{painel}'); if(e) e.hidden=true; return 1;}})()")
        time.sleep(0.8)

    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
