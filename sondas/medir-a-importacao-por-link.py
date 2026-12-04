"""A IMPORTACAO - os tres caminhos que dependem de REDE, medidos.

O QUE JA ESTA MEDIDO E CERTO
=============================================================================
    * a validacao do link ....... cada entrada recebe a mensagem certa
    * o `catch` ................. escreve no `#playlist-import-status`
    * o ciclo do arquivo ........ o exportador usa o MESMO parser, e o formato fecha

**Falta o que o operador provavelmente tentou:** *o link de verdade, que precisa de
rede.*

O QUE ESTA SONDA MEDE, E O QUE ELA NAO FAZ
=============================================================================
**Ela NAO usa a conta do operador.** *Ela mede o que o app responde **sem** token e
**sem** login - que e o estado em que ele estava quando viu o erro.*

    A) link de playlist do YouTube, SEM chave
    B) link de playlist do Spotify, SEM token e SEM a caixa publica
    C) link de playlist do Spotify, COM a caixa publica

**O numero que decide e a MENSAGEM.** *Se a mensagem for util ("conecte", "falta a
chave", "a playlist e privada"), o app esta certo e o problema e de configuracao.*
*Se a mensagem for opaca ou o app TRAVAR, o defeito e nosso.*

**E ela NAO clica em "Importar para biblioteca"** - *so no "Ver previa".*
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# **as tres combinacoes** - e o que cada uma DEVERIA dizer
CASOS = [
    ("https://music.youtube.com/playlist?list=PLrAXtmRdnEQy6nuLMHjMZOz59Oq8E9DCZ",
     False, "YouTube SEM chave"),
    ("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
     False, "Spotify SEM token, sem a caixa publica"),
    ("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
     True, "Spotify COM a caixa publica"),
]


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A IMPORTACAO - os caminhos que dependem de REDE")
    print("=" * 78)
    print()
    print("  *sem a conta do operador: mede o que o app diz SEM token e SEM login.*")
    print("  *e NAO clica em importar - so no 'Ver previa'.*")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:130]))
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(8000)
        p.evaluate("() => document.getElementById('playlist-import-open')?.click()")
        p.wait_for_timeout(2000)

        for url, publica, rotulo in CASOS:
            p.evaluate("""() => {
              const i = document.getElementById('playlist-import-input');
              i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));
            }""")
            p.wait_for_timeout(400)
            p.evaluate("""(marcar) => {
              const c = document.getElementById('playlist-import-public');
              if (!c) return;
              if (c.checked !== marcar) { c.checked = marcar; c.dispatchEvent(new Event('change', { bubbles: true })); }
            }""", publica)
            p.wait_for_timeout(400)
            p.evaluate("""(v) => {
              const i = document.getElementById('playlist-import-input');
              i.value = v; i.dispatchEvent(new Event('input', { bubbles: true }));
            }""", url)
            p.wait_for_timeout(400)
            antes = len(erros)
            p.evaluate("() => document.getElementById('playlist-import-inspect')?.click()")
            # **espera generosa: o app consulta a rede**
            p.wait_for_timeout(20000)
            d = p.evaluate("""() => {
              const st = document.getElementById('playlist-import-status');
              const btn = document.getElementById('playlist-import-inspect');
              return {
                mensagem: st?.textContent?.trim() || '(vazio)',
                previa: document.querySelectorAll('#playlist-import-preview li').length,
                botaoVoltou: btn ? !btn.disabled : null,
                travado: st?.textContent?.includes('Lendo') || st?.textContent?.includes('Consultando'),
                nome: document.getElementById('playlist-import-name')?.value || null,
              };
            }""")
            novos = erros[antes:]
            print(f"  ===== {rotulo} =====")
            print(f"    {url[:70]}")
            print(f"    **mensagem: {d['mensagem'][:150]!r}**")
            print(f"    previa: {d['previa']}  botao-voltou={d['botaoVoltou']}  "
                  f"ainda-lendo={d['travado']}  nome={d['nome']!r}")
            if novos:
                print(f"    **{len(novos)} erro(s): {novos[0][:110]!r}**")
            print()
        print("=" * 78)
        print("  *se a mensagem for util, o app esta certo e falta configuracao.*")
        print("  *se for opaca - ou o app travar - o defeito e nosso.*")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
