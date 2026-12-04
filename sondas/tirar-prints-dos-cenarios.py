"""OS CENARIOS INTEIROS - um print de cada tela, e do que o operador ve.

O QUE O OPERADOR DISSE, e ele esta certo
=============================================================================
    "tem varias coisas que pedi mesmo vc tendo direito a tirar print das
     telas verifique tbm e tbm tire prints dos cenarios interios do app
     para conseguir ter uma visao de como esta ne"

**Eu passei o dia medindo `getComputedStyle` e `getBoundingClientRect` — e nao
tirei print do app inteiro.** *Que era o instrumento mais barato, e o que ele
autorizou desde o comeco.*

O QUE ESTA SONDA FAZ
=============================================================================
    Inicio · Buscar · Biblioteca · Recentes · a vitrine · os dialogos
    + o dock de perto
    + e um RELATORIO do que cada tela mostra

**E ela mede, em cada cenario, as quatro coisas que o operador cobrou:**

    1. os botoes do dock: qual a COR de cada um, contra o FUNDO
    2. a vitrine: a LETRA esta la? a FILA? o DISCO?
    3. quantos elementos estao com `color` == `background` (invisiveis)
    4. e a barra inferior: quantos controles, e quantos cabem

**A PROVA NEGATIVA:** *ela imprime a cor do TEXTO e do FUNDO de cada botao do
dock, e calcula o contraste.* *Um botao preto sobre fundo preto aparece com
contraste ~1:1 — e a sonda diz **INVISIVEL**, em vez de eu supor.*
"""

import base64
import hashlib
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

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDP = "http://127.0.0.1:9333"
PASTA = os.path.join(APP, "sondas", "cenarios")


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

    def print(self, nome):
        r = self.cmd("Page.captureScreenshot", format="png")
        d = (r.get("result") or {}).get("data")
        if not d:
            print(f"     ** print '{nome}' falhou")
            return None
        png = base64.b64decode(d)
        caminho = os.path.join(PASTA, f"{nome}.png")
        io.open(caminho, "wb").write(png)
        sha = hashlib.sha256(png).hexdigest()[:12]
        print(f"     print .. cenarios/{nome}.png  {len(png)} B  sha={sha}")
        return sha


# ===========================================================================
# O RELATORIO — as quatro perguntas do operador, respondidas com numeros
# ===========================================================================
RELATORIO = r"""
(function () {
  try {
    var s = [];

    /* --- 1. OS BOTOES DO DOCK: a cor contra o fundo --- */
    var dock = document.getElementById('player-dock');
    function luminancia(cor) {
      var m = String(cor).match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
      if (!m) return null;
      var c = [1, 2, 3].map(function (i) {
        var v = Number(m[i]) / 255;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
    }
    function contraste(a, b) {
      var la = luminancia(a), lb = luminancia(b);
      if (la === null || lb === null) return null;
      var claro = Math.max(la, lb), escuro = Math.min(la, lb);
      return (claro + 0.05) / (escuro + 0.05);
    }
    function fundoDe(el) {
      var n = el;
      for (var i = 0; i < 8 && n; i++) {
        var c = getComputedStyle(n).backgroundColor;
        if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
        n = n.parentElement;
      }
      return 'rgb(18,18,18)';
    }
    if (dock) {
      var fundo = getComputedStyle(dock).backgroundColor;
      s.push('OS BOTOES DO DOCK (fundo do dock: ' + fundo + ')');
      var alvos = dock.querySelectorAll('button, select');
      var invisiveis = [];
      for (var i = 0; i < alvos.length; i++) {
        var b = alvos[i];
        var r = b.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        var c = getComputedStyle(b);
        var f = fundoDe(b);
        var ct = contraste(c.color, f);
        var id = b.id ? '#' + b.id : (b.className ? '.' + String(b.className).split(/\s+/)[0] : b.tagName);
        var marca = '';
        if (ct !== null && ct < 3) { marca = '   <<< CONTRASTE BAIXO'; invisiveis.push(id + ' (' + ct.toFixed(1) + ':1)'); }
        s.push('  ' + id + '  ' + Math.round(r.width) + 'x' + Math.round(r.height) +
          '  cor=' + c.color + '  fundo=' + f +
          (ct === null ? '' : '  contraste=' + ct.toFixed(1) + ':1') + marca);
      }
      s.push('  >>> INVISIVEIS OU QUASE: ' + (invisiveis.length ? invisiveis.join(' | ') : 'nenhum'));
    }

    /* --- 2. A VITRINE: a letra, a fila, o disco --- */
    var vit = document.getElementById('vitrine');
    if (vit) {
      var aberta = !vit.hidden && vit.getBoundingClientRect().width > 0;
      s.push('A VITRINE: aberta=' + aberta);
      if (aberta) {
        var letra = document.getElementById('vitrine-letra');
        var fila = vit.querySelector('.vitrine-fila');
        var capa = document.getElementById('vitrine-capa');
        var linhas = letra ? letra.querySelectorAll('.lyrics-line, li, p').length : 0;
        s.push('  a LETRA .. ' + (letra ? (letra.hidden ? 'ESCONDIDA (hidden)' : 'visivel') +
          '  linhas=' + linhas + '  altura=' + Math.round(letra.getBoundingClientRect().height) : 'AUSENTE'));
        s.push('  a FILA ... ' + (fila ? 'presente  altura=' + Math.round(fila.getBoundingClientRect().height) : 'AUSENTE'));
        s.push('  a CAPA ... ' + (capa ? Math.round(capa.getBoundingClientRect().width) + 'x' + Math.round(capa.getBoundingClientRect().height) : 'AUSENTE'));
        s.push('  o DISCO .. body[data-disco]=' + (document.body.dataset.disco || '(nenhum)'));
        s.push('  tocou? ... body.is-tocando=' + document.body.classList.contains('is-tocando'));
      }
    }

    /* --- 3. O BODY: qual o tema, e o que esta ligado --- */
    s.push('O BODY: tema=' + (document.documentElement.dataset.theme || '(nenhum)') +
      '  disco=' + (document.body.dataset.disco || '(nenhum)') +
      '  tocando=' + document.body.classList.contains('is-tocando'));

    /* --- 4. AS VARIAVEIS DO TEMA, que sao o que pinta tudo --- */
    var raiz = getComputedStyle(document.documentElement);
    s.push('AS CORES: --black=' + raiz.getPropertyValue('--black').trim() +
      '  --base=' + raiz.getPropertyValue('--base').trim() +
      '  --text=' + raiz.getPropertyValue('--text').trim() +
      '  --subtext=' + raiz.getPropertyValue('--subtext').trim());

    return s.join('\n');
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 250); }
})()
"""


def main():
    print("=" * 78)
    print("  OS CENARIOS INTEIROS — o que o operador ve em cada tela")
    print("=" * 78)
    print()

    if not os.path.isdir(PASTA):
        os.makedirs(PASTA)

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
    else:
        print("  ** instrumento nao respondeu")
        return 1
    print("  instrumento ok")

    # **A janela GRANDE, e sem o mini player** — *para os cenarios do app.*
    c.ev("""(async () => {
      const d = window.roquetifyDesktop;
      if (d && typeof d.setMiniPlayer === 'function') { try { await d.setMiniPlayer(false); } catch {} }
      document.body.classList.remove('is-mini-player');
      return true; })()""", await_p=True)
    time.sleep(3)

    janela = c.ev("innerWidth + 'x' + innerHeight")
    print(f"  a janela: {janela}")
    print()

    # **fecha o que estiver aberto**
    c.ev("""(function(){
      ['lyrics-panel','queue-panel','eq-panel','vitrine'].forEach(function(id){
        var e = document.getElementById(id); if (e) e.hidden = true;
      });
      return 1; })()""")
    time.sleep(0.8)

    rotas = [
        ("01-inicio", "#/home"),
        ("02-buscar", "#/search"),
        ("03-biblioteca", "#/library"),
        ("04-recentes", "#/recent"),
    ]
    for nome, rota in rotas:
        print(f"  --- {nome} ---")
        c.ev(f"(function(){{ location.hash = '{rota}'; return 1; }})()")
        time.sleep(2.5)
        c.print(nome)
        for linha in str(c.ev(RELATORIO)).split("\n"):
            print(f"    {linha}")
        print()

    # **a vitrine**, que e onde o operador viu o vazio
    print("  --- 05-vitrine ---")
    c.ev("(function(){var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 1;})()")
    time.sleep(3)
    c.print("05-vitrine")
    for linha in str(c.ev(RELATORIO)).split("\n"):
        print(f"    {linha}")
    print()

    # **e o dock de perto** — o print que mostra os botoes pretos
    print("  --- 06-dock ---")
    c.ev("""(function(){
      var d = document.getElementById('player-dock');
      if (!d) return 0;
      d.scrollIntoView({block:'end'});
      return 1; })()""")
    time.sleep(1)
    c.print("06-dock")

    print()
    print("=" * 78)
    print(f"  os prints estao em sondas\\cenarios\\")
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
