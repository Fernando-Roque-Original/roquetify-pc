"""A IMPORTACAO - clicando no botao certo, e ouvindo o `notify`.

O ERRO DA VERSAO 1
=============================================================================
Ela disparava `input` e `change` no `#spotify-link`, e **as seis entradas nao
produziram reacao alguma** - *nem `aria-invalid`, nem mensagem, nem botao
desabilitado.*

**E o codigo explica:** *o `input.addEventListener('input', ...)` so faz
`cancel(); clearPreview();`.* **A validacao esta no CLIQUE.**

    qol-ui.mjs:474   inspect.addEventListener('click', async () => {
    qol-ui.mjs:486     if (!text) throw new Error('Cole um link ou selecione um arquivo.');
    qol-ui.mjs:503     if (!selected && /^(?:https?:|spotify:)/i.test(text))
                         throw new Error('Use um link de playlist do YouTube, Spotify,
                         Deezer, SoundCloud ou Bandcamp. Links de faixas e de perfis
                         nao sao playlists.');
    qol-ui.mjs:495     if (reference.provider === 'spotify') {
                         if (!token && !publicPreview && !await refreshConnection())
                           throw new Error('Clique Conectar Spotify para ler a lista
                           completa pelo link, sem copiar token.');

> *A reacao existe - e ela esta no botao.*

O QUE ESTA VERSAO MEDE
=============================================================================
1. **instrumenta o `notify`** - *todos os caminhos de erro passam por ele, e a
   mensagem exata aparece sem eu depender de onde ela e desenhada;*
2. **clica no `#inspect`** de verdade, com cada entrada;
3. e captura: *a mensagem, o `status`, o `aria-invalid`, e o erro de console.*

**E ela NAO clica em "Importar para biblioteca"** - *isso gravaria na biblioteca do
operador.* **So o `inspect`, que e a leitura.*
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ENTRADAS = [
    ("", "campo vazio"),
    ("isto nao e um link", "texto qualquer"),
    ("https://exemplo.com/playlist/123", "link de um host desconhecido"),
    ("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT", "link de uma FAIXA do Spotify"),
    ("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M", "link de PLAYLIST do Spotify"),
    ("https://www.youtube.com/playlist?list=PLrAXtmRdnEQy6nuLMHjMZOz59Oq8E9DCZ", "link de playlist do YouTube"),
    ("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M", "URI do Spotify"),
]


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A IMPORTACAO - clicando no `#inspect`, e ouvindo o `notify`")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(("pageerror", str(e)[:120])))
        p.on("console", lambda m: erros.append(("console", m.text[:120])) if m.type == "error" else None)
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(8000)

        # -------------------------------------------------------------------
        # ABRIR O DIALOGO DE IMPORTAR
        # -------------------------------------------------------------------
        aberto = p.evaluate("""() => {
          const b = document.getElementById('playlist-import-open')
                  || document.querySelector('[data-opens="playlist-import"]')
                  || [...document.querySelectorAll('button')].find(x => /importar/i.test(x.textContent) && x.offsetParent);
          if (b) { b.click(); return b.id || b.textContent.trim().slice(0, 20); }
          return false;
        }""")
        p.wait_for_timeout(2000)
        print(f"  abriu o dialogo de importar: {aberto!r}")

        # **instrumenta o `notify`** - o toast do app
        p.evaluate("""() => {
          window.__notificacoes = [];
          const alvo = document.getElementById('toast');
          if (!alvo) return;
          // **e o proprio elemento do toast**, que e o que a pessoa ve
          new MutationObserver(() => {
            if (!alvo.hidden && alvo.textContent.trim()) {
              window.__notificacoes.push(alvo.textContent.trim().slice(0, 160));
            }
          }).observe(alvo, { childList: true, characterData: true, subtree: true, attributes: true });
        }""")

        # e o campo de importar
        campo = p.evaluate("""() => {
          const e = document.getElementById('playlist-import-link') || document.querySelector('dialog[open] input[type="text"]');
          return e ? e.id : null;
        }""")
        print(f"  o campo de link: #{campo}")
        print()

        # -------------------------------------------------------------------
        # E CADA ENTRADA
        # -------------------------------------------------------------------
        for valor, rotulo in ENTRADAS:
            p.evaluate("() => { window.__notificacoes = []; }")
            antes = len(erros)
            p.evaluate("""([id, v]) => {
              const e = document.getElementById(id);
              if (!e) return;
              e.value = v;
              e.dispatchEvent(new Event('input', { bubbles: true }));
            }""", [campo, valor])
            clicou = p.evaluate("""() => {
              const b = document.getElementById('playlist-import-inspect')
                      || [...document.querySelectorAll('dialog[open] button')]
                           .find(x => /conferir|inspecion|verificar|ler/i.test(x.textContent));
              if (b) { b.click(); return b.id || b.textContent.trim().slice(0, 22); }
              return false;
            }""")
            p.wait_for_timeout(3500)
            d = p.evaluate("""(id) => {
              const dlg = document.querySelector('dialog[open]') || document;
              const e = document.getElementById(id);
              return {
                notificacoes: window.__notificacoes ?? [],
                status: dlg.querySelector('[role="status"], .import-status, #playlist-import-status')?.textContent?.trim().slice(0, 120) || null,
                invalido: e?.getAttribute('aria-invalid') || null,
                previa: dlg.querySelectorAll('.import-preview li, .preview-item').length,
              };
            }""", campo)
            novos = [e for e in erros[antes:]]
            print(f"  {rotulo:34} {valor[:46]!r}")
            print(f"      cliquei em: {clicou!r}")
            print(f"      status .... {d['status']!r}")
            if d["notificacoes"]:
                print(f"      **NOTIFICACAO: {d['notificacoes'][0]!r}**")
            print(f"      linhas na previa: {d['previa']}   aria-invalid={d['invalido']}")
            if novos:
                print(f"      **{len(novos)} erro(s): {novos[0][1][:100]!r}**")
            print()

        print("=" * 78)
        print("  *o que decide e a MENSAGEM - e agora ela tem onde aparecer.*")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
