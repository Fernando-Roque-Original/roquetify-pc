"""A CAPA NA TELA - o antes e o depois, olhando o cartao.

O QUE EU CORRIGI
=============================================================================
    playlists.mjs   `playlistDeImport` agora GUARDA a capa (`artworkUrl`),
                    derivada da primeira faixa que tem uma.

    app.js:1977     o cartao consulta `lista.artworkUrl` ANTES de derivar.

**O teste prova a funcao. Esta sonda prova a TELA** - *que e a regra do metodo:
"medir que a tela responde nao e medir que a tela esta boa".*

O QUE ELA MEDE
=============================================================================
1. **planta uma playlist com capa** no `localStorage` (uma faixa com
   `artworkUrl`), e **uma sem capa**;
2. abre a biblioteca, e le **cada cartao**:
   *o `src` do `<img>`, o `background-image`, e se ha `<svg>`;*
3. e diz, por cartao: **tem capa de imagem, ou caiu no generico.**

**A PROVA NEGATIVA:** *a playlist que eu planto SO com o campo `artworkUrl`
(e sem capa em faixa nenhuma) tem de mostrar capa.*
*Se ela mostrar o `<svg>`, o `app.js` nao esta lendo o campo — e a correcao nao
chegou a tela.*

**E ela NAO grava na biblioteca do operador:** *usa um contexto novo do
Playwright, com `localStorage` proprio.*
"""

import json
import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CAPA = "https://i.scdn.co/image/ab67616d00001e02569c9bd53261cc7313fbc7bd"

# **as tres playlists do experimento** - e o que CADA UMA prova
PLANTA = [
    {
        "nome": "COM cAPITA nas faixas",
        "nota": "o caso normal: as faixas tem artworkUrl, e a lista deriva",
        "playlist": {
            "id": "p-teste-faixas", "nome": "COM capa nas faixas",
            "criadaEm": "2026-10-21T00:00:00.000Z",
            "faixas": [{"id": "t1", "name": "Welcome To Jamrock", "creator": "Damian Marley",
                        "artworkUrl": CAPA, "streamUrl": "ytmusic:aaaaaaaaaaa"}],
        },
    },
    {
        "nome": "COM o CAMPO artworkUrl e SEM capa nas faixas",
        "nota": "ESTA E A PROVA NEGATIVA: so o campo novo pode dar capa a ela",
        "playlist": {
            "id": "p-teste-campo", "nome": "COM o campo",
            "criadaEm": "2026-10-21T00:00:00.000Z",
            "artworkUrl": CAPA,
            "faixas": [{"id": "t2", "name": "Sem capa nenhuma", "creator": "Ninguem",
                        "streamUrl": "ytmusic:bbbbbbbbbbb"}],
        },
    },
    {
        "nome": "SEM capa nenhuma",
        "nota": "o generico: nem campo, nem faixa. Aqui o <svg> e o esperado",
        "playlist": {
            "id": "p-teste-vazia", "nome": "SEM capa",
            "criadaEm": "2026-10-21T00:00:00.000Z",
            "faixas": [{"id": "t3", "name": "Nada", "creator": "Ninguem",
                        "streamUrl": "ytmusic:ccccccccccc"}],
        },
    },
]

JS_PLANTAR = """(lista) => {
  const atual = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  localStorage.setItem('roquetify:playlists', JSON.stringify([...atual, ...lista]));
  return JSON.parse(localStorage.getItem('roquetify:playlists')).length;
}"""

JS_LER = """() => {
  const cartoes = [...document.querySelectorAll('.playlist-card')];
  return cartoes.map((c) => {
    const img = c.querySelector('img');
    const svg = c.querySelector('svg');
    const art = c.querySelector('.playlist-card-art');
    const cs = art ? getComputedStyle(art) : null;
    return {
      nome: (c.querySelector('.playlist-card-name')?.textContent || '').trim(),
      temImg: !!img,
      src: img?.getAttribute('src')?.slice(0, 60) || null,
      // **a imagem carregou de verdade?** - largura natural > 0
      carregou: img ? img.naturalWidth > 0 : null,
      temSvg: !!svg,
      fundo: cs?.backgroundImage?.slice(0, 40) || null,
    };
  });
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A CAPA NA TELA - o cartao da biblioteca, medido")
    print("=" * 78)
    print()
    print("  *o teste prova a funcao. Esta sonda prova a TELA.*")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:110]))
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(7000)

        # **planta** as tres, num contexto proprio
        n = p.evaluate(JS_PLANTAR, [x["playlist"] for x in PLANTA])
        print(f"  plantei 3 playlists (o storage agora tem {n})")

        p.evaluate("() => { location.hash = '#/library'; }")
        p.wait_for_timeout(5000)
        p.reload(wait_until="load")
        p.wait_for_timeout(7000)
        p.evaluate("() => { location.hash = '#/library'; }")
        p.wait_for_timeout(5000)

        cartoes = p.evaluate(JS_LER)
        print(f"  {len(cartoes)} cartao(oes) na biblioteca")
        print()

        por_nome = {c["nome"]: c for c in cartoes}
        for x in PLANTA:
            alvo = x["playlist"]["nome"]
            c = por_nome.get(alvo)
            print(f"  ===== {x['nome']} =====")
            print(f"    {x['nota']}")
            if not c:
                print(f"    ** o cartao '{alvo}' NAO apareceu. A medicao nao vale.")
                print()
                continue
            print(f"    temImg={c['temImg']}  carregou={c['carregou']}  temSvg={c['temSvg']}")
            if c["src"]:
                print(f"    src={c['src']}…")
            if c["fundo"]:
                print(f"    fundo={c['fundo']}…")
            if c["temImg"]:
                print(f"    ** MOSTRA CAPA **")
            else:
                print(f"    caiu no generico ({'svg' if c['temSvg'] else 'nada'})")
            print()

        # -----------------------------------------------------------------------
        # O VEREDITO
        # -----------------------------------------------------------------------
        print("=" * 78)
        esperado = {
            "COM capa nas faixas": True,
            "COM o campo": True,          # <<< a prova negativa
            "SEM capa": False,
        }
        ok = True
        for nome, deveTerCapa in esperado.items():
            c = por_nome.get(nome)
            tem = bool(c and c["temImg"] and c["carregou"])
            certo = tem == deveTerCapa
            ok = ok and certo
            marca = "CERTO" if certo else "** ERRADO **"
            print(f"    {nome:34} capa={str(tem):5} devia={str(deveTerCapa):5} {marca}")
        print()
        if ok:
            print(">>> O CAMPO `artworkUrl` CHEGA A TELA.")
            print("    *A 'COM o campo' tem capa sem nenhuma faixa ter — e a prova")
            print("    de que o app.js le o campo, e nao so deriva.*")
        else:
            print(">>> ALGO NAO CHEGOU. *A correcao esta no modulo, e nao na tela.*")
        if erros:
            print(f"    e {len(erros)} erro(s) de pagina: {erros[:2]}")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
