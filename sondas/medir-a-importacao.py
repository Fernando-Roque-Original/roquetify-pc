"""A IMPORTACAO DE PLAYLIST - o caminho real, e o erro exato.

O QUE O OPERADOR RELATOU
=============================================================================
    "erros ao importar playlist"

**Sem a mensagem, e sem a playlist.** *Entao a sonda percorre **os caminhos** que a
importacao tem, e captura o que cada um responde.*

OS CAMINHOS, LIDOS NO CODIGO
=============================================================================
O `qol-ui.mjs` importa tres modulos, e cada um e um caminho diferente:

    playlist-import.mjs  -> `parsePlaylistImport` / `parsePlaylistReference`
    playlist-sync.mjs    -> `preparePlaylistUpdate` / `fetchPlaylistSyncImport`
    playlists.mjs        -> `playlistDeImport` / `fundirVarias`

**E a tela tem dois campos**: *um para colar um link, e outro para importar um
arquivo.*

O QUE ESTA SONDA MEDE
=============================================================================
**Ela NAO tenta importar de verdade** - *isso mexeria na biblioteca do operador.*

**Ela mede o que o app FAZ quando recebe cada tipo de entrada:**

    1. um link valido do Spotify     -> o que o app promete?
    2. um link valido do YouTube     -> idem
    3. um link QUEBRADO              -> **e aqui esta o erro que ele viu**
    4. um texto qualquer             -> idem
    5. o campo vazio                 -> idem

**E captura: a mensagem, o status, e o erro de console.** *O numero que decide e a
mensagem que a pessoa ve - porque "erros ao importar" e o que ela relatou.*
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# **as entradas que eu vou testar** - e o que cada uma DEVERIA produzir
ENTRADAS = [
    ("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M", "link valido do Spotify"),
    ("https://www.youtube.com/playlist?list=PLrAXtmRdnEQy6nuLMHjMZOz59Oq8E9DCZ", "link valido do YouTube"),
    ("https://open.spotify.com/playlist/INVALIDO123", "link do Spotify com id invalido"),
    ("https://exemplo.com/playlist/123", "link de um host desconhecido"),
    ("isto nao e um link", "texto qualquer"),
    ("", "campo vazio"),
]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


ABRIR = """() => {
  const b = document.getElementById('source-settings');
  if (b) { b.click(); return true; }
  return false;
}"""

# **o campo de importar**: procura o que recebe um link
CAMPOS = r"""() => {
  const dlg = document.querySelector('dialog[open]') || document;
  const campos = [...dlg.querySelectorAll('input[type="url"], input[type="text"], input:not([type]), textarea')]
    .filter(e => e.offsetParent !== null || e.closest('dialog'))
    .map(e => ({ id: e.id || '', name: e.name || '', tipo: e.type || e.tagName.toLowerCase(),
                 placeholder: e.placeholder || '', label: (e.labels?.[0]?.textContent || '').trim().slice(0, 40) }));
  const botoes = [...dlg.querySelectorAll('button')]
    .filter(e => e.offsetParent !== null || e.closest('dialog'))
    .map(e => ({ id: e.id || '', texto: (e.textContent || '').trim().slice(0, 28) }));
  return { campos, botoes };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A IMPORTACAO DE PLAYLIST - os campos, e o que cada entrada produz")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:120]))
        p.on("console", lambda m: erros.append(f"[{m.type}] {m.text[:110]}") if m.type == "error" else None)
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(8000)

        print(f"  abriu as preferencias: {p.evaluate(ABRIR)}")
        p.wait_for_timeout(2000)
        d = p.evaluate(CAMPOS)
        print()
        print("  --- 1. os campos e os botoes do dialogo ---")
        for c in d["campos"]:
            print(f"    campo  #{c['id']:22} tipo={c['tipo']:9} label={c['label']!r}")
        for bt in d["botoes"]:
            print(f"    botao  #{bt['id']:22} {bt['texto']!r}")
        print()

        # -------------------------------------------------------------------
        # 2. e o que cada entrada produz
        # -------------------------------------------------------------------
        print("  --- 2. o que cada entrada produz ---")
        print("  *sem clicar em importar: so o que o app RESPONDE ao valor*")
        print()
        alvo = next((c for c in d["campos"] if "import" in (c["id"] + c["name"]).lower()
                     or "link" in (c["label"] + c["placeholder"]).lower()), None)
        if not alvo:
            alvo = d["campos"][0] if d["campos"] else None
        if not alvo:
            print("    ** nao achei o campo de importar.")
            return 2
        print(f"    (usando o campo #{alvo['id']})")
        for valor, rotulo in ENTRADAS:
            antes = len(erros)
            p.evaluate("""([id, v]) => {
              const e = document.getElementById(id);
              if (!e) return;
              e.focus(); e.value = v;
              e.dispatchEvent(new Event('input', { bubbles: true }));
              e.dispatchEvent(new Event('change', { bubbles: true }));
            }""", [alvo["id"], valor])
            p.wait_for_timeout(1200)
            estado = p.evaluate("""(id) => {
              const e = document.getElementById(id);
              const dlg = document.querySelector('dialog[open]') || document;
              const status = dlg.querySelector('[role="status"], .status, small')?.textContent?.trim().slice(0, 70);
              const aviso = [...dlg.querySelectorAll('p, small, span')]
                .map(x => x.textContent.trim()).filter(t => /erro|falh|inv[aá]l|n[aã]o foi/i.test(t))[0]?.slice(0, 80);
              const btn = dlg.querySelector('button[type="submit"], #import-submit, #playlist-import-submit');
              return {
                invalido: e?.getAttribute('aria-invalid'),
                status, aviso,
                botaoDesabilitado: btn ? btn.disabled : null,
              };
            }""", alvo["id"])
            novos = erros[antes:]
            print(f"    {rotulo:34} {valor[:44]!r}")
            print(f"        aria-invalid={estado['invalido']}  botao-desabilitado={estado['botaoDesabilitado']}")
            print(f"        status={estado['status']!r}")
            if estado["aviso"]:
                print(f"        aviso={estado['aviso']!r}")
            if novos:
                print(f"        **{len(novos)} erro(s): {novos[0][:90]!r}**")
        print()

        print("=" * 78)
        print("  *o numero que decide e a MENSAGEM que a pessoa ve - porque 'erros ao")
        print("   importar' e o que o operador relatou.*")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
