"""A PROVA DOS TRES GUARDAS DO `segmentos` — *injeta o defeito, corre o teste, repoe.*

***Um teste que passa nao prova nada.*** *Estes tres guardam o `(2)`/`(3)` da nona
lista, e cada um tem de REPROVAR quando o defeito volta.*

> ***"E a prova e por ficheiro, e nao com `python -c`: *o `-c` ja rebentou duas
> vezes hoje com aspas e acentos, *e uma prova que nao corre nao prova nada."***
"""
import io
import os
import shutil
import subprocess

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTE = os.path.join(APP, "src", "visualizador-desenho.mjs")
GUARDA = os.path.join(APP, "..", "visualizador-desenho-guarda.mjs")
TESTE = "test/visualizador-desenho.test.js"

ORIGINAL = io.open(FONTE, encoding="utf-8").read()
shutil.copyfile(FONTE, GUARDA)


def corre():
    r = subprocess.run(["node", "--test", TESTE], cwd=APP, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    passou = falhou = 0
    for linha in (r.stdout or "").splitlines():
        t = linha.strip()
        if t.startswith("\u2139 pass"):
            passou = int(t.split()[-1])
        if t.startswith("\u2139 fail"):
            falhou = int(t.split()[-1])
    return passou, falhou


def injeta(nome, de, para):
    if de not in ORIGINAL:
        print(f"    ** {nome}: nao achei o texto exato -> ** A PROVA NAO FOI FEITA **")
        return None
    io.open(FONTE, "w", encoding="utf-8").write(ORIGINAL.replace(de, para))
    p, f = corre()
    shutil.copyfile(GUARDA, FONTE)
    return p, f


print("=" * 96, flush=True)
print("  A PROVA DOS GUARDAS DO `segmentos`", flush=True)
print("=" * 96, flush=True)

p0, f0 = corre()
print(f"\n  com o codigo CERTO ................... ** pass {p0} · fail {f0} **", flush=True)

# **1. Tira o `fillRect` e usa `stroke`** - *o defeito «desenha linhas e nao segmentos».*
r = injeta("1. linhas em vez de segmentos",
           "      ctx.fillRect(x, y, larguraColuna, alturaSegmento);",
           "      ctx.strokeRect(x, y, larguraColuna, alturaSegmento);")
if r:
    print(f"  1. com `strokeRect` em vez de `fillRect`  ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **2. So uma cor** - *o defeito «perde as tres zonas».*
r = injeta("2. uma cor so",
           "      ctx.fillStyle = corDoSegmento(s / Math.max(1, quantosCabem - 1));",
           "      ctx.fillStyle = SEGMENTOS.verde;")
if r:
    print(f"  2. com uma unica cor ................. ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **3. Volta a nascer na base da CAIXA** - *o defeito `#83`, o que o print apanhou.*
#
# ***E a PRIMEIRA tentativa desta prova NAO reprovou** — *porque a injecção so
# mudava uma linha, e o teste media o `y` com uma coluna BAIXA (`0.1`), *onde o
# piso (`0.06`) ja poe tudo lá em cima.*
#
# > ### ***"Logo o defeito nao aparecia: *uma coluna baixa nunca chega a base,
# > ### nem com a formula errada."***
#
# ***E a correccao da PROVA e usar uma coluna ALTA (`1.0`)** — *e entao o
# segmento mais baixo cai mesmo na base da caixa.*
r = injeta("3. nasce na base da caixa",
           "      const y = baseY - (s + 1) * passoY + vao;",
           "      const y = altura - (s + 1) * passoY + vao;")
if r:
    print(f"  3. a nascer na base da CAIXA ......... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

p1, f1 = corre()
print(f"\n  e no fim, reposto .................... ** pass {p1} · fail {f1} **", flush=True)

if io.open(FONTE, encoding="utf-8").read() != ORIGINAL:
    print("\n  ** O FICHEIRO NAO FICOU IGUAL AO ORIGINAL — verificar! **", flush=True)
    raise SystemExit(1)
os.remove(GUARDA)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `node --test` nao corre um navegador: ele conta chamadas num contexto falso", flush=True)
print("    - logo ele guarda o DESENHO, e nao o que se ve: *isso e o print*", flush=True)
