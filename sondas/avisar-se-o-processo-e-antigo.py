"""O AVISO NA TELA - o operador precisa saber que o processo dele e o antigo.

POR QUE ESTE ARQUIVO EXISTE
=============================================================================
Em 20/10/2026, o operador relatou tres defeitos que eu ja tinha corrigido:

    "ainda diz que temos limite na playlist"
    "as capas estao todas sem capa"
    "melhore o visual disso"

**E os tres eram o MESMO problema: o processo dele carregou o codigo de ANTES.**

    o 4173 (o processo dele)  ...  100 faixas
    o 4233 (o codigo de agora)  ... 145 faixas

*Ele me perguntou "o app que esta rodando ja e o atual?" e eu respondi que sim -
comparando um ARQUIVO ESTATICO com o do disco, e nao o PROCESSO.*

> *Um servidor de desenvolvimento nao e uma pasta: e um processo com data de
> nascimento.*

E A LICAO PIOR DE TODAS
=============================================================================
**Eu escrevi seis documentos no cofre dizendo que as coisas estavam medidas e
prontas. E o operador continuou vendo o app antigo.**

*Documentacao correta sobre um processo que nao a carrega nao ajuda ninguem.*

O QUE ESTE SCRIPT FAZ
=============================================================================
Ele pergunta ao servidor o que ele FAZ (o numero de faixas), e imprime um AVISO
grande quando o processo e o antigo - com o comando exato para consertar.

**E ele pode rodar sozinho:** `python sondas/avisar-se-o-processo-e-antigo.py`
"""

import json
import sys
import urllib.error
import urllib.request

PLAYLIST = "2Bu09mvyrvbfTGmcc6qKbm"
ESPERADO = 145
ANTIGO = 100

AVISO = """
================================================================================
  ATENCAO: O SEU APP ESTA RODANDO O CODIGO DE ANTES
================================================================================

  O servidor em {base} respondeu {n} faixas na importacao.
  O codigo que esta no disco agora traz {esperado}.

  Isso NAO e um defeito do app. E o PROCESSO: o `server.mjs` carrega UMA VEZ,
  no boot, junto com todos os modulos que ele importa. **Editar o arquivo no
  disco nao muda o que ja esta na memoria.**

  >>> PARA CONSERTAR, em DUAS LINHAS:

      1. feche o `npm run dev` que esta rodando
      2. suba de novo:      npm run dev

  E no navegador: **Ctrl+Shift+R** - o service worker guarda o shell antigo.

  --------------------------------------------------------------------------
  E POR QUE ISSO IMPORTA: *um processo antigo faz voce ver defeitos que ja
  foram corrigidos* - e procurar conserto onde nao ha.
================================================================================
"""


def faixas(base, timeout=60):
    corpo = json.dumps({"provider": "spotify", "id": PLAYLIST, "publicPreview": True}).encode()
    req = urllib.request.Request(f"{base}/api/playlist-import", data=corpo,
                                 headers={"content-type": "application/json"})
    try:
        r = urllib.request.urlopen(req, timeout=timeout)
        return len(json.loads(r.read()).get("tracks") or [])
    except urllib.error.HTTPError as e:
        return f"HTTP {e.code}"
    except Exception as e:
        return f"erro: {str(e)[:50]}"


def main():
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")
    n = faixas(base)

    if isinstance(n, str):
        print(f"\n  {base}: o servidor nao respondeu ({n})")
        print("  *suba com `npm run dev` em APP/ e rode de novo*\n")
        return

    if n >= ESPERADO:
        print(f"\n  OK - {base} respondeu {n} faixas: o processo esta com o codigo de agora.\n")
        return

    if n <= ANTIGO:
        print(AVISO.format(base=base, n=n, esperado=ESPERADO))
        return

    print(f"\n  {base}: {n} faixas - entre o antigo ({ANTIGO}) e o esperado ({ESPERADO}).")
    print("  *o processo esta em algum ponto no meio; reinicie para ter certeza.*\n")


if __name__ == "__main__":
    main()
