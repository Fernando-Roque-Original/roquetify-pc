// MEDICAO: de onde vem o INVALID_CREDENTIAL na importacao de playlist?
//
// ===========================================================================
// A DEDUCAO QUE EU IA FAZER, E POR QUE NAO A FIZ
// ===========================================================================
// Lendo `playlist-import-providers.mjs:38-42`, eu conclui que a validacao so
// rejeita credencial que NAO seja string ou que tenha `\r\n`. E o servidor
// passa `apiKey: youtubeKeyFor(request)`, que devolve `""` sem chave — string
// vazia passaria.
//
// **Ou seja: a leitura do codigo NAO explica o erro que o curl recebeu.**
// Quando a leitura nao explica a medicao, o caminho e medir MAIS — nao deduzir
// melhor. Foi assim que eu errei varias vezes hoje.
//
// Este script chama o importador DIRETO, com as mesmas opcoes que o servidor
// monta, e mostra onde ele para.
import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';

const PLAYLIST = '37i9dQZF1DXcBWIGoYBM5M';   // uma playlist publica do Spotify

/** Reproduz o que o servidor faz — inclusive os valores que podem ser a causa. */
async function tentar(rotulo, opcoes) {
  process.stdout.write(`\n  --- ${rotulo} ---\n`);
  try {
    const r = await fetchPlaylistImport(opcoes);
    console.log(`    [ok] ${r.tracks.length} faixas  nome="${r.name}"`);
    console.log(`         completude: ${JSON.stringify(r.importCompleteness)}`);
    if (r.tracks.length) {
      const t = r.tracks[0];
      console.log(`         primeira: ${t.name} -- ${t.creator ?? t.artist ?? '?'}`);
    }
    return r;
  } catch (erro) {
    console.log(`    [XX] ${erro.message}`);
    console.log(`         code=${erro.code ?? '(sem)'}  httpStatus=${erro.httpStatus ?? '(sem)'}`);
    return null;
  }
}

console.log('='.repeat(88));
console.log('DE ONDE VEM O "Credencial invalida" NA IMPORTACAO DE PLAYLIST?');
console.log('='.repeat(88));

// A) O que o SERVIDOR monta hoje quando NAO ha chave do YouTube e NAO ha token.
//    `youtubeKeyFor` devolve `""` sem chave — e `accessToken` fica `undefined`.
await tentar('A) como o servidor monta: apiKey="" e accessToken=undefined', {
  provider: 'spotify', id: PLAYLIST, apiKey: '', accessToken: undefined, publicPreview: true,
});

// B) Sem a chave `apiKey` de jeito nenhum — para ver se ela e a causa.
await tentar('B) sem apiKey (undefined) e sem accessToken', {
  provider: 'spotify', id: PLAYLIST, publicPreview: true,
});

// C) Com `apiKey: null` — outro valor plausivel.
await tentar('C) apiKey=null', {
  provider: 'spotify', id: PLAYLIST, apiKey: null, publicPreview: true,
});

// D) O caso LIMPO: so `publicPreview`, nada de credencial.
await tentar('D) so publicPreview (o caso sem chave, do jeito que o modulo espera)', {
  provider: 'spotify', id: PLAYLIST, publicPreview: true,
});

// E) YouTube sem chave — para comparar a mensagem (deve ser API_KEY_REQUIRED,
//    e nao INVALID_CREDENTIAL: sao portoes DIFERENTES).
await tentar('E) youtube sem chave (o portao da L43)', {
  provider: 'youtube', id: 'PLrAXtmRdnEQy6nuLMHjMZOz59Oq8s2Zhe',
});

console.log();
console.log('='.repeat(88));
