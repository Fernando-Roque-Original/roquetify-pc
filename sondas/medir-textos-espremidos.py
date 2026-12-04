"""OS TEXTOS ESPREMIDOS - versao 2: cruzando com a VISIBILIDADE da view.

O ERRO DA VERSAO 1
=============================================================================
Ela listou **24 controles que nao aparecem** - e **a maioria era falso positivo**:
*os botoes das telas que nao estao abertas tem tamanho zero, e **isso e correto**.*

    display:none   #install-app          'Instalar no dispositivo'    <- deliberado
    tamanho zero   #play-featured        'Ouvir destaque'             <- a view esta fechada
    tamanho zero   #playlist-rename      'Renomear'                   <- a view esta fechada

> *Ela listava, e **nao distinguia**.* **É a diferenca entre "contar o que ha" e "saber
> o que importa" - e eu ja errei isso uma vez hoje, contando `.library-row`.**

O QUE ESTA VERSAO FAZ DIFERENTE
=============================================================================
1. **pergunta a view**: *o elemento esta dentro de uma view VISIVEL?*
   *Se nao estiver, ele nao conta - **e o zero dele e correto.***
2. **exclui o `.sr-only`** - *ele tem 1px **de proposito**: e o rotulo para leitor de tela;*
3. **e mede o corte com o numero**: *`scrollWidth` (o que o texto precisa) menos
   `clientWidth` (o que ele tem).*

**Uma sonda que lista 24 e nao sabe qual importa e pior que uma que lista 2 e sabe.**
"""

import os
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


# ===========================================================================
# O JS - e ele EXIGE que a view esteja visivel
# ===========================================================================
JS = r"""() => {
  // **1. a view visivel** - o que esta FORA dela nao conta
  const ehDaRota = (v) => v.parentElement?.id === 'main-content';
  const visiveis = [...document.querySelectorAll('[id$="-view"]')]
    .filter(v => !v.hidden && v.offsetParent !== null);
  const view = visiveis.find(ehDaRota) ?? visiveis[0] ?? document.body;
  const idDaView = view.id || '(nenhuma)';

  const cortados = [];
  const escondidos = [];

  const dentro = (el) => view.contains(el) || view === document.body;

  // **2. os textos CORTADOS** - a diferenca e o numero que importa
  for (const el of view.querySelectorAll('*')) {
    if (el.closest('.sr-only') || el.classList.contains('sr-only')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    // so quem mostra texto proprio
    const proprio = [...el.childNodes].filter(n => n.nodeType === 3)
      .map(n => n.textContent.trim()).join(' ').trim();
    if (!proprio) continue;
    const falta = el.scrollWidth - el.clientWidth;
    if (falta <= 1) continue;
    cortados.push({
      tag: el.tagName.toLowerCase(),
      cls: (el.className || '').toString().slice(0, 30),
      texto: proprio.slice(0, 28),
      tem: Math.round(el.clientWidth), precisa: Math.round(el.scrollWidth),
      falta: Math.round(falta),
      ellipsis: cs.textOverflow === 'ellipsis',
    });
  }

  // **3. os controles ESCONDIDOS, e so os da view visivel**
  for (const el of view.querySelectorAll('button, a[href], select, input, [role="button"]')) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const rotulo = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 26);
    if (!rotulo && !el.id) continue;
    if (cs.display === 'none' || cs.visibility === 'hidden') {
      escondidos.push({ estado: 'display:none', tag: el.tagName.toLowerCase(),
                        id: el.id || '', rotulo });
    } else if (r.width <= 1 || r.height <= 1) {
      escondidos.push({ estado: 'tamanho zero', tag: el.tagName.toLowerCase(),
                        id: el.id || '', rotulo });
    }
  }

  // **4. e os COLADOS** - controles a menos de 8px um do outro
  const colados = [];
  for (const grupo of view.querySelectorAll('div, header, section, nav, form')) {
    const filhos = [...grupo.children].filter(x =>
      x.matches('button, a[href], select, [role="button"]') && x.getBoundingClientRect().width > 0);
    if (filhos.length < 2) continue;
    const rs = filhos.map(x => ({ el: x, r: x.getBoundingClientRect() })).sort((a, b) => a.r.left - b.r.left);
    for (let i = 1; i < rs.length; i++) {
      const d = Math.round(rs[i].r.left - rs[i - 1].r.right);
      if (d >= 0 && d < 8) {
        colados.push({ dist: d, entre: [
          (rs[i - 1].el.textContent || rs[i - 1].el.id || '?').trim().slice(0, 16),
          (rs[i].el.textContent || rs[i].el.id || '?').trim().slice(0, 16)] });
      }
    }
  }

  return { idDaView, cortados, escondidos, colados };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")
    ROTAS = ["#/home", "#/search/rock", "#/library", "#/history"]

    print("=" * 78)
    print("  OS TEXTOS ESPREMIDOS E OS CONTROLES ESCONDIDOS - so os da view VISIVEL")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        for w, h, rotulo in [(1400, 900, "desktop"), (768, 1024, "tablet"), (390, 844, "celular")]:
            ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
            p = ctx.new_page()
            p.goto(f"{base}/#/home", wait_until="load")
            p.wait_for_timeout(8000)
            print(f"  ===== {rotulo} - {w}x{h} =====")
            for rota in ROTAS:
                p.evaluate(f"() => {{ location.hash = '{rota}'; }}")
                p.wait_for_timeout(4000)
                d = p.evaluate(JS)
                print(f"  --- {rota}  (view: {d['idDaView']}) ---")
                print(f"      textos cortados ...... {len(d['cortados'])}")
                for x in d["cortados"][:4]:
                    print(f"        {x['falta']:>4}px  <{x['tag']} class=\"{x['cls']}\">  "
                          f"{x['texto']!r}  ({x['tem']} -> precisa {x['precisa']})  ellipsis={x['ellipsis']}")
                print(f"      controles escondidos . {len(d['escondidos'])}")
                for x in d["escondidos"][:4]:
                    print(f"        {x['estado']:16} <{x['tag']} id=\"{x['id']}\">  {x['rotulo']!r}")
                print(f"      controles colados .... {len(d['colados'])}")
                for x in d["colados"][:4]:
                    print(f"        {x['dist']}px  entre {x['entre']}")
                print()
            ctx.close()
        b.close()
    print("=" * 78)
    print("  *e o numero so vale porque ela exige a VIEW VISIVEL - a versao 1 listava")
    print("   24 controles, e a maioria era de telas fechadas.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
