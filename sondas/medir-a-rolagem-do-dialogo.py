"""O DIALOGO DE IMPORTAR - a rolagem horizontal, medida.

O QUE O OPERADOR MANDOU (print de 21/10/2026)
=============================================================================
O dialogo "Importar playlist" com **uma barra de rolagem HORIZONTAL embaixo**.

**E isso e o MESMO padrao dos 12px do cabecalho:** *conteudo mais largo que a
caixa.*

E POR QUE A SONDA DE TRANSBORDO NAO PEGOU
=============================================================================
A `varrer-transbordo.py` percorre **rotas**. *E o dialogo **nao esta** numa rota -
ele abre por cima, como a vitrine.*

> *É a mesma cegueira de sempre: a sonda olha onde ela sabe olhar.*

O QUE ESTA SONDA MEDE
=============================================================================
1. abre o dialogo de importar;
2. **pergunta ao elemento certo**: *ele ROLA na horizontal?*
   *`scrollWidth > clientWidth` **e** o `overflow-x` permite rolagem;*
3. **e sobe a arvore**, do dialogo ate o filho que estoura - *para eu saber QUAL
   elemento e mais largo que a caixa.*

**O numero que decide e o `scrollWidth - clientWidth`** - *e nao "parece apertado".*
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# **os dialogos do app** - o de importar e o de preferencias
DIALOGOS = [
    ("playlist-import", "o de importar playlist"),
    ("source-settings", "o de preferencias"),
]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


JS = r"""() => {
  const dlg = document.querySelector('dialog[open]');
  if (!dlg) return { erro: 'nenhum dialogo aberto' };

  const caixa = dlg.getBoundingClientRect();
  const cs = getComputedStyle(dlg);

  // **1. o dialogo rola na horizontal?**
  const rolaH = dlg.scrollWidth - dlg.clientWidth;

  // **2. e quem ESTOURA dentro dele?** - o mais largo que a caixa
  const estouros = [];
  for (const el of dlg.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const c = getComputedStyle(el);
    if (c.display === 'none') continue;
    // **mais largo que o container VISIVEL**
    const sobra = Math.round(r.width - dlg.clientWidth);
    if (sobra > 2) {
      estouros.push({
        tag: el.tagName.toLowerCase(),
        cls: (el.className || '').toString().slice(0, 32),
        id: el.id || '',
        w: Math.round(r.width),
        sobra,
        overflowX: c.overflowX,
        // **e ele ROLA?** se rola, nao e defeito
        rola: el.scrollWidth > el.clientWidth + 2,
        whiteSpace: c.whiteSpace,
      });
    }
  }
  estouros.sort((a, b) => b.sobra - a.sobra);

  // **3. e o conteudo mais largo do dialogo** - por texto que nao quebra
  const semQuebra = [];
  for (const el of dlg.querySelectorAll('*')) {
    const c = getComputedStyle(el);
    if (c.whiteSpace !== 'nowrap' && c.whiteSpace !== 'pre') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    const proprio = [...el.childNodes].filter(n => n.nodeType === 3)
      .map(n => n.textContent.trim()).join(' ').trim();
    if (!proprio) continue;
    semQuebra.push({ cls: (el.className || '').toString().slice(0, 28),
                     texto: proprio.slice(0, 40), w: Math.round(r.width) });
  }

  return {
    id: dlg.id || '(sem id)',
    caixa: { w: Math.round(caixa.width), h: Math.round(caixa.height) },
    clientW: dlg.clientWidth,
    scrollW: dlg.scrollWidth,
    rolaH,
    overflowX: cs.overflowX,
    estouros: estouros.slice(0, 8),
    semQuebra: semQuebra.slice(0, 6),
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O DIALOGO DE IMPORTAR - a rolagem horizontal, medida")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        for w, h, rotulo in [(1400, 900, "desktop"), (768, 900, "tablet"), (390, 844, "celular")]:
            ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
            p = ctx.new_page()
            p.goto(f"{base}/#/library", wait_until="load")
            p.wait_for_timeout(7000)
            print(f"  ===== {rotulo} - {w}x{h} =====")
            for botao_id, nome in DIALOGOS:
                # abre pelo botao que existe na tela
                aberto = p.evaluate("""(id) => {
                  const b = document.getElementById(id) || document.querySelector(`[data-opens="${id}"]`);
                  if (b) { b.click(); return true; }
                  return false;
                }""", botao_id)
                p.wait_for_timeout(2500)
                d = p.evaluate(JS)
                if d.get("erro"):
                    print(f"    {nome:26} {d['erro']}")
                    continue
                marca = "ROLA" if d["rolaH"] > 1 else "nao rola"
                print(f"    {nome:26} #{d['id']:18} {d['caixa']['w']}px  "
                      f"client={d['clientW']}  scroll={d['scrollW']}  "
                      f"**{d['rolaH']}px {marca}**  overflow-x={d['overflowX']}")
                for x in d["estouros"][:4]:
                    rola = "ROLA (ok)" if x["rola"] else "NAO ROLA - corta"
                    print(f"        +{x['sobra']:>4}px  <{x['tag']} class=\"{x['cls']}\" id=\"{x['id']}\">"
                          f"  {x['w']}px  overflowX={x['overflowX']}  {rola}")
                for x in d["semQuebra"][:3]:
                    print(f"        nowrap: {x['texto']!r}  {x['w']}px")
                print()
                p.keyboard.press("Escape")
                p.wait_for_timeout(800)
            ctx.close()
        b.close()
    print("=" * 78)
    print("  *o numero que decide e o `scrollWidth - clientWidth` do dialogo.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
