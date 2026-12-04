"""A GRADE DE ALBUNS - quantos titulos cortam, com a regra atual e com as candidatas.

A CAUSA, MEDIDA
=============================================================================
    L237  .album-grid  { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 18px; }
    L239  .album-card  { padding: 14px; }
    L248  .album-copy strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    1018px de grid  ->  (1018 - 4*18) / 5 = 189px por coluna
    o card com padding 14 de cada lado     = 161px para o texto
    e 'Eu Nao Sou Terapia (Ao Vivo)' precisa 221px       <- 60px a mais

**`repeat(5, ...)` fixa cinco colunas em QUALQUER largura.** *E com `minmax(0, 1fr)`
a coluna encolhe abaixo do conteudo, e o texto corta com reticencias - de proposito.*

> *Mas com `1018px` de grid, `5 x 189 = 945` - **sobram 149px**, e os titulos
> continuam cortados.* **A largura que sobra nao chega ao card.**

O QUE ESTA SONDA FAZ
=============================================================================
**Ela MEDE as quatro candidatas, na mesma pagina, sem eu escolher no escuro:**

    A) repeat(5, minmax(0, 1fr))          o que esta hoje
    B) repeat(auto-fill, minmax(170px, 1fr))
    C) repeat(auto-fill, minmax(200px, 1fr))
    D) repeat(auto-fit, minmax(170px, 1fr))

**E o numero que decide e: quantos titulos deixam de cortar em cada uma.**

*Ela troca a regra no navegador, re-mede, e devolve a original no fim.*
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CANDIDATAS = [
    ("A) hoje - repeat(5, minmax(0, 1fr))", "repeat(5, minmax(0, 1fr))"),
    ("B) auto-fill 170px", "repeat(auto-fill, minmax(170px, 1fr))"),
    ("C) auto-fill 200px", "repeat(auto-fill, minmax(200px, 1fr))"),
    ("D) auto-fit 170px", "repeat(auto-fit, minmax(170px, 1fr))"),
]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


# **A MEDICAO** - quantos cortam, e quanto falta em cada um
JS = r"""() => {
  const grade = document.querySelector('.album-grid');
  if (!grade) return { erro: 'sem .album-grid' };
  const r = grade.getBoundingClientRect();
  const colunas = getComputedStyle(grade).gridTemplateColumns.split(' ').filter(Boolean);
  const cortados = [];
  for (const card of grade.querySelectorAll('.album-card')) {
    const strong = card.querySelector('.album-copy strong');
    if (!strong) continue;
    const falta = strong.scrollWidth - strong.clientWidth;
    if (falta > 1) cortados.push({ texto: strong.textContent.trim().slice(0, 30), falta: Math.round(falta) });
  }
  const larguraCard = grade.querySelector('.album-card')?.getBoundingClientRect().width;
  return {
    larguraGrade: Math.round(r.width),
    colunas: colunas.length,
    larguraColuna: colunas.length ? Math.round(parseFloat(colunas[0])) : null,
    larguraCard: larguraCard ? Math.round(larguraCard) : null,
    cards: grade.querySelectorAll('.album-card').length,
    cortados: cortados.length,
    pior: cortados.sort((a, b) => b.falta - a.falta)[0] || null,
  };
}"""

JS_TROCAR = r"""(valor) => {
  const grade = document.querySelector('.album-grid');
  if (!grade) return false;
  grade.dataset.regraOriginal = grade.style.gridTemplateColumns || '';
  grade.style.gridTemplateColumns = valor;
  return getComputedStyle(grade).gridTemplateColumns;
}"""

JS_RESTAURAR = r"""() => {
  const grade = document.querySelector('.album-grid');
  if (!grade) return false;
  grade.style.gridTemplateColumns = '';
  delete grade.dataset.regraOriginal;
  return true;
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A GRADE DE ALBUNS - quantos titulos cortam, em cada regra")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        for w, rotulo in [(1400, "desktop"), (1024, "notebook"), (768, "tablet")]:
            ctx = b.new_context(viewport={"width": w, "height": 900})
            p = ctx.new_page()
            p.goto(f"{base}/#/home", wait_until="load")
            p.wait_for_timeout(8000)
            print(f"  ===== {rotulo} - {w}px =====")
            for nome, valor in CANDIDATAS:
                p.evaluate(JS_TROCAR, valor)
                p.wait_for_timeout(300)
                d = p.evaluate(JS)
                if d.get("erro"):
                    print(f"    {nome:36} {d['erro']}")
                    continue
                pior = d["pior"]
                detalhe = f"pior: {pior['texto']!r} -{pior['falta']}px" if pior else "nada corta"
                print(f"    {nome:36} {d['colunas']:>2} col x {str(d['larguraColuna']):>5}px  "
                      f"card {str(d['larguraCard']):>5}px  {d['cards']:>2} cards  "
                      f"cortam {d['cortados']:>2}   {detalhe}")
            p.evaluate(JS_RESTAURAR)
            ctx.close()
            print()
        b.close()
    print("=" * 78)
    print("  *o numero que decide e a coluna `cortam` - e nao o tamanho do card.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
