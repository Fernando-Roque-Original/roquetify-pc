// Código de NAVEGADOR: a barra lateral mostra PLAYLISTS (que abrem) ou FAIXAS (que tocam)?
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase.
//
// ===========================================================================
// O DEFEITO RELATADO, e como ele se mede
// ===========================================================================
// O operador mandou uma captura:
//
//     "musicas curtidas deveria ir para dentro de musicas curtidas e nao virar
//      um album ali em baixo de musicas curtidas"
//
// Na captura: **"Musicas curtidas · 1 faixas"** (o link) e **"Fran's Cafe /
// Froid"** logo abaixo — que era uma FAIXA, e o clique dela TOCAVA, fazendo o
// app mostrar o card de album dela.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — pelo DOM, e nao pelo codigo
// ===========================================================================
// A pergunta e simples e verificavel:
//
//   1. o que esta DENTRO de `#sidebar-favorites`?
//   2. cada linha e um LINK (abre) ou um `div` com click (toca)?
//   3. a entrada "Musicas curtidas" continua sendo um link para a lista?
//
// **Se as linhas forem `<a href="#/playlist/...">`, elas ABREM.**
// **Se forem `<div>` com `role="button"`, elas TOCAM** — o defeito.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 150) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { url: location.href };

try {
  // -------------------------------------------------------------------------
  // 1. A ENTRADA "Musicas curtidas" LEVA A LISTA?
  // -------------------------------------------------------------------------
  const atalho = document.querySelector('.liked-shortcut');
  relatorio.atalhoCurtidas = atalho ? {
    tag: atalho.tagName,
    href: atalho.getAttribute('href'),
    texto: atalho.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60),
  } : null;

  // -------------------------------------------------------------------------
  // 2. O QUE ESTA DENTRO DA AREA DA BIBLIOTECA?
  // -------------------------------------------------------------------------
  const area = document.getElementById('sidebar-favorites');
  if (!area) return { __erro: 'sem #sidebar-favorites' };

  // Espera a area ter conteudo — a biblioteca le do storage, e isso e rapido,
  // mas o app ainda esta abrindo quando a sonda chega.
  await esperarPor(() => area.children.length > 0, 8000);

  relatorio.linhas = [...area.children].map((el) => ({
    tag: el.tagName,
    // A PRESENCA DE `href` e o que separa "abre" de "toca".
    href: el.getAttribute('href'),
    temClickDePlay: el.tagName !== 'A',
    texto: el.textContent?.trim().replace(/\s+/g, ' ').slice(0, 50),
  }));

  relatorio.temVazio = Boolean(area.querySelector('.sidebar-vazio'));
  relatorio.totalLinhas = area.children.length;

  // -------------------------------------------------------------------------
  // 3. O HTML CRU — para a prova nao depender da minha interpretacao
  // -------------------------------------------------------------------------
  relatorio.htmlDaArea = area.innerHTML.slice(0, 900);

  // -------------------------------------------------------------------------
  // 4. AS LIGACOES QUE IMPORTAM
  // -------------------------------------------------------------------------
  // Toda linha ou e um link de playlist, ou e a mensagem de vazio.
  relatorio.todasSaoLinks = relatorio.linhas.length > 0
    && relatorio.linhas.every((l) => l.tag === 'A' && String(l.href ?? '').startsWith('#/playlist/'));
  relatorio.algumaToca = relatorio.linhas.some((l) => l.temClickDePlay);

  // -------------------------------------------------------------------------
  // 5. CLICAR NUMA LINHA MUDA A ROTA?  (o teste do "ir para dentro")
  // -------------------------------------------------------------------------
  // Se houver ao menos uma linha, clica nela e ve se o `location.hash` vira
  // `#/playlist/...`. **E o comportamento que o operador descreveu como certo.**
  if (relatorio.linhas.length) {
    const primeira = area.children[0];
    const hashAntes = location.hash;
    primeira.click();
    await esperar(700);
    relatorio.clique = {
      hashAntes,
      hashDepois: location.hash,
      navegou: location.hash !== hashAntes,
      virouPlaylist: location.hash.startsWith('#/playlist/'),
      // A prova negativa: **nao tocou musica**.
      comecouATocar: (() => {
        const a = document.getElementById('audio-player');
        return Boolean(a && !a.paused && a.currentTime > 0.2);
      })(),
    };
  }
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
