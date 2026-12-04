"""O AUDIUS DEVOLVE VARIANTES? - medido agora, com o vocabulario do operador.

O RELATO, LITERAL
=============================================================================
    "na epoca que usava o Audius no search do Roquetify nao vinha as musicas certas"
    "isso quando era do Audius" -> covers, remixes, versoes ao vivo, sped up, slowed

**Nao e falta de catalogo: e contaminacao de resultado.** *O operador busca a
gravacao original, e volta outra coisa.*

O QUE ESTA SONDA MEDE
=============================================================================
1. **consulta o `/api/music-search`** com faixas mainstream conhecidas;
2. **le o `source` de cada item** - *e separa os que vieram do `audius`;*
3. **e classifica cada titulo** pelos marcadores de variante:

       cover · remix · ao vivo/live · sped up · slowed · version · edit · mix

**O numero que decide:** *das 10 primeiras posicoes, quantas sao a gravacao
original - e quantas sao variante.*

**A PROVA NEGATIVA:** *ela roda a MESMA consulta e compara as fontes entre si.*
*Se so o Audius trouxer variantes, o defeito e dele. Se todos trouxerem, o defeito
e do APP - e o conserto e outro.*
"""

import json
import re
import socket
import sys
import urllib.parse
import urllib.request

BASE = "http://127.0.0.1:4173"

# **as consultas**: faixas mainstream, onde "a gravacao original" e bem definida
CONSULTAS = [
    ("the weeknd blinding lights", "The Weeknd", "Blinding Lights"),
    ("adele hello", "Adele", "Hello"),
    ("luis fonsi despacito", "Luis Fonsi", "Despacito"),
    ("ed sheeran shape of you", "Ed Sheeran", "Shape of You"),
    ("djonga cenario", "Djonga", "Cenário"),
]

# **os marcadores de variante** - o vocabulario que o operador usou
MARCADORES = [
    (r"\bcover\b", "cover"),
    (r"\bremix\b", "remix"),
    (r"\bsped\s*up\b", "sped up"),
    (r"\bslowed\b|\bslow(ed)?\s*\+?\s*reverb", "slowed"),
    (r"\bao vivo\b|\blive\b", "ao vivo"),
    (r"\bversion\b|\bversão\b", "version"),
    (r"\bedit\b", "edit"),
    (r"\bmix\b", "mix"),
    (r"\bkaraoke\b|\binstrumental\b", "karaoke/instrumental"),
    (r"\bnightcore\b", "nightcore"),
    (r"\b8d\b", "8d"),
    (r"\breverb\b", "reverb"),
    (r"\bremaster(ed)?\b", "remaster"),
    (r"\bfrom the .* soundtrack\b", "soundtrack"),
]


def classificar(titulo):
    """Devolve a lista de marcadores encontrados no titulo."""
    t = (titulo or "").lower()
    return [nome for padrao, nome in MARCADORES if re.search(padrao, t)]


def buscar(termo):
    q = urllib.parse.quote(termo)
    req = urllib.request.Request(f"{BASE}/api/music-search?q={q}",
                                 headers={"accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def main():
    print("=" * 78)
    print("  O AUDIUS DEVOLVE VARIANTES? - medido agora")
    print("=" * 78)
    print()
    print("  *o relato: buscando, vinham covers/remixes/ao vivo/sped up.*")
    print("  *a pergunta: e so o Audius, ou todos?*")
    print()

    total_por_fonte = {}
    variantes_por_fonte = {}
    detalhes = []

    for termo, artista, faixa in CONSULTAS:
        try:
            d = buscar(termo)
        except Exception as e:
            print(f"  {termo!r}: ** erro {str(e)[:60]}")
            continue
        itens = d.get("tracks") or d.get("results") or []
        if not itens:
            print(f"  {termo!r}: 0 itens")
            continue
        print(f"  ===== {termo!r} - {len(itens)} itens =====")
        for i, it in enumerate(itens[:10], 1):
            fonte = it.get("source") or it.get("provider") or "?"
            nome = it.get("name") or it.get("title") or ""
            creator = it.get("creator") or it.get("artist") or ""
            marcas = classificar(nome)
            total_por_fonte[fonte] = total_por_fonte.get(fonte, 0) + 1
            if marcas:
                variantes_por_fonte[fonte] = variantes_por_fonte.get(fonte, 0) + 1
            sinal = "** VARIANTE" if marcas else "   original?"
            print(f"    {i:>2}. [{fonte:16}] {nome[:44]:46} {creator[:20]:22} {sinal}")
            if marcas:
                print(f"        marcadores: {', '.join(marcas)}")
                detalhes.append((fonte, nome, marcas))
        print()

    # -----------------------------------------------------------------------
    # O VEREDITO, por fonte
    # -----------------------------------------------------------------------
    print("=" * 78)
    print("  --- o placar, por fonte, nas 10 primeiras de cada busca ---")
    print()
    print(f"    {'fonte':18} {'itens':>6} {'variantes':>10} {'taxa':>7}")
    for fonte in sorted(total_por_fonte, key=lambda f: -total_por_fonte[f]):
        t = total_por_fonte[fonte]
        v = variantes_por_fonte.get(fonte, 0)
        print(f"    {fonte:18} {t:>6} {v:>10} {v/t:>6.0%}")
    print()
    if not detalhes:
        print(">>> NENHUMA VARIANTE nas 10 primeiras. *O relato nao se reproduz hoje.*")
        print("    **E isto NAO prova que ele nao existiu** - o catalogo do Audius")
        print("    muda, e o app pode ter mudado desde entao.")
    else:
        print(f">>> {len(detalhes)} variante(s) nas 10 primeiras posicoes.")
        print()
        print("    *Se elas se concentram numa fonte, o defeito tem dono.*")
        print("    *Se estao espalhadas, o defeito e do APP - e o conserto e o rank.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
