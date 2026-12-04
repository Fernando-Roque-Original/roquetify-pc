// A LIMPEZA DE ESTADO QUE TODA SONDA DE NAVEGADOR PRECISA FAZER ANTES DE MEDIR.
//
// ===========================================================================
// O QUE ACONTECEU — e por que isto existe
// ===========================================================================
// MEDIDO em 20/10/2026: **duas sondas minhas "reprovaram" o app por causa de um
// `localStorage` que eu mesmo polui.**
//
// A sonda da sequencia reportou:
//
//     PAROU EM      : faixa 2
//     1. Stephen Marley & Damian Marley - Jah Army     215s  ok
//     2. Medication (feat. Stephen Marley)               0s  ERRO DE MIDIA
//
// **Nenhum dos dois nomes esta na playlist importada.** Medido fora do
// navegador, a playlist e:
//
//     1. Welcome To Jamrock   2. It Was A Good Day   3. FE!N
//
// **A causa:** cada execucao anterior deixava uma playlist no `localStorage`
// (`p-do-operador`, `p-diag-fila`, `p-teste`...). Quando a sonda clicava em
// "Ouvir", **o app continuava a fila daquele storage acumulado** — e tocava
// faixas de outra origem.
//
// **Eu quase registrei "defeito de sequencia na antecipacao do crossfade".**
//
// > **Uma sonda que nao limpa o estado que ela mesma criou mede a soma de todas
// > as execucoes anteriores.**
//
// ===========================================================================
// COMO USAR — no codigo de NAVEGADOR da sonda
// ===========================================================================
//   await fetch('/sondas/limpar-estado.js') ... nao serve: precisa RODAR.
//
// O jeito e copiar as tres linhas, ou importar como modulo. **Este arquivo
// exporta a funcao, e as sondas a chamam:**
//
//     const { limparEstadoDaSonda } = await import('/sondas/limpar-estado.js');
//     await limparEstadoDaSonda();
//
// **E ela DIZ o que limpou** — sem isso, uma limpeza silenciosa e
// indistinguivel de nao ter limpado nada.
//
// ===========================================================================
// O QUE **NAO** SE LIMPA — e por que
// ===========================================================================
// `roquetify:equalizador:v1` e uma **preferencia do usuario**, nao estado de
// teste. Limpar tudo cegamente faria a sonda medir um app recem-instalado, que
// **nao e o app do usuario**.
//
// **A distincao que importa:**
//   - estado que a SONDA criou (playlists de teste)  -> LIMPAR
//   - estado que o USUARIO criaria (EQ, volume)      -> PRESERVAR
//
// Uma sonda que mede o app "do zero" mede um app que ninguem usa.

/** As chaves que uma SONDA pode ter criado e que precisam sair. */
export const CHAVES_DE_SONDA = [
  'roquetify:playlists',      // as sondas semeiam playlists de teste aqui
  'roquetify:favorites',      // idem para as curtidas
  'roquetify:queue',          // a fila restaurada
  'roquetify:historico',      // o historico de reprodução
];

/**
 * Limpa o estado que as sondas criam. **Devolve o que foi removido.**
 *
 * @param {{ preservar?: string[] }} [opcoes]
 * @returns {{ removidas: string[], preservadas: string[], antes: string[] }}
 */
export function limparEstadoDaSonda({ preservar = [] } = {}) {
  const antes = Object.keys(globalThis.localStorage ?? {});

  const removidas = [];
  for (const chave of CHAVES_DE_SONDA) {
    if (preservar.includes(chave)) continue;
    try {
      if (localStorage.getItem(chave) !== null) {
        localStorage.removeItem(chave);
        removidas.push(chave);
      }
    } catch { /* storage indisponivel */ }
  }

  // `sessionStorage` guarda a restauracao de sessao em algumas versoes.
  try { globalThis.sessionStorage?.clear(); } catch { /* ok */ }

  const preservadas = Object.keys(globalThis.localStorage ?? {});

  return { removidas, preservadas, antes };
}

/**
 * Semeia UMA playlist e mais nada. **Devolve os nomes, na ordem** — para a
 * sonda poder comparar contra o que ela esperava.
 *
 * @param {string} id
 * @param {string} nome
 * @param {Array<object>} faixas
 */
export function semearUMA( id, nome, faixas) {
  // Limpa TODAS as chaves de sonda antes — nunca "adiciona a que ja existe".
  limparEstadoDaSonda();
  localStorage.setItem('roquetify:playlists', JSON.stringify([
    { id, nome, faixas, criadaEm: new Date().toISOString() },
  ]));
  return faixas.map((f) => f.name);
}
