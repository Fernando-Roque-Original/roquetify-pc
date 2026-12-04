import assert from "node:assert/strict";
import test from "node:test";
import { parseSyncedLyrics } from "../src/lyrics.mjs";

test("LRC preserva o contrato time/text e aceita frações de segundo", () => {
  assert.deepEqual(parseSyncedLyrics("[01:02.50]  Olá mundo  \r\n[00:03]Intro"), [
    { time: 3, text: "Intro" }, { time: 62.5, text: "Olá mundo" }
  ]);
});

test("LRC expande todos os timestamps de uma mesma linha", () => {
  assert.deepEqual(parseSyncedLyrics("[00:10][00:20.25][01:00]Refrão"), [
    { time: 10, text: "Refrão" }, { time: 20.25, text: "Refrão" }, { time: 60, text: "Refrão" }
  ]);
});

test("offset positivo antecipa todo o documento mesmo declarado ao final", () => {
  assert.deepEqual(parseSyncedLyrics("[00:01]Um\n[00:02]Dois\n[offset:+500]"), [
    { time: 0.5, text: "Um" }, { time: 1.5, text: "Dois" }
  ]);
});

test("offset negativo atrasa a exibição em milissegundos", () => {
  assert.deepEqual(parseSyncedLyrics("[offset:-1500]\n[00:01]Um\n[00:03]Três"), [
    { time: 2.5, text: "Um" }, { time: 4.5, text: "Três" }
  ]);
});

test("antecipação não produz tempo negativo", () => {
  assert.deepEqual(parseSyncedLyrics("[offset:+1500]\n[00:01]Um"), [
    { time: 0, text: "Um" }
  ]);
});

test("metadados e texto sem timestamp não viram linhas cantadas", () => {
  assert.deepEqual(parseSyncedLyrics("[ar:Artista]\n[ti:Título]\n[al:Álbum]\n[by:Autor]\ntexto\n[00:04]Música"), [
    { time: 4, text: "Música" }
  ]);
});

test("ordenação mantém a ordem de entrada quando os tempos coincidem", () => {
  assert.deepEqual(parseSyncedLyrics("[00:03]Três\n[00:01]Primeiro\n[00:01]Segundo"), [
    { time: 1, text: "Primeiro" }, { time: 1, text: "Segundo" }, { time: 3, text: "Três" }
  ]);
});

test("linha vazia sincronizada usa nota musical", () => {
  assert.deepEqual(parseSyncedLyrics("[00:00]  \n[00:10][00:20]"), [
    { time: 0, text: "♪" }, { time: 10, text: "♪" }, { time: 20, text: "♪" }
  ]);
});

test("segundos fora do intervalo não viram timestamps válidos", () => {
  assert.deepEqual(parseSyncedLyrics("[00:60]Inválido\n[00:99.5]Inválido\n[-1:00]Inválido\n[00:59.999]Válido"), [
    { time: 59.999, text: "Válido" }
  ]);
});

test("entrada ausente e offset inválido são tolerados", () => {
  assert.deepEqual(parseSyncedLyrics(null), []);
  assert.deepEqual(parseSyncedLyrics(undefined), []);
  assert.deepEqual(parseSyncedLyrics("[offset:abc]\n[00:01]Um"), [{ time: 1, text: "Um" }]);
});

test("offset aceita espaços ao redor do valor e continua global", () => {
  assert.deepEqual(parseSyncedLyrics("[00:01]Um\n[offset: +500 ]\n[00:02]Dois"), [
    { time: 0.5, text: "Um" }, { time: 1.5, text: "Dois" }
  ]);
});

test("decimal com vírgula mantém a precisão e expande múltiplos horários", () => {
  assert.deepEqual(parseSyncedLyrics("[00:01,25][00:02,125]Refrão"), [
    { time: 1.25, text: "Refrão" }, { time: 2.125, text: "Refrão" }
  ]);
});

test("terceiro campo de dois dígitos representa centésimos sem ambiguidade", () => {
  assert.deepEqual(parseSyncedLyrics("[01:02:50]Centésimos\n[00:03:125]Ambíguo\n[00:04:5]Ambíguo\n[00:60:00]Inválido"), [
    { time: 62.5, text: "Centésimos" }
  ]);
});

test("tags enhanced LRC saem do texto sem inventar tempos por palavra", () => {
  assert.deepEqual(parseSyncedLyrics("[00:10][00:20]<00:10.00>Olá <00:10.50>mundo<00:11.00>!"), [
    { time: 10, text: "Olá mundo!" }, { time: 20, text: "Olá mundo!" }
  ]);
});

test("só remove tags de tempo válidas e mantém outros sinais do texto", () => {
  assert.deepEqual(parseSyncedLyrics("[00:01]<00:01,25><00:02:50>  <3 <b>amor</b> <00:99.00>"), [
    { time: 1, text: "<3 <b>amor</b> <00:99.00>" }
  ]);
  assert.deepEqual(parseSyncedLyrics("[00:01]<00:01.00>"), [{ time: 1, text: "♪" }]);
});
