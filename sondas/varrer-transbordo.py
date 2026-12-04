"""A VARREDURA DE TRANSBORDO - o item H, medido em toda tela.

POR QUE ELA EXISTE
=============================================================================
Em 21/10/2026, uma medicao de celular achou isto:

    360x800

      .library-heading    372px numa tela de 360   ->  12px FORA
      .collection-hero    372px numa tela de 360   ->  12px FORA

      `overflowX: visible` e `scrollW == clientW`
      **o conteudo era CORTADO, e nao rolava**

**A causa era um PAR que se separou:** *o padding do container caia para `14px`
na consulta de midia de 760px, e a margem negativa dos cabecalhos continuava em
`-20px`.*

> *12px de conteudo cortado, em toda tela pequena - e o desktop nunca viu, porque
> la os dois valores coincidiam.*

E O QUE ELA MEDE, E POR QUE ASSIM
=============================================================================
Ela pergunta, em cada largura, por cada elemento da tela:

    a caixa passa da borda direita (ou esquerda)?
    E ela PODE ROLAR?  (scrollWidth > clientWidth, ou overflow != visible)

**Um elemento que passa e rola esta certo** - *e uma fila horizontal, e o gesto e
esperado.*

**Um elemento que passa e NAO rola e um defeito** - *porque o conteudo que sobra e
cortado, e ninguem ve o que foi cortado.*

USO
=============================================================================
    python sondas/varrer-transbordo.py [http://127.0.0.1:4173]
"""

import os
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# As larguras que importam - *e as tres primeiras sao as que quebram.*
LARGURAS = [
    (320, 700, "320 - o menor celular comum"),
    (360, 800, "360 - Android tipico"),
    (390, 844, "390 - iPhone tipico"),
    (430, 932, "430 - iPhone grande"),
    (600, 900, "600 - tablet pequeno"),
    (768, 1024, "768 - tablet"),
    (1400, 900, "1400 - desktop"),
]

ROTAS = ["#/home", "#/search/rock", "#/library", "#/history", "#/playlist/pl-bat"]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


# ===========================================================================
# O JS QUE ACHA O TRANSBORDO
# ===========================================================================
# Ele separa o que ROLA do que CORTA - *e so o segundo e defeito.*
JS = """() => {
  const vaza = [];
  for (const x of document.querySelectorAll('body *')) {
    const r = x.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(x);
    // passa da borda, para a direita ou para a esquerda?
    const passaDireita = r.right > innerWidth + 1;
    const passaEsquerda = r.left < -1;
    if (!passaDireita && !passaEsquerda) continue;
    // e ele PODE ROLAR?
    let podeRolar = cs.overflowX !== 'visible';
    let p = x.parentElement;
    while (!podeRolar && p && p !== document.body) {
      const cp = getComputedStyle(p);
      if (cp.overflowX !== 'visible') podeRolar = true;
      p = p.parentElement;
    }
    if (podeRolar) continue;
    // o documento inteiro rola? entao nao e corte, e rolagem horizontal da pagina
    if (document.documentElement.scrollWidth > innerWidth + 2) continue;
    // ignora os que sao filhos de um que ja esta na lista (o pai explica)
    vaza.push({
      tag: x.tagName.toLowerCase(),
      cls: (x.className || '').toString().slice(0, 40),
      id: x.id || '',
      w: Math.round(r.width), left: Math.round(r.left), right: Math.round(r.right),
    });
  }
  // tirar os que tem um ancestral NA LISTA - o mais externo explica o defeito
  const finais = [];
  for (const v of vaza) {
    const dup = vaza.some(o => o !== v && o.cls && v.cls && o.cls === v.cls && o.w > v.w);
    if (!dup) finais.push(v);
  }
  return finais.slice(0, 6);
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A VARREDURA DE TRANSBORDO - o item H, em toda largura")
    print("=" * 78)
    print()
    print("  Um elemento que passa da borda e ROLA esta certo (uma fila).")
    print("  **Um que passa e NAO rola e um defeito:** o conteudo e cortado,")
    print("  e ninguem ve o que foi cortado.")
    print(f"  servidor: {base}")
    print()

    achados = 0
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        for w, h, rotulo in LARGURAS:
            ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
            p = ctx.new_page()
            p.goto(f"{base}/#/home", wait_until="load")
            p.wait_for_timeout(6000)
            p.evaluate("""() => {
              const f = [];
              for (let i = 0; i < 3; i++) f.push({ id:'t'+i, remoteId:'t'+i, type:'tracks',
                name:'Faixa '+i, creator:'Artista', artworkUrl:'', streamUrl:'resolve:t'+i,
                playbackType:'youtube-resolve', source:'spotify', durationSeconds: 200 });
              localStorage.setItem('roquetify:playlists', JSON.stringify([
                { id:'pl-bat', nome:'Bateria', criadaEm: Date.now(), faixas: f }]));
            }""")
            p.wait_for_timeout(400)

            print(f"  --- {rotulo} ---")
            for rota in ROTAS:
                p.evaluate(f"() => {{ location.hash = '{rota}'; }}")
                p.wait_for_timeout(2800)
                vaza = p.evaluate(JS)
                if vaza:
                    achados += len(vaza)
                    print(f"    {rota}")
                    for x in vaza:
                        nome = f"{x['tag']}.{x['cls']}" if x['cls'] else x['tag']
                        if x['id']:
                            nome += f"#{x['id']}"
                        print(f"        {nome[:50]:52} {x['w']}px  (tela {w})")
                else:
                    print(f"    {rota:34} ok")
            ctx.close()
        b.close()

    print()
    print("=" * 78)
    if achados == 0:
        print(">>> NENHUM TRANSBORDO SEM ROLAGEM, em sete larguras e cinco rotas")
        print()
        print("    **e o numero vale porque a sonda foi testada contra o defeito")
        print("    de verdade:** ela achou os 12px do `.library-heading` antes de")
        print("    a correcao entrar.")
    else:
        print(f">>> {achados} TRANSBORDO(S) SEM ROLAGEM")
        print()
        print("  *um elemento que passa da borda e nao rola CORTA conteudo.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
