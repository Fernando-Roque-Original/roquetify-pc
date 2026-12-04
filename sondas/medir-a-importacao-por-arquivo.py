"""A IMPORTACAO QUE DEVE FUNCIONAR - o caminho do arquivo JSON.

POR QUE ESTE CAMINHO
=============================================================================
As seis entradas da sonda anterior eram todas **invalidas ou dependiam de login** -
*e por isso a previa deu `0` nas seis.*

**O caminho do ARQUIVO e o unico que eu posso testar de ponta a ponta:**

    *nao depende de rede, nem de token, nem de login.*

**E ele e o que o operador tem em maos quando o link falha** - *por isso e o
caminho que INTERESSA saber se funciona.*

O QUE ESTA SONDA FAZ
=============================================================================
1. **escreve um JSON valido** num arquivo temporario;
2. **seleciona esse arquivo** no `#playlist-import-file` (via `set_input_files`);
3. **clica em "Ver previa"**;
4. e mede: *a mensagem, as linhas da previa, o nome, e o botao de confirmar.*

**E ela NAO clica em "Importar para biblioteca"** - *isso gravaria na biblioteca do
operador.* **So a leitura, que e o `inspect`.**

E A PROVA NEGATIVA
=============================================================================
**Ela roda DUAS vezes:**

    A) com um JSON VALIDO ......... tem de dar previa com faixas
    B) com um JSON QUEBRADO ....... tem de dar erro, e nao previa

*Se as duas derem o mesmo resultado, a sonda esta cega - e o numero nao vale.*
"""

import json
import os
import socket
import subprocess
import sys
import tempfile

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ===========================================================================
# OS DOIS ARQUIVOS
# ===========================================================================
# **A forma do JSON**: eu li no `playlist-import.mjs` que ele aceita JSON. A
# estrutura minima e a que o proprio app exporta - *entao eu uso a mesma.*
VALIDO = {
    "nome": "Teste da sonda",
    "faixas": [
        {"titulo": "Primeira faixa", "artista": "Artista A", "album": "Album A", "duracao": 214},
        {"titulo": "Segunda faixa", "artista": "Artista B", "album": "Album B", "duracao": 187},
        {"titulo": "Terceira faixa", "artista": "Artista A", "album": "Album A", "duracao": 240},
    ],
}
QUEBRADO = "{ isto nao e json valido"


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")
    tmp = tempfile.mkdtemp(prefix="roquetify-sonda-")
    p_valido = os.path.join(tmp, "playlist-valida.json")
    p_quebrado = os.path.join(tmp, "playlist-quebrada.json")
    with open(p_valido, "w", encoding="utf-8") as f:
        json.dump(VALIDO, f, ensure_ascii=False, indent=2)
    with open(p_quebrado, "w", encoding="utf-8") as f:
        f.write(QUEBRADO)

    print("=" * 78)
    print("  A IMPORTACAO QUE DEVE FUNCIONAR - o caminho do arquivo")
    print("=" * 78)
    print()
    print(f"  os arquivos temporarios: {tmp}")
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

        for caminho, rotulo in [(p_valido, "A) JSON VALIDO"), (p_quebrado, "B) JSON QUEBRADO")]:
            # limpar o estado entre as rodadas
            p.evaluate("""() => {
              document.getElementById('playlist-import-input').value = '';
              document.getElementById('playlist-import-input').dispatchEvent(new Event('input', { bubbles: true }));
            }""")
            p.wait_for_timeout(500)
            p.set_input_files("#playlist-import-file", caminho)
            p.wait_for_timeout(1200)
            p.evaluate("() => document.getElementById('playlist-import-inspect')?.click()")
            p.wait_for_timeout(4000)
            d = p.evaluate("""() => {
              const st = document.getElementById('playlist-import-status');
              return {
                mensagem: st?.textContent?.trim() || '(vazio)',
                previa: [...document.querySelectorAll('#playlist-import-preview li')]
                          .map(li => li.textContent.trim().slice(0, 46)),
                confirmar: document.getElementById('playlist-import-confirm')?.disabled,
                rotuloConfirmar: document.getElementById('playlist-import-confirm')?.textContent?.trim(),
                nome: document.getElementById('playlist-import-name')?.value || null,
              };
            }""")
            print(f"  ===== {rotulo} =====")
            print(f"    mensagem .......... {d['mensagem'][:120]!r}")
            print(f"    nome .............. {d['nome']!r}")
            print(f"    previa ............ {len(d['previa'])} linha(s)")
            for l in d["previa"][:5]:
                print(f"        {l!r}")
            print(f"    confirmar ......... desabilitado={d['confirmar']}  {d['rotuloConfirmar']!r}")
            print()

        print("=" * 78)
        print("  *A tem de dar previa; B tem de dar erro.*")
        print("  *Se as duas derem o mesmo, a sonda esta cega.*")
        if erros:
            print(f"  e {len(erros)} erro(s) de pagina: {erros[:2]}")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
