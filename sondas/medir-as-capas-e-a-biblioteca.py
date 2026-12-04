"""AS CAPAS E A BIBLIOTECA - os itens 8, 9 e 10, medidos juntos.

O QUE O OPERADOR RELATOU
=============================================================================
    8) "a playlist 'Piratas Ninjas e Saiyadins Gangsters' (145 faixas) tem capa no
        cabecalho, mas as outras (TESTE, Musicas curtidas) nao tem a capa real"

    9) "as capas ainda continuam genericas"

   10) "atualmente a biblioteca junta musicas curtidas com musicas baixadas"

**Os tres sao do mesmo lugar:** *a biblioteca, e o que ela sabe sobre cada playlist.*

O QUE ESTA SONDA MEDE
=============================================================================
**Ela pergunta ao `localStorage` - que e a fonte da verdade:**

    para cada playlist na biblioteca:
        tem `cover`?  tem `origin`?  de onde veio?
        quantas faixas, e quantas tem `artworkUrl`?

**E mede as tres coisas de uma vez:**

    8) quais playlists tem capa real, e quais nao tem
    9) de onde vem a capa (a origem, o preset, ou o app inventa uma)
   10) como a biblioteca separa (ou nao) curtidas de baixadas

**A PROVA NEGATIVA:** *ela le a chave de armazenamento **certa** - e devolve erro se
nao achar, em vez de dizer "0 playlists".* *Foi assim que a sonda dos recentes me
enganou uma vez.*
"""

import json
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


# **as chaves que o app usa** - eu NAO adivinho: eu listo todas e escolho
JS_CHAVES = """() => {
  const todas = Object.keys(localStorage);
  return {
    todas,
    candidatas: todas.filter(k => /library|biblioteca|playlist/i.test(k)),
    tamanhos: Object.fromEntries(todas.map(k => [k, (localStorage.getItem(k) || '').length])),
  };
}"""

JS_BIBLIOTECA = """(chave) => {
  const bruto = localStorage.getItem(chave);
  if (!bruto) return { erro: 'chave vazia: ' + chave };
  let dados;
  try { dados = JSON.parse(bruto); } catch (e) { return { erro: 'JSON invalido: ' + e.message }; }
  const lista = Array.isArray(dados) ? dados : (dados.playlists ?? dados.biblioteca ?? null);
  if (!Array.isArray(lista)) return { erro: 'nao e uma lista', tipo: typeof dados, campos: Object.keys(dados).slice(0, 12) };
  return {
    quantas: lista.length,
    playlists: lista.map(p => ({
      nome: p.nome ?? p.name ?? '(sem nome)',
      faixas: (p.faixas ?? p.tracks ?? []).length,
      capa: p.capa ?? p.cover ?? p.capaUrl ?? null,
      origem: p.origin?.url ?? p.origin?.provider ?? null,
      tipoOrigem: p.origin?.type ?? p.origin?.kind ?? null,
      // **o que a biblioteca sabe sobre a ORIGEM de cada playlist**
      campos: Object.keys(p).slice(0, 14),
    })),
  };
}"""

# e o que a TELA mostra: a capa do cabecalho, e os cartoes
JS_TELA = r"""() => {
  const hero = document.querySelector('.collection-hero, .playlist-hero, .library-hero');
  const capaHero = hero?.querySelector('img')?.src ?? null;
  const cartoes = [...document.querySelectorAll('.library-row, .playlist-card, .album-card')]
    .map(c => ({
      titulo: (c.querySelector('strong, h3, .titulo')?.textContent || '').trim().slice(0, 30),
      capa: c.querySelector('img')?.src?.slice(0, 90) ?? null,
      // **a capa e um gradiente nosso, ou uma imagem?**
      temImg: !!c.querySelector('img'),
    }));
  return {
    capaHero: capaHero?.slice(0, 90) ?? null,
    cartoes: cartoes.slice(0, 12),
    quantosCartoes: cartoes.length,
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  AS CAPAS E A BIBLIOTECA - os itens 8, 9 e 10")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(9000)

        # -------------------------------------------------------------------
        # 1. AS CHAVES - sem adivinhar
        # -------------------------------------------------------------------
        ch = p.evaluate(JS_CHAVES)
        print("  --- 1. as chaves do armazenamento ---")
        for k in ch["todas"]:
            marca = "  <<< candidata" if k in ch["candidatas"] else ""
            print(f"    {k:44} {ch['tamanhos'][k]:>8} chars{marca}")
        print()
        if not ch["candidatas"]:
            print("    ** nenhuma chave de biblioteca. A sonda nao vale.")
            return 2

        # -------------------------------------------------------------------
        # 2. A BIBLIOTECA - o que ela sabe de cada playlist
        # -------------------------------------------------------------------
        for chave in ch["candidatas"]:
            d = p.evaluate(JS_BIBLIOTECA, chave)
            print(f"  --- 2. a biblioteca em `{chave}` ---")
            if d.get("erro"):
                print(f"    {d['erro']}")
                continue
            print(f"    {d['quantas']} playlist(s)")
            for pl in d["playlists"]:
                print(f"      {pl['nome'][:34]:36} {pl['faixas']:>4} faixas  "
                      f"capa={'SIM' if pl['capa'] else 'NAO':>3}  origem={pl['origem']}")
                print(f"          campos: {', '.join(pl['campos'][:10])}")
            print()

        # -------------------------------------------------------------------
        # 3. E O QUE A TELA MOSTRA
        # -------------------------------------------------------------------
        p.evaluate("() => { location.hash = '#/library'; }")
        p.wait_for_timeout(4000)
        t = p.evaluate(JS_TELA)
        print("  --- 3. o que a TELA mostra na biblioteca ---")
        print(f"    capa do cabecalho: {t['capaHero']}")
        print(f"    {t['quantosCartoes']} cartao(oes)")
        for c in t["cartoes"][:8]:
            print(f"      {c['titulo'][:28]:30} temImg={c['temImg']!s:5} {c['capa']}")
        print()

        print("=" * 78)
        print("  *8) quais playlists tem capa real*")
        print("  *9) de onde a capa vem*")
        print("  *10) como a biblioteca separa curtidas de baixadas*")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
