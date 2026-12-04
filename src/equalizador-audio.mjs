// JavaScript ES2022 — a cadeia de filtros do equalizador no <audio>.
//
// ===========================================================================
// O RISCO QUE MANDA NO DESENHO DESTE MODULO
// ===========================================================================
// `createMediaElementSource(audio)` tem duas propriedades que tornam um EQ mal
// ligado pior que nenhum EQ:
//
//   1. SO PODE SER CHAMADO UMA VEZ por elemento. Chamar de novo LANCA
//      `InvalidStateError`. Nao ha como "tentar de novo" depois.
//
//   2. DEPOIS DE CRIADA A FONTE, O AUDIO SAI PELA AudioContext — nao mais
//      direto pelo elemento. Se o grafo nao estiver conectado ao `destination`,
//      **a musica fica MUDA**. Sem erro, sem aviso: o player simplesmente
//      para de soar.
//
// A prova disso esta no proprio teste: existe um caso que liga o EQ e verifica
// que o destino continua conectado. Se alguem algum dia "otimizar" a cadeia e
// esquecer a reconexao, o teste acusa antes de o usuario ouvir silencio.
//
// ===========================================================================
// AS DECISOES
// ===========================================================================
// - A cadeia e montada UMA VEZ, na primeira vez que o EQ e realmente usado.
//   Quem nunca liga o EQ nunca cria AudioContext — nao gasta recurso nem
//   arrisca o grafo.
//
// - Com o EQ DESLIGADO, os filtros ficam com ganho 0, e nao desconectados.
//   Desconectar e reconectar a cada alternancia multiplica as chances de um
//   estado intermediario silencioso. Ganho 0 e transparente e atomico.
//
// - Se QUALQUER passo falhar, a funcao devolve `{ ok: false }` e o audio
//   continua no caminho original. **O EQ nunca e a razao de uma musica nao
//   tocar** — e a razao de este modulo devolver estado em vez de lancar.

import { BANDAS, PRESETS, normalizarGanhos, ganhosDoPreset, Q_PADRAO } from './equalizador.mjs?v=70';

/**
 * Cria (uma vez) e mantem a cadeia do equalizador ligada a um elemento <audio>.
 *
 * Devolve um objeto com metodos; nenhum deles lanca. `disponivel` diz se a
 * cadeia chegou a ser montada — quando `false`, tudo aqui e inerte e o audio
 * segue o caminho normal.
 */
export function criarCadeiaEQ(audio, criarContexto = () => new (globalThis.AudioContext ?? globalThis.webkitAudioContext)()) {
  let contexto = null;
  let fonte = null;
  let filtros = [];
  let ligado = false;
  let falha = null;

  /**
   * Monta a cadeia, se ainda nao existir.
   *
   * O `try` envolve TUDO: um navegador sem `AudioContext`, uma politica que
   * bloqueia a criacao, um `createMediaElementSource` que lanca porque alguem
   * ja chamou — todos os casos terminam em `falha` preenchida e o audio
   * intacto.
   */
  function garantirCadeia() {
    if (contexto && fonte) return true;
    if (falha) return false;
    try {
      contexto = criarContexto();
      if (!contexto || typeof contexto.createMediaElementSource !== 'function') {
        falha = 'Web Audio API não disponível.';
        contexto = null;
        return false;
      }

      fonte = contexto.createMediaElementSource(audio);

      // A cadeia: fonte -> filtro[0] -> ... -> filtro[9] -> destino.
      filtros = BANDAS.map((hz, i) => {
        const f = contexto.createBiquadFilter();
        // As PONTAS sao prateleira, nao sino. Um sino em 31 Hz atenuaria
        // tambem tudo abaixo dele, que nao esta sendo processado; com
        // prateleira o extremo age sobre toda a faixa que sobra.
        f.type = i === 0 ? 'lowshelf' : i === BANDAS.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = hz;
        if (f.type === 'peaking') f.Q.value = Q_PADRAO;
        f.gain.value = 0;
        return f;
      });

      let anterior = fonte;
      for (const f of filtros) { anterior.connect(f); anterior = f; }
      // A RECONEXAO AO DESTINO E O PASSO QUE, SE FALTAR, SILENCIA O PLAYER.
      anterior.connect(contexto.destination);
      return true;
    } catch (erro) {
      falha = erro?.message ?? 'Não foi possível iniciar o equalizador.';
      // Estado limpo: se a fonte foi criada mas a cadeia falhou no meio, o
      // audio JA sai pela AudioContext — entao tentamos ao menos ligar direto
      // no destino, para nao deixar silencio.
      try { fonte?.connect(contexto.destination); } catch { /* sem saida */ }
      fonte = null;
      filtros = [];
      return false;
    }
  }

  return {
    get disponivel() { return Boolean(contexto && fonte && filtros.length); },
    get motivo() { return falha; },
    get ligado() { return ligado; },
    get contexto() { return contexto; },

    /** Aplica ganhos e estado. Devolve `true` quando a cadeia esta ativa. */
    aplicar(estado) {
      const ativo = estado?.ativo === true;
      const ganhos = normalizarGanhos(estado?.ganhos);

      // =====================================================================
      // SEM GANHO A APLICAR, A CADEIA NAO E MONTADA — esteja ligado ou nao
      // =====================================================================
      // A guarda anterior so cobria `!ativo`. Com `ativo: true` e ganhos
      // zerados, ela montava a cadeia assim mesmo.
      //
      // **Montar a cadeia MUDA O CAMINHO DO AUDIO**: depois de
      // `createMediaElementSource`, o som sai pela AudioContext, nao mais pelo
      // elemento. Fazer isso sem ganho nenhum a aplicar e criar risco de
      // silencio sem nenhuma contrapartida sonora.
      //
      // Dois testes pegaram: "EQ desligado com tudo em zero NAO cria
      // AudioContext" e "estado invalido nao quebra nem liga nada" (com
      // `ganhos: null`, que normaliza para zeros). Um estado que nao altera o
      // som nao pode alterar o encanamento.
      const temGanho = ganhos.some((g) => g !== 0);
      if (!ativo || !temGanho) {
        ligado = false;
        if (this.disponivel) for (const f of filtros) f.gain.value = 0;
        return false;
      }

      if (!garantirCadeia()) { ligado = false; return false; }

      filtros.forEach((f, i) => {
        f.gain.value = ganhos[i] ?? 0;
      });
      ligado = true;
      return true;
    },

    /** Ganho efetivo de uma banda, para teste e para leitura. */
    ganhoDe(indice) {
      return filtros[indice]?.gain.value ?? 0;
    },

    /** Desliga sem desmontar: os filtros vao a zero. */
    desligar() {
      ligado = false;
      for (const f of filtros) f.gain.value = 0;
    },
  };
}

/** Os ganhos de um preset, prontos para aplicar. Reexportado por conveniencia. */
export { ganhosDoPreset, PRESETS };
