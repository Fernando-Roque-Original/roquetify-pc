"""SUBIR O APP COMO JOB GERENCIADO do harness - para ele NAO morrer.

POR QUE NAO `Start-Process` NEM `Start-Job`
=============================================================================
Tentei as duas, e as duas falharam por motivos diferentes:

    Start-Process -RedirectStandardOutput ... o Electron nao escreve no arquivo
                                               (a saida vai para o console do job)
    Start-Job   ............................ o app MORRE quando o job termina
                                               ou quando a sessao do pwsh encerra

**O sintoma e sempre o mesmo:** `ConnectionRefusedError` na porta `9333`,
porque o Electron foi embora junto com o processo pai.

**O que o harness oferece e o que eu preciso:** *um job que **sobrevive** entre
as minhas chamadas de `pwsh`.* *Cada `pwsh` meu roda num processo novo — entao o
que eu subir tem de ser **desanexado**, ou tem de ser um `run_in_background` do
proprio harness.*

ESTE SCRIPT
=============================================================================
Ele sobe o Electron **desanexado** (`Start-Process` sem redirecionamento, sem
`-Wait`), com a variavel de ambiente no proprio processo, e **confirma que a
porta subiu** antes de sair.

**A prova negativa:** *ele espera ate 30 s e falha se a `9333` nao responder.*
*Nao devolve "ok" por ter criado o processo — o processo pode ter morrido.*
"""

import json
import subprocess
import sys
import time
import urllib.request

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
ELECTRON = APP + r"\node_modules\electron\dist\electron.exe"
CDP = "http://127.0.0.1:9333"


def porta_ok():
    try:
        with urllib.request.urlopen(f"{CDP}/json/list", timeout=3) as r:
            return json.loads(r.read())
    except Exception:
        return None


def main():
    print("=" * 78)
    print("  SUBINDO O APP - desanexado, e confirmando a porta")
    print("=" * 78)
    print()

    alvos = porta_ok()
    if alvos:
        print(f"  o app JA esta de pe ({len(alvos)} alvo(s)). Nao subo outro.")
        return 0
    print("  a 9333 esta livre. Subindo...")

    # **desanexado de verdade:** sem `-Wait`, sem redirecionamento, e com o
    # env no processo filho. O `CreateNoWindow` evita a janela de console.
    codigo = (
        "$env:ROQUETIFY_DEBUG = '1'; "
        f"Start-Process -FilePath '{ELECTRON}' -ArgumentList '.' "
        f"-WorkingDirectory '{APP}' -WindowStyle Minimized"
    )
    subprocess.Popen(["pwsh", "-NoProfile", "-Command", codigo],
                     creationflags=subprocess.CREATE_NEW_PROCESS_GROUP | 0x00000008)
    print("  comando enviado. Esperando a porta...")
    print()

    for i in range(30):
        time.sleep(1)
        alvos = porta_ok()
        if alvos:
            print(f"  A PORTA SUBIU em ~{i + 1}s")
            print(f"  alvos: {len(alvos)}")
            for a in alvos:
                print(f"    [{a.get('type')}] {a.get('url')}")
            return 0
        if i % 5 == 4:
            print(f"    ...{i + 1}s")

    print()
    print("  ** A PORTA NAO SUBIU em 30s. O app nao esta de pe.")
    print("     Suba voce, numa janela que FIQUE ABERTA:")
    print()
    print(f"       cd \"{APP}\"")
    print("       $env:ROQUETIFY_DEBUG = \"1\"")
    print("       node_modules\\electron\\dist\\electron.exe .")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
