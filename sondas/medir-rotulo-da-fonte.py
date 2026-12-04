"""O ROTULO DA FONTE - dois lugares, duas respostas.

O QUE O OPERADOR VIU (print de 21/10/2026)
=============================================================================
A MESMA faixa, em dois lugares, com fontes diferentes:

    na LISTA:    "Fran's Cafe / Froid     Deezer - resolver ao tocar"
    no PLAYER:   "Fran's Cafe / Froid     YouTube - busca direta"

**E o texto da lista esta FORA DE ESQUADRO** em relacao ao do player: *o `Deezer`
comeca mais a esquerda que o `YouTube`, porque o texto do YouTube e mais longo e a
coluna e dimensionada pelo conteudo.*

O QUE ESTA SONDA MEDE
=============================================================================
1. **o dado** - o que a faixa guarda: `source`, `playbackType`, `resolvedFrom`,
   `streamUrl`. *A lista e o player leem campos diferentes?*
2. **a tela** - o `left` de cada rotulo, para provar o desalinhamento com numero.

**Ela nao chuta: ela le o `localStorage` e o DOM.**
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


JS_DADO = """() => {
  const bruto = localStorage.getItem('roquetify:playlists') || '[]';
  let pls = [];
  try { pls = JSON.parse(bruto); } catch (e) { return { erro: 'nao parseou' }; }
  const linhas = [];
  for (const pl of pls) {
    for (const f of (pl.faixas || []).slice(0, 3)) {
      linhas.push({
        playlist: pl.nome,
        nome: f.name,
        creator: f.creator,
        // **os campos que decidem o rotulo**
        source: f.source || null,
        playbackType: f.playbackType || null,
        resolvedFrom: f.resolvedFrom || null,
        provider: f.provider || null,
        temStream: !!f.streamUrl,
        streamUrl: String(f.streamUrl || '').slice(0, 44),
        // e as chaves todas, para eu ver o que existe
        chaves: Object.keys(f).sort().join(','),
      });
    }
  }
  return { playlists: pls.length, linhas };
}"""

JS_TELA = """() => {
  const acha = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { texto: el.textContent.replace(/\\s+/g, ' ').trim().slice(0, 44),
             left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) };
  };
  // na lista: o rotulo da fonte de uma linha
  const linha = document.querySelector('.library-row');
  const fonteLinha = linha ? [...linha.querySelectorAll('*')]
    .find(x => /deezer|youtube|spotify|soundcloud|resolver ao tocar|busca direta/i.test(x.textContent)
               && x.children.length === 0) : null;
  const r1 = fonteLinha ? fonteLinha.getBoundingClientRect() : null;
  // no player: o rotulo do dock
  const dock = document.querySelector('.player-dock');
  const fonteDock = dock ? [...dock.querySelectorAll('*')]
    .find(x => /deezer|youtube|spotify|soundcloud|busca direta/i.test(x.textContent)
               && x.children.length === 0) : null;
  const r2 = fonteDock ? fonteDock.getBoundingClientRect() : null;
  return {
    naLista: r1 ? { texto: fonteLinha.textContent.trim().slice(0, 40),
                    left: Math.round(r1.left), right: Math.round(r1.right) } : null,
    noPlayer: r2 ? { texto: fonteDock.textContent.replace(/\\s+/g,' ').trim().slice(0, 40),
                     left: Math.round(r2.left), right: Math.round(r2.right) } : null,
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O ROTULO DA FONTE - o dado, e o alinhamento na tela")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(8000)

        d = p.evaluate(JS_DADO)
        print(f"  --- O DADO: {d.get('playlists')} playlist(s) no localStorage ---")
        for l in d.get('linhas', [])[:6]:
            print(f"    {l['nome'][:28]:30} ({l['creator'][:14]})")
            print(f"        source={l['source']!r}  playbackType={l['playbackType']!r}  "
                  f"resolvedFrom={l['resolvedFrom']!r}")
            print(f"        tem stream: {l['temStream']}  {l['streamUrl']!r}")
            print(f"        as chaves: {l['chaves']}")
        if d.get('erro'):
            print(f"    ERRO: {d['erro']}")
        print()

        t = p.evaluate(JS_TELA)
        print("  --- A TELA: onde cada rotulo comeca ---")
        for onde in ['naLista', 'noPlayer']:
            v = t.get(onde)
            if v:
                print(f"    {onde:9} left={v['left']:>5}  right={v['right']:>5}  {v['texto']!r}")
            else:
                print(f"    {onde:9} (nao achei rotulo)")
        if t.get('naLista') and t.get('noPlayer'):
            dif = t['naLista']['left'] - t['noPlayer']['left']
            print()
            print(f"    >>> a diferenca de alinhamento: {dif}px")
            if dif != 0:
                print(f"        **os dois rotulos NAO comecam no mesmo X** - "
                      f"o da lista esta {abs(dif)}px {'a esquerda' if dif < 0 else 'a direita'}")
        ctx.close()
        b.close()

    print("=" * 78)


if __name__ == "__main__":
    main()
