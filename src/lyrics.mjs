/**
 * Converte LRC em linhas { time, text } (segundos). O último offset válido
 * desloca todos os tempos em milissegundos, inclusive linhas anteriores a ele.
 * Na convenção LRC, offset positivo antecipa a exibição e negativo a atrasa.
 */
export function parseSyncedLyrics(value) {
  const linhas = String(value ?? "").split(/\r?\n/);
  let offset = 0;
  for (const linha of linhas) {
    const match = linha.trim().match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (match && Number.isFinite(Number(match[1]))) offset = Number(match[1]) / 1000;
  }

  const resultado = [];
  for (const linha of linhas) {
    const conteudo = linha.trim();
    const prefixo = conteudo.match(/^(?:\[\d{1,3}:\d{2}(?:[.,]\d+|:\d{2})?\])+/);
    if (!prefixo) continue;
    // Enhanced LRC tem marcas por palavra. A interface atual sincroniza linhas;
    // removemos apenas as marcas reconhecidas, mantendo o texto e os tempos da linha.
    const text = conteudo.slice(prefixo[0].length)
      .replace(/<\d{1,3}:[0-5]\d(?:[.,]\d+|:\d{2})?>/g, "").trim() || "♪";
    for (const match of prefixo[0].matchAll(/\[(\d{1,3}):(\d{2})(?:[.,](\d+)|:(\d{2}))?\]/g)) {
      const segundos = Number(match[2]) + (match[3] ? Number(`0.${match[3]}`) : match[4] ? Number(match[4]) / 100 : 0);
      if (segundos >= 60) continue;
      resultado.push({ time: Math.max(0, Number(match[1]) * 60 + segundos - offset), text });
    }
  }
  return resultado.sort((left, right) => left.time - right.time);
}
