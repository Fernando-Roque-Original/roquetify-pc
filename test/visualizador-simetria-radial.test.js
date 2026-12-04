import test from 'node:test';
import assert from 'node:assert/strict';
import {
  amostrarBandaRadialSimetrica,
  geometriaDoAnel,
  desenhar,
  REPOUSO_DA_BARRA,
  FOLGA_DO_HALO,
} from '../src/visualizador-desenho.mjs';

test('amostrarBandaRadialSimetrica garante simetria bilateral exata (zero degrau as 5h)', () => {
  // Perfil realista de musica: graves altos nas bandas 0..15, agudos quase zero em 36..47
  const n = 48;
  const bandas = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (i < 16) bandas[i] = 0.85;
    else if (i < 32) bandas[i] = 0.45;
    else bandas[i] = 0.02;
  }

  for (let i = 0; i < n / 2; i++) {
    const esquerda = amostrarBandaRadialSimetrica(bandas, i, n);
    const direita = amostrarBandaRadialSimetrica(bandas, n - 1 - i, n);
    assert.ok(
      Math.abs(esquerda - direita) < 1e-9,
      `simetria quebrada em i=${i} vs ${n - 1 - i}: ${esquerda} != ${direita}`,
    );
  }

  // Fechamento de 360 graus: banda 0 e banda 47 coincidem exatamente (sem degrau!)
  const degrauFechamento = Math.abs(
    amostrarBandaRadialSimetrica(bandas, 0, n) - amostrarBandaRadialSimetrica(bandas, n - 1, n),
  );
  assert.ok(degrauFechamento < 1e-9, `degrau no fechamento: ${degrauFechamento}`);
});

test('amostrarBandaRadialSimetrica preserva silencio exato e rejeita entradas invalidas', () => {
  const silencio = new Float32Array(48);
  for (let i = 0; i < 48; i++) {
    assert.equal(amostrarBandaRadialSimetrica(silencio, i, 48), 0);
  }
  assert.equal(amostrarBandaRadialSimetrica(null, 0, 48), 0);
  assert.equal(amostrarBandaRadialSimetrica([], 0, 48), 0);
  assert.equal(amostrarBandaRadialSimetrica([NaN, Infinity, -5, 9], 0, 4) >= 0, true);
  assert.equal(amostrarBandaRadialSimetrica([NaN, Infinity, -5, 9], 0, 4) <= 1, true);
});

test('geometriaDoAnel ancora largura das agulhas na borda do aro e evita fusao de blooms', () => {
  const g = geometriaDoAnel(414, 414, 48, 282, 'liso', 'barras');
  assert.ok(g.larguraBarra >= 1.5 && g.larguraBarra <= 6.2, `larguraBarra fora da faixa: ${g.larguraBarra}`);
  // Passo real no perimetro interno do aro (r = 141): 2*pi*141/48 ~= 18.46px
  assert.ok(g.passo > 16 && g.passo < 21, `passo interno inesperado: ${g.passo}`);
  assert.ok(REPOUSO_DA_BARRA <= 0.15, `repouso alto demais: ${REPOUSO_DA_BARRA}`);
  assert.ok(FOLGA_DO_HALO <= 0.8, `folga do halo apertada: ${FOLGA_DO_HALO}`);
});

test('curva|onda usa ladoDoAro dinamico em vez de 0.4095 fixo', () => {
  const raiosDe = (ladoDoAro) => {
    const pontos = [];
    const ctx = {
      clearRect() {}, beginPath() {}, closePath() {}, stroke() {}, fill() {},
      save() {}, restore() {}, setLineDash() {}, arc() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      moveTo(x, y) { pontos.push(Math.hypot(x - 207, y - 207)); },
      lineTo(x, y) { pontos.push(Math.hypot(x - 207, y - 207)); },
      lineCap: '', lineJoin: '', lineWidth: 0, strokeStyle: '', fillStyle: '', globalAlpha: 1,
    };
    const bandas = new Float32Array(48).fill(0.5);
    desenhar(ctx, {
      alturas: bandas, largura: 414, altura: 414,
      estilo: 'curva', forma: 'onda', continuo: false, tocando: 1, ladoDoAro,
    });
    return pontos.reduce((a, b) => a + b, 0) / pontos.length;
  };
  const aroPequeno = raiosDe(220);
  const aroGrande = raiosDe(320);
  assert.ok(aroGrande > aroPequeno + 10, `anel nao acompanhou ladoDoAro: ${aroPequeno.toFixed(1)} -> ${aroGrande.toFixed(1)}`);
});
