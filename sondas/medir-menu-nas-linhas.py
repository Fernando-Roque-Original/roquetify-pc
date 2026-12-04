#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TODA LINHA COM ACOES TEM BOTAO DE MENU — e o menu ABRE.

Medido com o app no navegador, nas TRES rotas que desenham uma faixa:

    biblioteca (curtidas)  ->  `renderLibrary`
    playlist               ->  `listaDeFaixas`
    historico              ->  `makeTrackRow`

O QUE ESTE SCRIPT CONFERE, e nao so a contagem:
  1. toda linha tem o botao `...`;
  2. **o menu ABRE ao clicar nele** — a contagem sozinha mente;
  3. e o relatorio de fontes aparece dentro do menu quando a faixa tem um.

POR QUE O PASSO 2 EXISTE: na primeira versao desta sonda, a playlist tinha 4
botoes e o menu NAO abria — e a contagem dizia "ok". **Um botao que existe e
nao responde e indistinguivel de um botao ausente** para quem usa.
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4201"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

SEMEAR = """
try {
  const item = (n) => ({
    id: 't' + n, entryId: 't' + n, name: 'Faixa ' + n, creator: 'Artista',
    source: 'audius', playbackType: 'audio', playbackScope: 'full',
    streamUrl: 'https://e.invalid/' + n + '.mp3', durationSeconds: 200,
    duration: 200,
    fontes: { pedido: { titulo: 'Faixa ' + n, artista: 'Artista', duracaoSegundos: 200 },
      escolhida: { fonte: 'audius', id: 'id:' + n, duracaoSegundos: 200, motivo: 'escolhida',
                   explicacao: 'foi a escolhida' },
      candidatas: [{ fonte: 'audius', id: 'id:' + n, duracaoSegundos: 200, pontuacao: null,
                     motivo: 'escolhida', explicacao: 'foi a escolhida' }],
      total: 1, recusadas: 0, contemCredencial: false, contemUrlAssinada: false },
  });
  const lista = [item(1), item(2)];
  localStorage.setItem('roquetify:favorites', JSON.stringify(lista));
  localStorage.setItem('roquetify:playlists', JSON.stringify([
    { id: 'pl-1', nome: 'Playlist', criadaEm: '2026-10-20T00:00:00.000Z', faixas: lista },
  ]));
  localStorage.setItem('roquetify:playback-history', JSON.stringify(
    lista.map((f, i) => ({ ...f, playedAt: Date.now() - i * 1000 }))));
} catch (e) {}
"""

ROTAS = [("#/library", "biblioteca"), ("#/playlist/pl-1", "playlist"), ("#/history", "historico")]

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)

    resultados = {}
    for rota, nome in ROTAS:
        # =====================================================================
        # UMA PAGINA NOVA POR ROTA — e isto e correcao de INSTRUMENTO
        # =====================================================================
        # A primeira versao reusava a mesma pagina e apertava Escape entre as
        # rotas. Medido: a playlist dava `abre=False` e o historico tambem,
        # enquanto um diagnostico da MESMA pagina mostrava o menu abrindo com
        # **8 filhos e 230x317 px**.
        #
        # **A sonda reprovava um app que funcionava.** O estado da rota anterior
        # (menu ja aberto, foco movido pelo Escape, listeners acumulados)
        # contaminava a medicao seguinte.
        #
        # E o mesmo erro que o cofre registra em `sondas/limpar-estado.js`:
        # *uma sonda que mede o app "do zero" mede um app que ninguem usa* —
        # e a reciproca tambem vale: uma sonda que mede o app "sujo" mede um
        # estado que ninguem tem.
        pagina = b.new_page(viewport={"width": 1400, "height": 900})
        pagina.add_init_script(SEMEAR)
        pagina.goto(f"{URL}/{rota}", wait_until="load")
        pagina.wait_for_timeout(2200)

        d = pagina.evaluate("""() => ({
          linhas: document.querySelectorAll('.library-row, .track-row').length,
          botoes: document.querySelectorAll('.track-more').length,
        })""")

        abriu = False
        temRelatorio = None
        if d["botoes"]:
            try:
                pagina.locator(".track-more").first.scroll_into_view_if_needed(timeout=3000)
                # O ESTADO ANTES, para nao confundir "ja estava aberto" com
                # "abriu agora".
                antes = pagina.evaluate(
                    "() => document.getElementById('track-context-menu').hidden")
                pagina.locator(".track-more").first.click(timeout=3000)
                pagina.wait_for_timeout(600)
                depois = pagina.evaluate("""() => {
                  const m = document.getElementById('track-context-menu');
                  const r = m.getBoundingClientRect();
                  return { hidden: m.hidden, filhos: m.children.length,
                           largura: Math.round(r.width), altura: Math.round(r.height) };
                }""")
                abriu = bool(antes) and not depois["hidden"] and depois["filhos"] > 0 and depois["largura"] > 0
                temRelatorio = pagina.evaluate(
                    "() => Boolean(document.querySelector('#track-context-menu .context-menu-info'))")
            except Exception:
                abriu = False

        resultados[nome] = {**d, "abre": abriu, "temRelatorio": temRelatorio}
        pagina.close()

    b.close()

print("=" * 74)
print("TODA LINHA TEM BOTAO, E O MENU ABRE")
print("=" * 74)
for nome, d in resultados.items():
    print(f"  {nome:12} linhas={d['linhas']:>2}  botoes={d['botoes']:>2}  "
          f"abre={str(d['abre']):5}  relatorio={d['temRelatorio']}")
print()

falhas = []
for nome, d in resultados.items():
    if d["linhas"] == 0:
        falhas.append(f"{nome}: nenhuma linha renderizou — a sonda nao mediu nada")
        continue
    if d["botoes"] < d["linhas"]:
        falhas.append(f"{nome}: {d['botoes']} botoes para {d['linhas']} linhas — falta botao")
    if not d["abre"]:
        falhas.append(f"{nome}: o botao existe mas o menu NAO abre")
    if d["temRelatorio"] is False:
        falhas.append(f"{nome}: o menu abriu sem o relatorio de fontes")

print("=" * 74)
if falhas:
    print(f">>> {len(falhas)} PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)
print(">>> AS TRES ROTAS: botao em toda linha, menu abre, relatorio presente")
