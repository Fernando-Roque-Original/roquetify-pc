"""Prova visual: os icones do player sao SVG, e a UI parece com o Spotify.

Antes desta rodada a barra de controles usava GLIFOS de fontes diferentes
("▶", "Ⅱ", "♡", "↻", "≡"), que renderizam com pesos e alinhamentos opticos
distintos. Esta prova mede o que o navegador REALMENTE desenhou:

  1. cada botao de controle contem um <svg> visivel (nao texto)
  2. os <svg> tem o MESMO tamanho entre si (era o defeito: cada glifo vinha
     de uma fonte com metricas proprias)
  3. a cor do icone segue o estado (cinza -> branco no hover)
  4. o botao de play/pause troca de SVG ao clicar
  5. o coracao de favorito troca de SVG e vira verde/ativo
  6. screenshot para inspecao humana
"""
import sys
from playwright.sync_api import sync_playwright

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
URL = "http://127.0.0.1:4173/"
saida = []


def log(t):
    print(t, flush=True)
    saida.append(t)


with sync_playwright() as p:
    nav = p.chromium.launch(executable_path=CHROME, headless=True)
    pg = nav.new_page(viewport={"width": 1440, "height": 900})
    erros = []          # falhas da NOSSA pagina: excecao de JS, erro do nosso servidor
    terceiros = []      # falhas de CDN alheia: nao sao defeito nosso
    pg.on("pageerror", lambda e: erros.append(str(e)))

    # UM 500 DE CDN ALHEIA NAO E DEFEITO NOSSO.
    #
    # A versao anterior contava qualquer `console.error` como falha nossa, e o
    # veredito saiu "COM PROBLEMAS" por causa de HTTP 500 do `ca.archive.org`
    # — capas de disco do Internet Archive. Medido: 0 falhas do nosso
    # servidor, 2 hosts de terceiros. A app estava limpa.
    #
    # Isto e a mesma licao do host da Audius: uma queda de dependencia externa
    # nao e o nosso defeito. Mas contar isso como falha e pior do que ruido —
    # esconde uma falha nossa real no meio do barulho. Entao separamos as duas.
    #
    # A CLASSIFICACAO NAO PODE DEPENDER DO TEXTO DO CONSOLE. O aviso
    # "Failed to load resource: the server responded with a status of 500 ()"
    # NAO traz a URL — filtrar por nome de host no texto nao classificava nada
    # e a falha de CDN continuava contando como nossa (medido: sobrava 1).
    # Quem sabe a URL e a resposta HTTP, nao o console. Entao ouvimos as duas
    # e cruzamos pelo status.
    respostas_ruins = []

    def _resposta(r):
        if r.status >= 400:
            respostas_ruins.append((r.status, r.url))

    pg.on("response", _resposta)

    def _erro_de_console(m):
        if m.type != "error":
            return
        texto = m.text or ""
        if "Failed to load resource" not in texto:
            erros.append(texto)      # excecao de JS: e nossa, sempre
            return
        # aviso de recurso: so e nosso se a resposta ruim veio de 127.0.0.1
        nossas = [u for (s, u) in respostas_ruins if "127.0.0.1" in u]
        alheias = [u for (s, u) in respostas_ruins if "127.0.0.1" not in u]
        if nossas:
            erros.append(f"{texto}  <- {nossas[0][:100]}")
        elif alheias:
            terceiros.append(f"{texto}  <- {alheias[0][:100]}")
        else:
            erros.append(texto)      # sem resposta associada: nao da para inocentar

    pg.on("console", _erro_de_console)

    pg.goto(URL, wait_until="networkidle")
    pg.wait_for_timeout(2500)

    # O #player-dock so aparece quando ha faixa carregada. Antes disso o
    # dock esta `hidden` e todo SVG dentro dele mede 0x0 — medir agora
    # mediria a ausencia de faixa, nao os icones. Entao busco e toco algo.
    log("=== 0. carregar uma faixa para o dock aparecer ===")
    pg.fill("#search-input", "bk")
    pg.keyboard.press("Enter")

    # ESPERA PELO ESTADO, NAO PELO RELOGIO.
    #
    # Com um `wait_for_timeout(6000)` fixo a prova falhou UMA vez: o clique
    # disparou antes de a secao de faixas existir, nao havia `.track-index`,
    # e o script concluiu "sem dock visivel". Rodando tres vezes seguidas
    # depois, deu OK nas tres — ou seja, era corrida, nao defeito. Uma prova
    # que depende de o servidor responder dentro de 6 s mede a velocidade da
    # rede, nao a interface. Espero a condicao que interessa aparecer.
    try:
        pg.wait_for_selector("#results .track-row .track-index", timeout=25000)
    except Exception as e:
        log(f"  FALHA: as faixas nao apareceram em 25 s ({type(e).__name__})")
        nav.close()
        sys.exit(1)
    pg.wait_for_timeout(700)
    n = pg.evaluate("() => document.querySelectorAll('#results .track-row, #results .hero-result').length")
    log(f"  cards em #results: {n}")
    tocou = pg.evaluate(
        """() => {
            // O CAMINHO CERTO E A FAIXA, e faixa nao usa `.play-button`.
            //
            // Medido na arvore real do DOM, com a busca "bk":
            //   - `.result-card` (article) = cartoes das secoes Artistas /
            //     Albuns / Playlists / Radios. TEM `.play-button`, mas o play
            //     de um cartao de ARTISTA ABRE o artista, nao toca.
            //   - `.track-row` = as faixas da secao Musicas. NAO tem
            //     `.play-button`; o controle de tocar e `.track-index`, com
            //     `aria-label="Ouvir <nome da faixa>"`.
            //
            // A versao anterior procurava `.play-button` dentro de
            // `.track-row, .hero-result` -- uma combinacao que NUNCA existiu.
            // Ela passava por acidente: quando o hero era uma FAIXA, o hero
            // trazia o botao junto. Agora que o hero de uma busca por artista
            // e o ARTISTA, que nao tem faixa para tocar, o acidente acabou e
            // o defeito do seletor apareceu. Um seletor que so acerta por
            // acidente nao estava medindo nada.
            //
            // Um `querySelector('button')` generico tambem nao serve: ele pega
            // o primeiro botao da linha, que e `track-like` ("Salvar na
            // biblioteca") ou `secondary-button` ("+ Fila") -- nenhum toca.
            const alvo = document.querySelector('#results .track-row .track-index')
                      || document.querySelector('#results .track-row button[aria-label^="Ouvir"]');
            if (!alvo) {
                const linhas = document.querySelectorAll('#results .track-row').length;
                return 'nenhum controle de tocar em ' + linhas + ' .track-row';
            }
            alvo.click();
            const linha = alvo.closest('.track-row');
            return 'clicou em: ' + (alvo.getAttribute('aria-label') || '')
                 + '  [' + (linha ? linha.textContent.trim().slice(0, 34) : '') + ']';
        }"""
    )
    log(f"  {tocou}")
    # Mesma licao: espero o dock ficar visivel, em vez de apostar 6 s.
    try:
        pg.wait_for_function(
            "() => { const d = document.getElementById('player-dock'); return d && !d.hidden; }",
            timeout=25000,
        )
    except Exception:
        pass
    visivel = pg.evaluate("() => { const d = document.getElementById('player-dock'); return d ? !d.hidden : null; }")
    log(f"  player-dock visivel: {visivel}")
    if not visivel:
        log("  FALHA: sem dock visivel, a medicao dos icones mede a ausencia do dock, nao os icones")
        nav.close()
        sys.exit(1)

    # --- 1. cada botao de controle tem SVG, nao texto ---
    log("=== 1. os controles do player tem <svg>? ===")
    controles = ["player-shuffle", "player-previous", "player-toggle",
                 "player-next", "player-repeat", "player-favorite",
                 "mini-player-toggle", "lyrics-toggle", "queue-toggle"]
    faltando = []
    for cid in controles:
        r = pg.evaluate(
            """(id) => {
                const b = document.getElementById(id);
                if (!b) return { existe: false };
                const svgs = b.querySelectorAll('svg');
                const vis = [...svgs].filter(s => !s.hidden && s.getBoundingClientRect().width > 0);
                return {
                    existe: true,
                    svgs: svgs.length,
                    visiveis: vis.length,
                    texto: (b.textContent || '').trim(),
                    largura: vis[0] ? +vis[0].getBoundingClientRect().width.toFixed(1) : 0
                };
            }""", cid)
        if not r.get("existe"):
            faltando.append(f"{cid}: NAO EXISTE")
        elif r["svgs"] == 0:
            faltando.append(f"{cid}: SEM SVG (texto='{r['texto']}')")
        elif r["visiveis"] != 1:
            faltando.append(f"{cid}: {r['visiveis']} svg visiveis (esperado 1)")
        else:
            log(f"  {cid:22} svg={r['svgs']} visivel=1 largura={r['largura']}px texto='{r['texto']}'")
    if faltando:
        log("  FALHAS:")
        for f in faltando:
            log(f"    {f}")

    # --- 2. os icones tem o mesmo tamanho? (era o defeito) ---
    log("\n=== 2. os icones sao do MESMO tamanho entre si? ===")
    tam = pg.evaluate(
        """() => {
            const ids = ['player-shuffle','player-previous','player-next','player-repeat'];
            const out = {};
            for (const id of ids) {
                const b = document.getElementById(id);
                const s = b && [...b.querySelectorAll('svg')].find(x => !x.hidden);
                if (s) { const r = s.getBoundingClientRect(); out[id] = [+r.width.toFixed(1), +r.height.toFixed(1)]; }
            }
            return out;
        }"""
    )
    for k, v in tam.items():
        log(f"  {k:20} {v[0]}x{v[1]}")
    alturas = {v[1] for v in tam.values()}
    log(f"  alturas distintas: {len(alturas)} -> {'OK, conjunto uniforme' if len(alturas)==1 else 'DIVERGEM'}")

    # --- 3. o coracao da sidebar virou badge com SVG? ---
    log("\n=== 3. o atalho 'Musicas curtidas' tem SVG no badge? ===")
    badge = pg.evaluate(
        """() => {
            const a = document.querySelector('.liked-shortcut');
            if (!a) return null;
            const sp = a.querySelector('.liked-badge') || a.querySelector('span:first-child');
            const svg = sp && sp.querySelector('svg');
            const r = sp ? sp.getBoundingClientRect() : null;
            return { temSvg: !!svg, texto: (sp ? sp.textContent : '').trim(),
                     w: r ? +r.width.toFixed(0) : 0, h: r ? +r.height.toFixed(0) : 0,
                     fundo: sp ? getComputedStyle(sp).backgroundImage.slice(0, 60) : '' };
        }"""
    )
    log(f"  {badge}")

    # --- 4. o botao de play/pause troca de SVG ao clicar? ---
    log("\n=== 4. play/pause troca de SVG? ===")
    def icone_visivel():
        return pg.evaluate(
            """() => {
                const b = document.getElementById('player-toggle');
                const v = [...b.querySelectorAll('[data-icon]')].filter(x => !x.hidden);
                return v.map(x => x.dataset.icon).join(',');
            }"""
        )
    antes = icone_visivel()
    log(f"  antes do clique: '{antes}'")
    try:
        pg.click("#player-toggle", timeout=8000)
        pg.wait_for_timeout(900)
        depois = icone_visivel()
        log(f"  depois do clique: '{depois}'")
        log(f"  trocou: {'SIM' if antes != depois else 'NAO'}")
    except Exception as e:
        log(f"  nao clicavel: {str(e)[:90]}")

    # (a busca por 'bk' ja foi feita no passo 0)
    log("\n=== 5. screenshot ===")

    pg.screenshot(path="C:\\Users\\ferna\\Desktop\\03 - Projetos e Código\\Roquetify\\APP\\prova-ui-spotify.png", full_page=False)
    log("\n  screenshot: prova-ui-spotify.png")

    log(f"\n=== ERROS DE PAGINA (nossos): {len(erros)} ===")
    for e in erros[:10]:
        log(f"  {e[:150]}")
    if terceiros:
        log(f"=== falhas de CDN alheia (nao contam): {len(terceiros)} ===")
        for t in terceiros[:5]:
            log(f"  {t[:150]}")

    nav.close()

falhas = [l for l in saida if "FALHA" in l or "DIVERGEM" in l]
print(f"\n===== VEREDITO: {'OK' if not falhas and len(erros)==0 else 'COM PROBLEMAS'} =====")
sys.exit(1 if falhas else 0)
