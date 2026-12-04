"""ONDE O `artworkUrl` SE PERDE - do localStorage ate o cartao.

O QUE FALHOU
=============================================================================
A correcao da capa existe nos modulos, a suite passa `1581/1581`, os `?v=`
subiram nos cinco lugares - **e a tela nao mudou:**

    COM capa nas faixas .... capa=True   CERTO
    COM o campo ............ capa=False  ** ERRADO **
    SEM capa ............... capa=False  CERTO

> *A playlist que tem SO o campo `artworkUrl` (e nenhuma faixa com capa) caiu
> no `<svg>`.* **Isso prova que o `app.js` NAO le o `lista.artworkUrl` — e nao
> que o `?v=` esteja velho, porque eu subi e nao mudou.**

O QUE ESTA SONDA MEDE
=============================================================================
**Ela pergunta ao NAVEGADOR, em tres pontos do caminho:**

    1. o `localStorage`      -> o campo esta la?
    2. a FUNCAO do modulo    -> o `app.js` carregou o modulo novo?
    3. o `lista` do cartao   -> o objeto que chega ao desenho tem o campo?

**A PROVA NEGATIVA:** *ela le o `localStorage` ANTES e DEPOIS de a pagina
carregar.* *Se o campo desaparecer entre os dois, alguem o esta apagando —
e o suspeito tem nome: `sanearPlaylists`.*
"""

import json
import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CAPA = "https://i.scdn.co/image/ab67616d00001e02569c9bd53261cc7313fbc7bd"

PLANTA = [{
    "id": "p-diagnostico", "nome": "DIAGNOSTICO",
    "criadaEm": "2026-10-21T00:00:00.000Z",
    "artworkUrl": CAPA,
    "faixas": [{"id": "t1", "name": "Sem capa", "creator": "X",
                "streamUrl": "ytmusic:aaaaaaaaaaa"}],
}]

JS_PLANTAR = """(lista) => {
  const atual = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]')
    .filter((p) => p.id !== 'p-diagnostico');
  localStorage.setItem('roquetify:playlists', JSON.stringify([...atual, ...lista]));
  return JSON.parse(localStorage.getItem('roquetify:playlists'))
    .find((p) => p.id === 'p-diagnostico');
}"""

JS_LER_STORAGE = """() => {
  const lista = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  const p = lista.find((x) => x.id === 'p-diagnostico');
  return { achou: !!p, campos: p ? Object.keys(p) : [], artworkUrl: p?.artworkUrl ?? null,
           total: lista.length };
}"""

# **o que o modulo exporta, visto DE DENTRO da pagina**
JS_MODULO = """async () => {
  // o mesmo caminho de import que o app.js usa
  const url = [...document.querySelectorAll('script[src*="app.js"]')]
    .map((s) => s.getAttribute('src'))[0] || './src/app.js?v=89';
  const base = url.replace(/app\\.js.*$/, '');
  try {
    const m = await import(`${base}playlists.mjs?v=74`);
    return { ok: true, tem: typeof m.capaDaPlaylist, exporta: Object.keys(m).slice(0, 24) };
  } catch (e) {
    return { ok: false, erro: String(e).slice(0, 120) };
  }
}"""

# **e o que o cartao recebe**: le o DOM e o atributo do botao
JS_CARTAO = """() => {
  const c = [...document.querySelectorAll('.playlist-card')]
    .find((x) => (x.querySelector('.playlist-card-name')?.textContent || '').includes('DIAGNOSTICO'));
  if (!c) return { achou: false };
  return {
    achou: true,
    id: c.dataset.playlistId,
    temImg: !!c.querySelector('img'),
    src: c.querySelector('img')?.getAttribute('src')?.slice(0, 60) || null,
    temSvg: !!c.querySelector('svg'),
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  ONDE O `artworkUrl` SE PERDE")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(7000)

        # -------------------------------------------------------------------
        # 1. PLANTA, e confirma que o campo esta la
        # -------------------------------------------------------------------
        gravado = p.evaluate(JS_PLANTAR, PLANTA)
        print("  --- 1. o `localStorage`, depois de plantar ---")
        print(f"    campos: {gravado.get('campos')}")
        print(f"    artworkUrl: {str(gravado.get('artworkUrl'))[:60]}")
        print()

        # -------------------------------------------------------------------
        # 2. O MODULO - a pagina carrega o novo?
        # -------------------------------------------------------------------
        mod = p.evaluate(JS_MODULO)
        print("  --- 2. o modulo `playlists.mjs?v=74`, importado DE DENTRO da pagina ---")
        if mod.get("ok"):
            print(f"    `capaDaPlaylist` e {mod['tem']}")
            print(f"    exporta: {', '.join(mod['exporta'][:12])}")
        else:
            print(f"    ** o import falhou: {mod.get('erro')}")
        print()

        # -------------------------------------------------------------------
        # 3. RECARREGA - e ai o `readPlaylists` roda
        # -------------------------------------------------------------------
        p.reload(wait_until="load")
        p.wait_for_timeout(6000)
        p.evaluate("() => { location.hash = '#/library'; }")
        p.wait_for_timeout(5000)

        depois = p.evaluate(JS_LER_STORAGE)
        print("  --- 3. o `localStorage`, DEPOIS de a pagina carregar ---")
        print(f"    achou a playlist: {depois['achou']}   (total {depois['total']})")
        print(f"    campos: {depois['campos']}")
        print(f"    artworkUrl: {str(depois['artworkUrl'])[:60]}")
        print()
        if depois["achou"] and "artworkUrl" not in depois["campos"]:
            print("    ** O CAMPO FOI APAGADO NA CARGA. O suspeito e o `sanearPlaylists`.")
        elif depois["achou"]:
            print("    o campo SOBREVIVEU a carga.")
        print()

        # -------------------------------------------------------------------
        # 4. E O CARTAO
        # -------------------------------------------------------------------
        cartao = p.evaluate(JS_CARTAO)
        print("  --- 4. o cartao na tela ---")
        if not cartao.get("achou"):
            print("    ** o cartao nao apareceu. A medicao nao vale.")
        else:
            print(f"    id={cartao['id']}  temImg={cartao['temImg']}  temSvg={cartao['temSvg']}")
            print(f"    src={cartao['src']}")
        print()

        print("=" * 78)
        if not cartao.get("achou"):
            print(">>> NAO CONCLUO: o cartao nao foi encontrado.")
        elif cartao["temImg"]:
            print(">>> O CARTAO MOSTRA CAPA. A correcao chegou.")
        elif depois["achou"] and "artworkUrl" in depois["campos"]:
            print(">>> O CAMPO ESTA NO STORAGE E O CARTAO NAO O LE.")
            print("    ** Entao o defeito e no `app.js` — e nao no cache nem no saneador.**")
        else:
            print(">>> O CAMPO NAO SOBREVIVE A CARGA. *O defeito esta antes do desenho.*")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
