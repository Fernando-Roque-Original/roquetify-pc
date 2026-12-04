"""OS TEMAS PORTADOS NA TELA - e a vitrine com a letra desligada.

O QUE ESTA SONDA PROVA
=============================================================================
**1. OS QUATRO TEMAS PORTADOS do Spicetify** — *aplico cada um pelo
`applyThemePreferences` e meco as nove variaveis.*

    *Se o `theme.css` nao chegasse (o `?v=` preso em `70`!), as variaveis seriam
    as do `:root` e a sonda diria **NAO MUDOU**.*

**2. A VITRINE COM A LETRA DESLIGADA** — *a capa tem de crescer e centralizar.*

    *Medido antes: a capa `740x491` numa area de `1905x849` — **1100px de vazio**.*

**A PROVA NEGATIVA, e ela e o coracao desta sonda:**
*ela imprime o `?v=` que o NAVEGADOR carregou, contra o do disco.*
*Um tema "que nao muda nada" e um `?v=` velho sao a MESMA coisa na tela — e esta
sonda distingue os dois.*
"""

import base64
import hashlib
import io
import json
import os
import re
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

TEMAS = ["dark", "fluent", "galaxy", "hazy", "retroblur"]

MEDIR_CORES = r"""
(function () {
  var r = getComputedStyle(document.documentElement);
  var nomes = ['--black', '--base', '--raised', '--highlight', '--soft', '--line', '--subtext', '--muted'];
  var out = [];
  for (var i = 0; i < nomes.length; i++) out.push(nomes[i] + '=' + r.getPropertyValue(nomes[i]).trim());
  return out.join('  ');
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

    def print(self, nome):
        r = self.cmd("Page.captureScreenshot", format="png")
        d = (r.get("result") or {}).get("data")
        if not d:
            return None
        png = base64.b64decode(d)
        io.open(os.path.join(PASTA, f"{nome}.png"), "wb").write(png)
        sha = hashlib.sha256(png).hexdigest()[:12]
        print(f"       print .. cenarios/{nome}.png  {len(png)} B  sha={sha}")
        return sha


def main():
    print("=" * 78)
    print("  OS TEMAS PORTADOS, NA TELA — e a vitrine com a letra desligada")
    print("=" * 78)
    print()

    if not os.path.isdir(PASTA):
        os.makedirs(PASTA)

    # **o ?v= do theme.css que o NAVEGADOR carregou, contra o do disco**
    html = io.open(os.path.join(APP, "index.html"), encoding="utf-8",
                   errors="replace").read()
    noDisco = re.search(r"theme\.css\?v=(\d+)", html)
    noDisco = noDisco.group(1) if noDisco else "?"
    print(f"  ?v= do theme.css NO DISCO: {noDisco}")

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

    carregado = c.ev("""(function(){
      var s = document.querySelectorAll('link[href*="theme.css"]');
      return s.length ? s[0].getAttribute('href') : '(nao achei o link)';
    })()""")
    print(f"  ?v= do theme.css NA PAGINA: {carregado}")
    print()

    # =====================================================================
    # 1. OS CINCO TEMAS, cada um aplicado e medido
    # =====================================================================
    print("  --- 1. OS TEMAS ---")
    print(f"    {'tema':10s} {'--black':9s} {'--base':9s} {'--raised':9s} {'--subtext':9s}")
    anterior = None
    for tema in TEMAS:
        c.ev(f"""(() => {{
          const A = globalThis.RoquetifyAppearance;
          if (!A) return 'SEM API';
          const p = A.applyThemePreferences({{ theme: '{tema}', accent: 'green', density: 'comfortable' }}, document);
          A.saveThemePreferences(localStorage, p);
          return p.theme;
        }})()""")
        time.sleep(1.2)
        aplicado = c.ev("document.documentElement.dataset.theme")
        cores = str(c.ev(MEDIR_CORES))
        campos = dict(p.split("=", 1) for p in cores.split("  ") if "=" in p)
        igual = "  <<< IDENTICO AO ANTERIOR" if cores == anterior else ""
        print(f"    {tema:10s} {campos.get('--black','?'):9s} {campos.get('--base','?'):9s} "
              f"{campos.get('--raised','?'):9s} {campos.get('--subtext','?'):9s}"
              f"   aplicado={aplicado}{igual}")
        anterior = cores
        if tema != "dark":
            c.print(f"07-tema-{tema}")
    print()

    # =====================================================================
    # 2. A VITRINE COM A LETRA DESLIGADA
    # =====================================================================
    print("  --- 2. A VITRINE, LETRA DESLIGADA ---")
    # **volta ao tema padrao, para nao medir a vitrine num tema portado**
    c.ev("""(() => {
      const A = globalThis.RoquetifyAppearance;
      const p = A.applyThemePreferences({ theme: 'dark', accent: 'green', density: 'comfortable' }, document);
      A.saveThemePreferences(localStorage, p);
      return true; })()""")
    time.sleep(1)

    # **poe o modo `nunca`**, que e o que deixa a letra escondida
    c.ev("""(function(){
      try { localStorage.setItem('roquetify:letra:v1', 'nunca'); } catch(e) {}
      return 1; })()""")
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(35):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.8)
    time.sleep(2.5)

    # **abre a vitrine**
    for _ in range(4):
        aberta = c.ev("(function(){var v=document.getElementById('vitrine');"
                      " return v ? (!v.hidden && v.getBoundingClientRect().width>0) : false;})()")
        if aberta is True:
            break
        c.ev("(function(){var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 1;})()")
        time.sleep(2.5)
    print(f"    a vitrine aberta: {aberta}")

    medida = c.ev(r"""(function(){
      var v = document.getElementById('vitrine');
      var corpo = v.querySelector('.vitrine-corpo');
      var capa = document.getElementById('vitrine-capa');
      var area = v.querySelector('.vitrine-capa-area');
      var letra = document.getElementById('vitrine-letra');
      function cx(e){ var b=e.getBoundingClientRect(); return Math.round(b.width)+'x'+Math.round(b.height)+' em('+Math.round(b.x)+','+Math.round(b.y)+')'; }
      return [
        'a raiz da vitrine: classes=' + JSON.stringify(v.className),
        'o corpo ............ ' + cx(corpo) + '  cols=[' + getComputedStyle(corpo).gridTemplateColumns + ']',
        'a capa ............. ' + cx(capa) + '  max-width=' + getComputedStyle(capa).maxWidth,
        'a area da capa ..... ' + cx(area) + '  justify-items=' + getComputedStyle(area).justifyItems,
        'a letra ............ ' + cx(letra) + '  hidden=' + letra.hidden
      ].join('\n    ');
    })()""")
    for linha in str(medida).split("\n"):
        print(f"    {linha}")
    c.print("08-vitrine-sem-letra")
    print()

    # **e a prova de que a letra VOLTA**
    print("    (e agora com a letra LIGADA, para comparar)")
    c.ev("(function(){ try{ localStorage.removeItem('roquetify:letra:v1'); }catch(e){} return 1; })()")
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(35):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.8)
    time.sleep(2.5)
    for _ in range(4):
        aberta2 = c.ev("(function(){var v=document.getElementById('vitrine');"
                       " return v ? (!v.hidden && v.getBoundingClientRect().width>0) : false;})()")
        if aberta2 is True:
            break
        c.ev("(function(){var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 1;})()")
        time.sleep(2.5)
    medida2 = c.ev(r"""(function(){
      var v = document.getElementById('vitrine');
      var letra = document.getElementById('vitrine-letra');
      var capa = document.getElementById('vitrine-capa');
      var b = letra.getBoundingClientRect(), bc = capa.getBoundingClientRect();
      return 'a letra ... ' + Math.round(b.width)+'x'+Math.round(b.height) +
             '  filhos=' + letra.childElementCount + '  hidden=' + letra.hidden +
             '\n    a capa .... ' + Math.round(bc.width)+'x'+Math.round(bc.height);
    })()""")
    for linha in str(medida2).split("\n"):
        print(f"    {linha}")
    c.print("09-vitrine-com-letra")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
