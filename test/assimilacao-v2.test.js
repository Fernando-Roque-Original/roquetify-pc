import test from 'node:test';
import assert from 'node:assert/strict';

import {
  pesoPerceptualHz,
  interpolarParabolico,
  espelharBilateral,
  criarRastreadorDePicos,
} from '../src/espectro-perceptual.mjs';

import {
  PRESETS_ESTUDIO,
  EFEITOS_DSP,
  calcularFatoresQ,
  calcularHeadroomEQ,
  validarEfeitoDSP,
} from '../src/equalizador-dsp.mjs';
import { BANDAS, GANHO_MINIMO, GANHO_MAXIMO } from '../src/equalizador.mjs';

import {
  normalizarCanonico,
  limparTituloParaFingerprint,
  fingerprintDeFaixa,
  pontuarCandidatoRapido,
  registrarBuscaCoalescida,
} from '../src/track-fingerprint.mjs';

// --- Spec 1: Espectro Perceptual (Geoxor/Amethyst MIT + crmne/spotifast MIT + IEC 61672-1) ---

test('pesoPerceptualHz normaliza 1 kHz em ~1.0 e tolera entradas invalidas', () => {
  const em1k = pesoPerceptualHz(1000, 1);
  assert.ok(Math.abs(em1k - 1.0) < 0.02, `1kHz deveria ser ~1.0, deu ${em1k}`);
  assert.equal(pesoPerceptualHz(1000, 0), 1);
  assert.equal(pesoPerceptualHz(NaN), 1);
  assert.equal(pesoPerceptualHz(-50), 1);
});

test('interpolarParabolico preserva constante, respeita [0,1] e ignora lixo', () => {
  const dst = new Float32Array(32);
  interpolarParabolico([0.5, 0.5, 0.5, 0.5], dst);
  assert.ok(dst.every((v) => Math.abs(v - 0.5) < 1e-5));

  interpolarParabolico([0, 1, 0, NaN, Infinity, -4], dst, { logaritmico: true });
  assert.ok(dst.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));

  interpolarParabolico([], dst);
  assert.ok(dst.every((v) => v === 0));
});

test('espelharBilateral garante simetria exata nos tres modos', () => {
  const bandas = [0.9, 0.7, 0.5, 0.3, 0.1, 0.05];
  for (const modo of ['centro', 'bordas', 'radial']) {
    const out = new Float32Array(12);
    espelharBilateral(bandas, out, modo);
    for (let i = 0; i < out.length / 2; i++) {
      assert.equal(out[i], out[out.length - 1 - i], `assimetria em ${modo}[${i}]`);
    }
  }
});

test('criarRastreadorDePicos produz decaimento equivalente a 60Hz e 120Hz', () => {
  const r60 = criarRastreadorDePicos(8);
  const r120 = criarRastreadorDePicos(8);
  const pico = new Float32Array(8).fill(1);
  const zero = new Float32Array(8);
  r60.atualizar(pico, 16.667);
  r120.atualizar(pico, 8.333);
  for (let i = 0; i < 30; i++) r60.atualizar(zero, 16.667);
  for (let i = 0; i < 60; i++) r120.atualizar(zero, 8.333);
  assert.ok(
    Math.abs(r60.picos[0] - r120.picos[0]) < 0.03,
    `divergencia entre 60Hz (${r60.picos[0]}) e 120Hz (${r120.picos[0]})`,
  );
  r60.resetar();
  assert.equal(r60.picos[0], 0);
});

// --- Spec 2: Equalizador Studio & DSP (Sandakan/Nora MIT + ChocoMeow/Vocard MIT + spotifast MIT) ---

test('PRESETS_ESTUDIO tem 15 curvas de 10 bandas dentro de [-12, +12] dB', () => {
  const nomes = Object.keys(PRESETS_ESTUDIO);
  assert.equal(nomes.length, 15);
  for (const [nome, ganhos] of Object.entries(PRESETS_ESTUDIO)) {
    assert.equal(ganhos.length, BANDAS.length, `preset ${nome} sem 10 bandas`);
    for (const g of ganhos) {
      assert.ok(g >= GANHO_MINIMO && g <= GANHO_MAXIMO, `preset ${nome} fora do intervalo: ${g}`);
    }
  }
});

test('calcularFatoresQ devolve Q ~ 1.414 para bandas ISO de 1 oitava', () => {
  const qs = calcularFatoresQ(BANDAS);
  assert.equal(qs.length, 10);
  for (const q of qs) {
    assert.ok(q > 1.3 && q < 1.5, `Q fora da faixa de 1 oitava: ${q}`);
  }
});

test('calcularHeadroomEQ mantem preamp 0 no plano e atenua boosts fortes sem clipping', () => {
  const plano = calcularHeadroomEQ([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(plano.preampDb, 0);
  assert.equal(plano.preampLinear, 1);
  assert.equal(plano.limiter.threshold, -1.0);

  const forte = calcularHeadroomEQ([12, 10, 6, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(forte.preampDb < 0 && forte.preampLinear < 1);
});

test('validarEfeitoDSP valida escopo e clampeia sem lancar excecao', () => {
  assert.ok(Object.keys(EFEITOS_DSP).includes('nightcore'));
  const ok = validarEfeitoDSP('nightcore', { speed: 1.25, preservesPitch: 0 });
  assert.equal(ok.ok, true);
  assert.equal(ok.valores.speed, 1.25);

  const fora = validarEfeitoDSP('nightcore', { speed: 99 });
  assert.equal(fora.ok, false);
  assert.equal(fora.valores.speed, 2.0);

  const desconhecido = validarEfeitoDSP('inexistente', {});
  assert.equal(desconhecido.ok, false);
  assert.equal(desconhecido.valores, null);
});

// --- Spec 3: Fingerprint Canonico & Busca Coalescida (crmne/spotifast MIT) ---

test('normalizarCanonico remove invisiveis, apostrofos e converte & para and', () => {
  assert.equal(normalizarCanonico("Fran's\u200b Café"), 'frans cafe');
  assert.equal(normalizarCanonico('Simon & Garfunkel'), 'simon and garfunkel');
});

test('fingerprintDeFaixa colapsa remasters/feat mas preserva type e versao ao vivo', () => {
  const a = fingerprintDeFaixa({
    type: 'tracks', name: 'Bohemian Rhapsody (Remastered 2011)', creator: 'Queen;Queen', durationSeconds: 354,
  });
  const b = fingerprintDeFaixa({
    type: 'tracks', name: 'Bohemian Rhapsody - Remaster', creator: 'Queen feat. Choir', durationSeconds: 355,
  });
  assert.equal(a, b);

  const artista = fingerprintDeFaixa({ type: 'artists', name: 'Bohemian Rhapsody', creator: 'Queen', durationSeconds: 354 });
  assert.notEqual(a, artista, 'type diferente nunca pode colidir');

  const aoVivo = fingerprintDeFaixa({ type: 'tracks', name: 'Bohemian Rhapsody (Ao Vivo)', creator: 'Queen', durationSeconds: 410 });
  assert.notEqual(a, aoVivo, 'versao ao vivo nao deve fundir com estudio');
});

test('pontuarCandidatoRapido rejeita deriva > 30s e prioriza letra sincronizada', () => {
  const alvo = { title: 'Under Pressure', artist: 'Queen', durationSeconds: 248 };
  const longe = pontuarCandidatoRapido({ title: 'Under Pressure', artist: 'Queen', durationSeconds: 340 }, alvo);
  assert.equal(longe, null);

  const plain = pontuarCandidatoRapido({ title: 'Under Pressure', artist: 'Queen', durationSeconds: 248, hasPlainLyrics: true }, alvo);
  const synced = pontuarCandidatoRapido({ title: 'Under Pressure', artist: 'Queen', durationSeconds: 248, hasSyncedLyrics: true }, alvo);
  assert.ok(synced > plain && plain >= 1000);
});

test('registrarBuscaCoalescida substitui prefixos intermediarios no mesmo runId', () => {
  let estado = { historico: ['queen'], ultimoRegistrado: null };
  estado = registrarBuscaCoalescida(estado.historico, 'pink', { runId: 1, digitando: true, ultimoRegistrado: estado.ultimoRegistrado });
  estado = registrarBuscaCoalescida(estado.historico, 'pink fl', { runId: 1, digitando: true, ultimoRegistrado: estado.ultimoRegistrado });
  estado = registrarBuscaCoalescida(estado.historico, 'pink floyd', { runId: 1, digitando: true, ultimoRegistrado: estado.ultimoRegistrado });
  assert.deepEqual(estado.historico, ['pink floyd', 'queen']);
  assert.equal(limparTituloParaFingerprint('Song (Official Audio)'), 'Song');
});
