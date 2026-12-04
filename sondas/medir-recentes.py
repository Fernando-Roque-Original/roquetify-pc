"""O RECENTES - e agora a sonda CONTA O QUE A TELA TEM.

A LICAO QUE ESTA SONDA CARREGA
=============================================================================
**Cinco tentativas, e as quatro primeiras mediram a coisa errada:**

    1. a chave `roquetify:history`      -> o app usa `roquetify:playback-history`
    2. o `HISTORY_KEY` como Python      -> dentro do `evaluate` ele e JavaScript
    3. o parametro `(chave)` sem argumento -> vira `undefined`, e nada grava
    4. a classe `.library-row`          -> **o historico usa `.track-row`**

> ***A quarta e a mais instrutiva: as linhas ESTAVAM LA, e eu contei outra classe.***
> *A tela mostrava o defeito; a sonda e que nao olhava para ela.*

**E o metodo que resolve nao e adivinhar a classe: e CONTAR o que existe.**
*Por tag, por classe, e listando os filhos diretos do container - sem eu escolher o
seletor antes de saber o que ha.*

O QUE ELA MEDE
=============================================================================
1. **o cenario** - grava e CONFERE, em vez de supor;
2. **o dado** - le a chave que o app declara;
3. **a tela INTEIRA** - conta tudo por classe, e lista os filhos do container;
4. **e responde a pergunta**: as linhas estao desenhadas?
"""

import io
import os
import re
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# A chave, LIDA do codigo - e nao inventada.
_fonte = io.open(os.path.join(APP, "src", "app.js"), encoding="utf-8", errors="replace").read()
_m = re.search(r'const\s+HISTORY_KEY\s*=\s*"([^"]+)"', _fonte)
HISTORY_KEY = _m.group(1) if _m else None
# E a CLASSE DA LINHA, tambem do codigo: `makeTrackRow` e quem desenha.
_mr = re.search(r"function makeTrackRow[\s\S]{0,900}?className\s*=\s*\"([^\"]+)\"", _fonte)
CLASSE_DA_LINHA = _mr.group(1).split()[0] if _mr else "track-row"


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


JS_SEMEAR = """([chave, quantos, comStream]) => {
  const itens = [];
  for (let i = 0; i < quantos; i++) {
    const t = { id:'h'+i, remoteId:'h'+i, type:'tracks', name:'Faixa '+i,
      creator:'Artista '+i, artworkUrl:'', source:'deezer',
      sourceLabel:'Deezer - resolver ao tocar', playedAt: Date.now() - i*60000 };
    if (comStream) t.streamUrl = 'https://exemplo.invalido/' + i;
    itens.push(t);
  }
  localStorage.setItem(chave, JSON.stringify(itens));
  let lido = null;
  try { lido = JSON.parse(localStorage.getItem(chave) || 'null'); } catch (e) {}
  return { gravou: Array.isArray(lido) ? lido.length : 0 };
}"""

# **CONTA O QUE HA** - e nao o que eu espero que haja.
JS_TUDO = """(classeDaLinha) => {
  const v = document.getElementById('history-view');
  if (!v) return { erro: 'sem history-view' };
  const cont = document.getElementById('history-content') || v;
  const porClasse = {};
  for (const x of v.querySelectorAll('*')) {
    const c = (x.className || '').toString().split(' ')[0];
    if (c) porClasse[c] = (porClasse[c] || 0) + 1;
  }
  return {
    classeDaLinha,
    linhas: v.querySelectorAll('.' + classeDaLinha).length,
    filhosDoContainer: [...cont.children].map(x => ({
      tag: x.tagName.toLowerCase(),
      cls: (x.className || '').toString().slice(0, 34),
      filhos: x.children.length,
    })),
    porClasse,
    resumo: (v.textContent.match(/\\d+\\s+reprodu[^.]*/) || [null])[0],
    vazio: !!v.querySelector('.empty-state'),
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O RECENTES - contando o que a tela TEM")
    print("=" * 78)
    print()
    if not HISTORY_KEY:
        print("  ERRO: nao achei a HISTORY_KEY - a sonda nao vale sem ela.")
        return 1
    print(f"  a chave ..... {HISTORY_KEY!r}  (lida do app.js)")
    print(f"  a linha e ... .{CLASSE_DA_LINHA}  (lida do makeTrackRow)")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:120]))
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(8000)

        for comStream, rotulo in [(True, "COM streamUrl"), (False, "SEM streamUrl")]:
            print(f"  --- {rotulo} ---")
            r = p.evaluate(JS_SEMEAR, [HISTORY_KEY, 5, comStream])
            if r["gravou"] != 5:
                print(f"    !!! o cenario NAO montou: {r['gravou']} de 5")
                continue
            p.evaluate("() => { location.hash = '#/history'; }")
            p.wait_for_timeout(3500)
            d = p.evaluate(JS_TUDO, CLASSE_DA_LINHA)
            print(f"    cenario: 5 gravados")
            print(f"    a tela:  {d['linhas']} linha(s) .{CLASSE_DA_LINHA}   "
                  f"vazio={d['vazio']}   resumo={d['resumo']!r}")
            for f in d["filhosDoContainer"][:3]:
                print(f"        <{f['tag']} class=\"{f['cls']}\">  {f['filhos']} filho(s)")
            print()

        # e as classes, uma vez
        d = p.evaluate(JS_TUDO, CLASSE_DA_LINHA)
        print("  --- as classes na tela de Recentes ---")
        for c, n in sorted(d["porClasse"].items(), key=lambda x: -x[1])[:12]:
            print(f"    {c:30} {n}")
        print()
        print(f"  erros de pagina: {len(erros)}")
        for e in erros[:4]:
            print(f"    {e}")
        ctx.close()
        b.close()
    print("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
