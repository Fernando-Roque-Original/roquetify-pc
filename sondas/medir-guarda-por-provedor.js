// Codigo de NAVEGADOR: a guarda da previa recusa em VARIAS consultas, nao so numa?
// Arquivo separado de proposito: codigo de browser dentro de template literal
// quebra na crase.
//
// ===========================================================================
// O QUE FALTA PROVAR
// ===========================================================================
// MEDIDO: com "funk brasileiro", a guarda recusou a previa — o `<audio>` recebeu
// `src` vazio e a mensagem *"So foi encontrada uma previa ou fonte parcial"*.
//
// **Mas foi UMA consulta.** E a correcao tocou **quatro provedores**
// (`musicbrainz`, `deezer`, `itunes`, `spotify`).
//
// **A pergunta:** um provedor que eu nao exercitei ainda pode deixar passar?
//
// ===========================================================================
// O QUE ESTA SONDA FAZ — a matriz consulta x provedor
// ===========================================================================
// Para cada consulta:
//   1. navega pela ROTA (`#/search/<termo>`) — a licao da sonda anterior
//   2. le o `data-item-id` de cada card (que carrega a fonte)
//   3. **escolhe um card de cada FONTE DE CATALOGO presente**
//   4. clica em "Ouvir" (o `track-index` — o texto dele e o numero)
//   5. mede o `<audio>`: o `src` e de previa? a duracao e 30 s?
//
// **E reporta por FONTE, nao por consulta** — porque o defeito era de provedor.
//
// ===========================================================================
// OS SELETORES, que custaram tres erros para acertar
// ===========================================================================
//   - a fonte esta no `data-item-id` do `<article class="track-row">`
//   - a busca e por ROTA (`#/search/<termo>`), nao digitando no campo
//   - o botao de tocar e o `.track-index`, cujo TEXTO e o numero; o
//     `aria-label` e que diz "Ouvir <nome>"

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 300) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { porFonte: {}, tentativas: [] };

try {
  relatorio.chavesAntes = Object.keys(localStorage);
  try { localStorage.clear(); } catch { /* storage indisponivel */ }

  // As fontes que dependem do resolvedor — derivadas do /api/providers.
  const provedores = await fetch('/api/providers').then((r) => r.json());
  const deCatalogo = new Set((provedores.providers ?? [])
    .filter((p) => String(p.audioScope ?? 'full') !== 'full')
    .map((p) => String(p.id)));
  relatorio.fontesDeCatalogo = [...deCatalogo];

  const audio = document.getElementById('audio-player');
  const status = document.getElementById('source-status');
  if (!audio) return { __erro: 'sem #audio-player' };

  const CONSULTAS = ['funk brasileiro', 'jazz', 'the weeknd', 'lofi hip hop'];

  for (const termo of CONSULTAS) {
    location.hash = `#/search/${encodeURIComponent(termo)}`;
    await esperar(600);

    const renderizou = await esperarPor(
      () => [...document.querySelectorAll('article[data-item-id]')].length > 0,
      30000,
    );
    if (!renderizou) { relatorio.tentativas.push({ termo, erro: 'a rota nao renderizou' }); continue; }
    await esperar(1500);

    // **Um card por FONTE de catalogo** — para exercitar os quatro provedores.
    const cards = [...document.querySelectorAll('article[data-item-id]')];
    const porFonte = new Map();
    for (const el of cards) {
      const fonte = String(el.getAttribute('data-item-id') ?? '').split(':')[0];
      if (!deCatalogo.has(fonte)) continue;
      if (!porFonte.has(fonte)) porFonte.set(fonte, el);
    }

    for (const [fonte, el] of porFonte) {
      const botao = [...el.querySelectorAll('button')]
        .find((b) => b.classList.contains('track-index')
          || /ouvir/i.test(b.getAttribute('aria-label') ?? ''));
      if (!botao) continue;

      const nome = el.querySelector('strong')?.textContent ?? '?';
      // Zera o audio antes de cada teste — senao um `src` antigo contamina.
      audio.pause(); audio.removeAttribute('src'); audio.load();
      await esperar(200);

      botao.click();
      await esperarPor(
        () => audio.src || /previa|preview|completa|nao foi/i.test(status?.textContent ?? ''),
        30000,
      );
      await esperar(1500);

      const src = String(audio.src ?? '');
      const medida = {
        termo, fonte, nome,
        src: src.replace(/^https?:\/\/[^/]+/, '').slice(0, 70),
        ehCDNDePrevia: /preview|cdnt-preview/i.test(src),
        duracao: Math.round((audio.duration || 0) * 10) / 10,
        readyState: audio.readyState,
        erroDeMidia: audio.error?.code ?? null,
        mensagem: (status?.textContent ?? '').slice(0, 100),
      };

      // **A VERDADE POR FONTE:** a pior observacao manda.
      const anterior = relatorio.porFonte[fonte];
      const deixouPassar = medida.ehCDNDePrevia || (medida.duracao > 0 && medida.duracao < 45);
      if (!anterior) {
        relatorio.porFonte[fonte] = { testado: 1, deixouPassar: deixouPassar ? 1 : 0, exemplos: [medida] };
      } else {
        anterior.testado += 1;
        if (deixouPassar) anterior.deixouPassar += 1;
        if (anterior.exemplos.length < 2) anterior.exemplos.push(medida);
      }
      relatorio.tentativas.push(medida);

      audio.pause(); audio.removeAttribute('src'); audio.load();
      await esperar(500);
    }
  }
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
