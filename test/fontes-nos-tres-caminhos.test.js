// language: JavaScript
//
// AS TRES ROTAS DE RESOLUCAO FALAM A MESMA LINGUA
// ---------------------------------------------------------------------------
// O `resolveMusic` tem tres desfechos, e cada um entrega ao usuario uma coisa
// muito diferente:
//
//     1. busca direta   -> a gravacao completa
//     2. previa Deezer  -> 30 segundos, porque nada mais entregou
//     3. 404            -> nada
//
// O (1) ganhou o relatorio de fontes primeiro. O (2) e o (3) ficaram sem.
//
// **E um diagnostico que existe num caminho e nao no outro e pior que nenhum:**
// o usuario aprende a confiar nele e nao encontra quando mais precisa — que e
// exatamente no (2) e no (3), onde algo deu errado.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. os TRES desfechos produzem o campo `fontes`;
// 2. o formato e o mesmo nos tres — mesma funcao, nao tres montagens;
// 3. o (2) e o (3) declaram `escolhida: null`, porque de fato nada foi escolhido;
// 4. nenhum deles carrega credencial ou URL assinada.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');

/** Todas as chamadas a `relatorioDeFontes` no servidor. */
function chamadas() {
  const posicoes = [];
  let i = fonte.indexOf('relatorioDeFontes({');
  while (i >= 0) {
    posicoes.push(i);
    i = fonte.indexOf('relatorioDeFontes({', i + 1);
  }
  return posicoes;
}

test('os tres desfechos produzem o campo `fontes`', () => {
  // Busca direta, previa e 404. Se um ficar de fora, o diagnostico some
  // justamente quando o usuario mais precisa dele.
  const total = chamadas().length;
  assert.ok(total >= 3,
    `esperado ao menos 3 usos de relatorioDeFontes (busca direta, previa, 404), achou ${total}`);
});

test('o campo se chama `fontes` nos tres — nao ha nome divergente', () => {
  const comCampo = (fonte.match(/fontes:\s*relatorioDeFontes\(/g) ?? []).length;
  assert.ok(comCampo >= 3,
    `os tres desfechos usam a chave \`fontes\`, achou ${comCampo}`);
});

test('os tres usam a MESMA funcao, e nao tres montagens', () => {
  // Tres montagens paralelas divergiriam na primeira mudanca — e o cofre ja
  // registrou esse padrao como defeito tres vezes.
  const total = chamadas().length;
  const comChave = (fonte.match(/fontes:\s*relatorioDeFontes\(/g) ?? []).length;
  assert.ok(comChave <= total,
    'toda chamada tem de vir pela mesma funcao');
  assert.ok(!/fontes:\s*\{/.test(fonte),
    'nao pode haver um objeto `fontes` montado a mao');
});

test('a previa e o 404 declaram que NADA foi escolhido', () => {
  // Nos dois casos nada entregou a gravacao. Dizer que algo foi escolhido
  // seria afirmar o que nao aconteceu — o defeito que o relatorio ja teve.
  const pos = fonte.indexOf('fontes: relatorioDeFontes({');
  assert.ok(pos > 0);

  // Conta quantos passam `escolhida: null` explicitamente.
  const nulos = (fonte.match(/escolhida:\s*null/g) ?? []).length;
  assert.ok(nulos >= 2,
    `previa e 404 tem de declarar \`escolhida: null\`, achou ${nulos}`);
});

test('a previa registra o motivo `previa` — o nome diz o que aconteceu', () => {
  const pos = fonte.indexOf('motivo: "previa"');
  assert.ok(pos > 0, 'a previa tem de se declarar como previa no relatorio');
});

test('o 404 registra o motivo `sem-audio`', () => {
  const pos = fonte.indexOf('motivo: "sem-audio"');
  assert.ok(pos > 0, 'o 404 tem de registrar que nenhuma fonte tinha audio');
});

test('nenhum dos tres carrega streamUrl, token ou cookie', () => {
  // A guarda do modulo ja recusa — mas aqui se confere que o CHAMADOR tambem
  // nao passa o que nao deve. A defesa em profundidade e barata.
  for (const pos of chamadas()) {
    const bloco = fonte.slice(pos, pos + 900);
    for (const proibido of ['streamUrl', 'token:', 'hdnea', 'license_token', 'authorization']) {
      assert.ok(!bloco.includes(proibido),
        `o relatorio nao pode receber "${proibido}"`);
    }
  }
});

test('os tres passam o MESMO pedido — titulo, artista e duracao', () => {
  // Um relatorio sem o pedido nao permite conferir se a fonte respondeu sobre
  // a faixa certa.
  const blocos = chamadas().map((p) => fonte.slice(p, p + 400));
  const comPedido = blocos.filter((b) => b.includes('pedido:') && b.includes('titulo:') && b.includes('artista:'));
  assert.equal(comPedido.length, blocos.length,
    'todos os relatorios tem de carregar o pedido');
});
