"""O `#116` — *quais destes `—”` o operador VE, e quais estao em comentarios?*

=============================================================================
A DISTINCAO QUE DECIDE O TRABALHO
=============================================================================
***A varredura achou o padrao `—` + aspa curva em muitos sitios.***

> ### ***"Mas um `—”` dentro de um `//` e **invisivel** para quem usa o app — *e
> ### um dentro de uma **string** aparece no ecra."***

***E o operador pediu uma AUDITORIA: *«muitos textos do apps estao desalinhado».*

=============================================================================
COMO A SONDA DECIDE
=============================================================================
***Para cada ocorrencia, ela olha para a linha e responde:***

    ** VISIVEL ** ..... a linha nao comeca por `//`, `*`, `/*` nem `<!--`
                        *logo pode ser texto que o app escreve*
    ** comentario ** .. a linha e um comentario, e o defeito nao chega ao ecra

> ### ***"E e isso que separa «tenho de corrigir» de «esta feio no codigo»."***

***E ela da o TOTAL de cada grupo** — *para eu poder dizer um numero e nao
uma impressao.*
"""
import io
import os
import re

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTENSOES = (".html", ".js", ".mjs", ".css", ".webmanifest")

print("=" * 100, flush=True)
print("  O `#116` — O QUE APARECE NO ECRA, E O QUE ESTA EM COMENTARIO", flush=True)
print("=" * 100, flush=True)

arquivos = []
for raiz, pastas, nomes in os.walk(APP):
    pastas[:] = [p for p in pastas
                 if p not in ("node_modules", ".git", "backups", "sondas", "dist")]
    for nome in nomes:
        if nome.endswith(EXTENSOES):
            arquivos.append(os.path.join(raiz, nome))
arquivos.sort()

PADRAO = re.compile(r"—[\u2018\u2019\u201c\u201d\u201e\u201f]")

visiveis = []
em_comentario = []

for caminho in arquivos:
    rel = os.path.relpath(caminho, APP)
    fonte = io.open(caminho, encoding="utf-8", errors="replace").read()
    linhas = fonte.split("\n")
    # **E o estado do comentario de BLOCO atravessa linhas** - *logo tenho de o seguir.*
    dentro_de_bloco = False
    for i, linha in enumerate(linhas, 1):
        texto = linha.strip()
        era_bloco = dentro_de_bloco
        if dentro_de_bloco:
            if "*/" in linha or "-->" in linha:
                dentro_de_bloco = False
        if "/*" in linha and "*/" not in linha.split("/*", 1)[1]:
            dentro_de_bloco = True
        if "<!--" in linha and "-->" not in linha.split("<!--", 1)[1]:
            dentro_de_bloco = True

        if not PADRAO.search(linha):
            continue

        comentario = (
            era_bloco or dentro_de_bloco
            or texto.startswith("//") or texto.startswith("*")
            or texto.startswith("/*") or texto.startswith("<!--")
        )
        # ***E uma linha que COMECA por codigo mas TEM `//` no meio** - *o defeito
        # pode estar no codigo, antes do comentario.*
        if not comentario and "//" in linha:
            antes = linha.split("//", 1)[0]
            if not PADRAO.search(antes):
                comentario = True

        (em_comentario if comentario else visiveis).append((rel, i, texto[:78]))

print(f"\n  === VISIVEIS — *podem chegar ao ecra* ({len(visiveis)}) ===", flush=True)
for rel, i, texto in visiveis:
    print(f"    ** {rel}:{i} **", flush=True)
    print(f"       {texto}", flush=True)
if not visiveis:
    print("    ** nenhuma **", flush=True)

print(f"\n  === EM COMENTARIO — *feio no codigo, invisivel para ele* "
      f"({len(em_comentario)}) ===", flush=True)
por_arquivo = {}
for rel, _i, _t in em_comentario:
    por_arquivo[rel] = por_arquivo.get(rel, 0) + 1
for rel, n in sorted(por_arquivo.items(), key=lambda x: -x[1]):
    print(f"    {rel:26} {n:4}", flush=True)

print(flush=True)
print(f"  ** TOTAL: {len(visiveis)} visiveis · {len(em_comentario)} em comentario **", flush=True)
print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto le TEXTO: *nao prova o que aparece no ecra*", flush=True)
print("    - e uma linha de codigo pode ter o defeito so no comentario dela", flush=True)
print("      *o que a sonda tenta separar — mas e heuristica, nao prova*", flush=True)
print("    - ** quem prova e ler o texto NO NAVEGADOR **", flush=True)
