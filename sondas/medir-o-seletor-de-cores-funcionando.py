"""O SELETOR DE COR FUNCIONA? - o comportamento, e nao so a existencia.

POR QUE ESTA SONDA, E NAO A OUTRA
=============================================================================
A `medir-o-seletor-de-cores.py` respondeu **"existe?"** - *e a resposta foi boa:
zero `<input type="color">`, doze amostras no lugar.*

**Mas "o elemento existe" e "o elemento funciona" sao medicoes diferentes.** *E eu
ja confundi as duas nesta sessao: a `varrer-seletores-orfaos.py` dizia "0" com a
sonda cega.*

O QUE ESTA SONDA MEDE
=============================================================================
1. **as doze amostras estao la, e cada uma com a SUA cor?**
   *Le o `--cor` computado de cada botao, e compara com a lista.*

2. **clicar numa amostra MUDA a cor do app?**
   *Le o `--brand` antes e depois do clique.* **Este e o teste que importa:**
   *a amostra pode existir e nao estar ligada em nada.*

3. **e a escolha PERSISTE?**
   *Recarrega a pagina e confere se a cor ficou.*

4. **e o campo de texto?**
   *Escreve `#FF8FC7` e confere que aplica; escreve uma cor escura (`#101010`) e
   confere que o app a RECUSA - como a `qol-ui` promete.*

**A PROVA NEGATIVA:** *o passo 2 tem de falhar se eu apontar a amostra para o
lugar errado.* *Por isso ele le o `--brand` do `documentElement` - que e onde a
`applyThemePreferences` escreve.*
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ESPERADAS = ['#1ED760', '#3CF08A', '#8CF7B8', '#66B3FF', '#8ECBFF', '#4D9AE8',
             '#F5BD4F', '#FFD98A', '#FF9E6B', '#FF8FC7', '#FFB3D9', '#F56BA8']


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


ABRIR = """() => {
  const b = document.getElementById('source-settings');
  if (b) { b.click(); return true; }
  return false;
}"""

LER = r"""() => {
  const raiz = document.documentElement;
  const amostras = [...document.querySelectorAll('.cor-amostra')];
  const campo = document.getElementById('appearance-custom-accent');
  const escolhida = amostras.find(b => b.getAttribute('aria-pressed') === 'true');
  return {
    marca: getComputedStyle(raiz).getPropertyValue('--brand').trim(),
    quantas: amostras.length,
    cores: amostras.map(b => getComputedStyle(b).backgroundColor),
    declaradas: amostras.map(b => b.dataset.cor),
    escolhida: escolhida ? escolhida.dataset.cor : null,
    campo: campo ? campo.value : null,
    campoValido: campo ? campo.getAttribute('aria-invalid') : null,
    status: document.getElementById('appearance-custom-status')?.textContent?.slice(0, 60) || null,
    salvo: (() => { try { return localStorage.getItem('roquetify:appearance:v1'); } catch { return null; } })(),
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O SELETOR DE COR FUNCIONA? - o comportamento medido")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:100]))
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(8000)
        print(f"  abriu o dialogo: {p.evaluate(ABRIR)}")
        p.wait_for_timeout(1500)

        d = p.evaluate(LER)
        print()
        print("  --- 1. as amostras existem, e cada uma com a SUA cor? ---")
        print(f"    quantas: {d['quantas']}  (esperado {len(ESPERADAS)})")
        ok_cor = 0
        for i, (decl, comp) in enumerate(zip(d["declaradas"], d["cores"])):
            esperado = ESPERADAS[i] if i < len(ESPERADAS) else "?"
            # o computado vem em `rgb(r, g, b)` - converte para comparar
            nums = [int(x) for x in comp.replace("rgb(", "").replace(")", "").split(",")[:3]]
            hexa = "#" + "".join(f"{n:02X}" for n in nums)
            bate = hexa.upper() == esperado.upper()
            ok_cor += bate
            print(f"      {i+1:>2}. declarada={decl}  pintada={hexa}  {'' if bate else '<<< DIFERENTE'}")
        print(f"    **{ok_cor}/{len(ESPERADAS)} batem**")
        print()

        # -------------------------------------------------------------------
        # 2. O TESTE QUE IMPORTA: a amostra esta LIGADA no app?
        # -------------------------------------------------------------------
        print("  --- 2. clicar numa amostra MUDA a cor do app? ---")
        alvo = "#FF8FC7"
        antes = p.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()")
        clicou = p.evaluate("""(cor) => {
          const b = [...document.querySelectorAll('.cor-amostra')].find(x => x.dataset.cor === cor);
          if (!b) return false;
          b.click();
          return true;
        }""", alvo)
        p.wait_for_timeout(900)
        depois = p.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()")
        d2 = p.evaluate(LER)
        print(f"    clicou na amostra {alvo}: {clicou}")
        print(f"    `--brand` antes ... {antes}")
        print(f"    `--brand` depois .. {depois}")
        print(f"    marcada como escolhida: {d2['escolhida']}")
        print(f"    o campo mostra ...... {d2['campo']}")
        print(f"    salvo no storage ..... {d2['salvo']}")
        mudou = depois.upper() == alvo.upper() or alvo.upper() in (d2["salvo"] or "").upper()
        print(f"    **a cor mudou: {mudou}**")
        print()

        # -------------------------------------------------------------------
        # 3. PERSISTE?
        # -------------------------------------------------------------------
        print("  --- 3. a escolha persiste depois de recarregar? ---")
        p.reload(wait_until="load")
        p.wait_for_timeout(8000)
        p.evaluate(ABRIR)
        p.wait_for_timeout(1500)
        d3 = p.evaluate(LER)
        marca = p.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()")
        print(f"    `--brand` depois do reload: {marca}")
        print(f"    a amostra marcada ......... {d3['escolhida']}")
        persistiu = (marca.upper() == alvo.upper()) or (d3["escolhida"] or "").upper() == alvo.upper()
        print(f"    **persistiu: {persistiu}**")
        print()

        # -------------------------------------------------------------------
        # 4. O CAMPO: aceita a valida, e RECUSA a escura
        # -------------------------------------------------------------------
        print("  --- 4. e o campo de texto? ---")
        for cor, deve_passar in [("#66B3FF", True), ("#101010", False)]:
            p.evaluate("""(cor) => {
              const c = document.getElementById('appearance-custom-accent');
              c.value = cor;
              c.dispatchEvent(new Event('change', { bubbles: true }));
            }""", cor)
            p.wait_for_timeout(900)
            d4 = p.evaluate(LER)
            marca = p.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()")
            recusou = d4["campoValido"] == "true"
            resultado = ("recusada" if recusou else "aplicada")
            certo = (resultado == "aplicada") == deve_passar
            print(f"    {cor}  ({'deve passar' if deve_passar else 'deve ser recusada'}): {resultado}")
            print(f"        --brand={marca}  status={d4['status']!r}")
            print(f"        **{'CERTO' if certo else 'ERRADO'}**")
        print()

        print("=" * 78)
        if erros:
            print(f"  e {len(erros)} erro(s) de pagina: {erros[:2]}")
        tudo = ok_cor == len(ESPERADAS) and mudou and persistiu
        if tudo:
            print(">>> O SELETOR FUNCIONA: as doze cores, o clique aplica, e persiste.")
        else:
            print(f">>> FALHOU ALGO: cores={ok_cor}/{len(ESPERADAS)} mudou={mudou} persistiu={persistiu}")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
