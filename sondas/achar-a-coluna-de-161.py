"""QUEM TEM 161px, E POR QUE O TEXTO CORTA.

O NUMERO QUE APARECEU
=============================================================================
A sonda dos textos cortados deu, em QUATRO textos diferentes, a MESMA largura:

    'Cadeira Cativa (Ao Vivo)'       161 -> precisa 183    falta 22
    'Eu Nao Sou Terapia (Ao Vivo)'   161 -> precisa 221    falta 60
    'Playlists - Rod - Deezer Ro...' 161 -> precisa 205    falta 44
    'Artistas - 88.479 seguidores'   161 -> precisa 165    falta 4

> *Quatro textos, uma largura.* **Nao sao quatro defeitos: e UMA COLUNA de 161px
> recebendo o que nao cabe.**

O QUE ESTA SONDA MEDE
=============================================================================
**Ela sobe a arvore, do texto ate a raiz, e imprime a largura de cada nivel.**

*Onde a largura PARA de crescer e onde ela e imposta* - **e ali esta a causa:**
*um `grid-template-columns` fixo, um `flex-basis`, um `width` em px, ou um `minmax`
com minimo menor que o conteudo.*

**E ela nao chuta: ela le o `grid-template-columns` de cada ancestral.**
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


JS = r"""() => {
  // acha os textos cortados da view visivel, e sobe a arvore de cada um
  const ehDaRota = (v) => v.parentElement?.id === 'main-content';
  const visiveis = [...document.querySelectorAll('[id$="-view"]')]
    .filter(v => !v.hidden && v.offsetParent !== null);
  const view = visiveis.find(ehDaRota) ?? document.body;

  const alvos = [];
  for (const el of view.querySelectorAll('*')) {
    if (el.closest('.sr-only')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    const proprio = [...el.childNodes].filter(n => n.nodeType === 3)
      .map(n => n.textContent.trim()).join(' ').trim();
    if (!proprio) continue;
    if (el.scrollWidth - el.clientWidth <= 1) continue;
    alvos.push({ el, texto: proprio.slice(0, 34), falta: el.scrollWidth - el.clientWidth });
  }

  const saidas = [];
  for (const a of alvos.slice(0, 6)) {
    const arvore = [];
    let n = a.el;
    let nivel = 0;
    while (n && n !== document.body && nivel < 7) {
      const r = n.getBoundingClientRect();
      const cs = getComputedStyle(n);
      arvore.push({
        nivel,
        tag: n.tagName.toLowerCase(),
        cls: (n.className || '').toString().slice(0, 26),
        id: n.id || '',
        w: Math.round(r.width),
        display: cs.display,
        grid: cs.gridTemplateColumns.slice(0, 62),
        flex: cs.flex.slice(0, 30),
        minW: cs.minWidth, maxW: cs.maxWidth, width: cs.width,
      });
      n = n.parentElement;
      nivel += 1;
    }
    saidas.push({ texto: a.texto, falta: a.falta, arvore });
  }
  return { view: view.id || '(nenhuma)', total: alvos.length, saidas };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  QUEM TEM 161px - a coluna que corta o texto")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(8000)

        for rota in ["#/home", "#/search/rock"]:
            p.evaluate(f"() => {{ location.hash = '{rota}'; }}")
            p.wait_for_timeout(4500)
            d = p.evaluate(JS)
            print(f"  ===== {rota}   (view: {d['view']}, {d['total']} cortado(s)) =====")
            for s in d["saidas"][:3]:
                print(f"  --- {s['texto']!r}  falta {s['falta']}px ---")
                for n in s["arvore"]:
                    recuo = "  " * n["nivel"]
                    print(f"    {recuo}{n['w']:>5}px  <{n['tag']} class=\"{n['cls']}\">  "
                          f"{n['display']}")
                    if n["grid"] and n["grid"] != "none":
                        print(f"    {recuo}      grid-template-columns: {n['grid']}")
                    if n["flex"] and n["flex"] not in ("0 1 auto", "1 1 0%"):
                        print(f"    {recuo}      flex: {n['flex']}")
                    if n["maxW"] != "none" or n["minW"] != "auto":
                        print(f"    {recuo}      min-width={n['minW']}  max-width={n['maxW']}")
                print()
            ctx.close() if False else None
        b.close()
    print("=" * 78)
    print("  *a largura que PARA de crescer e onde ela e imposta - e ali esta a causa.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
