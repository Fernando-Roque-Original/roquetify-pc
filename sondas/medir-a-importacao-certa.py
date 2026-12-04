"""A IMPORTACAO - os TRES enderecos certos, e o que a pessoa ve.

OS DOIS ERROS DA VERSAO ANTERIOR, E ELES SE SOMARAM
=============================================================================
**1. O CAMPO.** *Eu escrevi num `dialog[open] input[type="text"]`.* **O campo de
verdade e um `<textarea>`:**

    index.html:545   <textarea id="playlist-import-input"> ... </textarea>

**2. O STATUS.** *O dialogo tem DOIS `role="status"`, e eu li o primeiro:*

    index.html:547   <p id="spotify-connect-status" role="status">
                         "Conecte o Spotify uma vez nesta sessao..."    <- FIXO
    index.html:602   <p id="playlist-import-status" role="status">
                         a mensagem REAL, escrita pelo `catch`         <- O QUE CONTA

> *E os dois erros juntos produziram um resultado CONSISTENTE e FALSO: as sete
> entradas deram a mesma resposta, e eu quase escrevi que a validacao nao existia.*

**É a pior especie de erro de medicao:** *o instrumento nao falhou, ele respondeu
com confianca sobre outra coisa.*

A VALIDACAO QUE EXISTE, LIDA NO CODIGO
=============================================================================
    L486  if (!text) throw new Error('Cole um link ou selecione um arquivo.');
    L503  if (!selected && /^(?:https?:|spotify:)/i.test(text))
            throw new Error('Use um link de playlist do YouTube, Spotify, Deezer,
            SoundCloud ou Bandcamp. Links de faixas e de perfis nao sao playlists.');
    L495  if (reference.provider === 'spotify') {
            if (!token && !publicPreview && !await refreshConnection())
              throw new Error('Clique Conectar Spotify para ler a lista completa pelo
              link, sem copiar token.');
    L565  } catch (error) { status.textContent = error.message || ... }

**Ela existe, e a mensagem CHEGA a tela.** *A pergunta e se chega a mensagem CERTA
para cada entrada.*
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
    ("https://exemplo.com/playlist/123", "host desconhecido"),
    ("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT", "FAIXA do Spotify"),
    ("https://open.spotify.com/artist/06HL4z0CvFAxyc27GXpf02", "ARTISTA do Spotify"),
    ("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M", "URI de playlist do Spotify"),
]


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A IMPORTACAO - os tres enderecos certos")
    print("=" * 78)
    print()
    print("  escrever em:  #playlist-import-input     (o textarea)")
    print("  clicar em:    #playlist-import-inspect   (Ver previa)")
    print("  ler:          #playlist-import-status    (a mensagem real)")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:110]))
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(8000)
        p.evaluate("() => document.getElementById('playlist-import-open')?.click()")
        p.wait_for_timeout(2000)

        # **a prova de que eu achei os tres**: eles existem, e com o tipo certo
        prova = p.evaluate("""() => {
          const campo = document.getElementById('playlist-import-input');
          const btn = document.getElementById('playlist-import-inspect');
          const st = document.getElementById('playlist-import-status');
          return {
            campo: campo ? campo.tagName.toLowerCase() + '#' + campo.id : null,
            botao: btn ? (btn.textContent || '').trim() : null,
            status: st ? '#' + st.id : null,
            statusInicial: st?.textContent?.trim() || '(vazio)',
            quantosStatus: document.querySelectorAll('dialog[open] [role="status"]').length,
          };
        }""")
        print("  --- a prova de que os tres existem ---")
        for k, v in prova.items():
            print(f"    {k:16} {v!r}")
        print()

        for valor, rotulo in ENTRADAS:
            p.evaluate("""(v) => {
              const e = document.getElementById('playlist-import-input');
              e.value = v;
              e.dispatchEvent(new Event('input', { bubbles: true }));
            }""", valor)
            p.wait_for_timeout(400)
            p.evaluate("() => document.getElementById('playlist-import-inspect')?.click()")
            p.wait_for_timeout(3500)
            d = p.evaluate("""() => {
              const st = document.getElementById('playlist-import-status');
              const cst = document.getElementById('spotify-connect-status');
              const campo = document.getElementById('playlist-import-input');
              return {
                mensagem: st?.textContent?.trim() || '(vazio)',
                statusFixo: cst?.textContent?.trim().slice(0, 40) || null,
                invalido: campo?.getAttribute('aria-invalid') || null,
                previa: document.querySelectorAll('#playlist-import-preview li').length,
                confirmar: document.getElementById('playlist-import-confirm')?.disabled,
                nome: document.getElementById('playlist-import-name')?.value || null,
              };
            }""")
            print(f"  {rotulo:30} {valor[:44]!r}")
            print(f"      **mensagem: {d['mensagem']!r}**")
            print(f"      previa: {d['previa']} linha(s)   confirmar-desabilitado={d['confirmar']}"
                  f"   nome={d['nome']!r}")
            print()
        print("=" * 78)
        if erros:
            print(f"  {len(erros)} erro(s) de pagina: {erros[:2]}")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
