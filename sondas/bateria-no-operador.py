"""BATERIA CONTRA A PORTA QUE O OPERADOR USA.

POR QUE ESTE ARQUIVO EXISTE
=============================================================================
Toda a bateria da sessao rodou contra a `4233` - **o servidor que EU subi.**

**E o operador usa a `4173`.** *Medir num servidor e entregar noutro e o erro que
custou a sessao inteira: seis documentos dizendo "medido e pronto", e ele vendo
100 faixas.*

> *A medicao tem de ser feita ONDE A PESSOA ESTA, e nao onde e conveniente.*

O QUE ESTE SCRIPT FAZ
=============================================================================
1. pergunta ao servidor do operador o que ele FAZ (o numero de faixas);
2. se ele estiver ANTIGO, **diz isso e PARA** - *nao adianta medir um processo
   antigo e chamar o resultado de "o estado do app"*;
3. se estiver atual, roda a bateria contra ELE.

USO
=============================================================================
    python sondas/bateria-no-operador.py                    (usa a 4173)
    python sondas/bateria-no-operador.py http://127.0.0.1:4233
"""

import os
import subprocess
import sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 76)
    print("  A BATERIA, CONTRA A PORTA QUE O OPERADOR USA")
    print("=" * 76)
    print(f"  {base}")
    print()

    # 1. o processo esta atual?
    r = subprocess.run([sys.executable, os.path.join(APP, "sondas", "avisar-se-o-processo-e-antigo.py"), base],
                       cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
    saida = (r.stdout or "") + (r.stderr or "")
    print(saida.rstrip())
    print()

    if "CODIGO DE ANTES" in saida:
        print("=" * 76)
        print("  A BATERIA NAO VAI RODAR.")
        print()
        print("  **Medir um processo antigo e chamar o resultado de 'o estado do app'")
        print("  foi exatamente o erro que custou esta sessao.**")
        print()
        print("  Reinicie o servidor e rode isto de novo.")
        print("=" * 76)
        return 1

    if "nao respondeu" in saida:
        print("  O servidor nao esta no ar. Suba com `npm run dev` em APP/.")
        return 1

    # 2. esta atual: a bateria inteira, contra ELE
    print("=" * 76)
    print("  O processo esta ATUAL. Rodando a bateria completa contra ele.")
    print("=" * 76)
    print()
    return subprocess.run([sys.executable, os.path.join(APP, "sondas", "bateria.py"), base], cwd=APP).returncode


if __name__ == "__main__":
    sys.exit(main())
