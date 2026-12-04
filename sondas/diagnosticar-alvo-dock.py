#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DIAGNOSTICO: por que queue-toggle mede 28px de largura?

HISTORICO DESTE INSTRUMENTO — tres versoes, dois bugs meus:
  v1: funcao recursiva com `for...of` sobre CSSRuleList -> total: 0
  v2: `Array.from` na recursao -> total: 0 de novo
  v3: iteracao DIRETA com indice funciona (412 regras, 398 com seletor)

A licao: `CSSRuleList` aninhado dentro de `evaluate` nao itera de forma
confiavel com `for...of`. Com indice, sim. O instrumento agora achata a arvore
com PILHA e indice, sem recursao.

Isto e o erro nº 8 desta sessao — e o padrao e sempre o mesmo:
um instrumento que nao le o que diz ler nao prova nada.
"""
import json
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4187"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

SEMEAR = """
try {
  const fila = [{ id:'z',entryId:'z',name:'Zebra',creator:'A',durationSeconds:300,source:'audius',streamUrl:'https://e.invalid/z.mp3' }];
  localStorage.setItem('roquetify:playback-session', JSON.stringify({
    currentTrack: fila[0], queueTracks: fila, position:0, volume:0.8,
    playbackRate:1, shuffleEnabled:false, repeatMode:0 }));
} catch (e) {}
"""

JS = """() => {
  // ACHATAMENTO COM PILHA E INDICE.
  // `for...of` sobre CSSRuleList aninhado devolve zero silenciosamente.
  // Com `lista[i]` funciona — foi a unica diferenca entre ver 0 e ver 412.
  const planas = [];
  const pilha = [];
  for (let i = 0; i < document.styleSheets.length; i++) {
    try { pilha.push({ lista: document.styleSheets[i].cssRules, media: 'raiz' }); } catch (e) {}
  }
  while (pilha.length) {
    const { lista, media } = pilha.pop();
    for (let i = 0; i < lista.length; i++) {
      const r = lista[i];
      if (r.selectorText) {
        planas.push({ sel: r.selectorText, w: r.style.width || '', h: r.style.height || '',
                      mh: r.style.minHeight || '', media });
      } else if (r.cssRules) {
        const sub = r.conditionText || r.media ? (r.conditionText || 'media') : media;
        pilha.push({ lista: r.cssRules, media: sub });
      }
    }
  }

  const alvos = ['queue-toggle', 'eq-toggle', 'player-shuffle', 'player-toggle', 'player-next'];
  const resultado = {};
  for (const id of alvos) {
    const el = document.getElementById(id);
    if (!el) { resultado[id] = { erro: 'ausente' }; continue; }
    const cs = getComputedStyle(el);
    const batem = [];
    for (const reg of planas) {
      let casa = false;
      try { casa = el.matches(reg.sel); } catch (e) { continue; }
      if (!casa) continue;
      if (!reg.w && !reg.h && !reg.mh) continue;
      batem.push(reg);
    }
    resultado[id] = {
      classe: el.className,
      computado: cs.width + ' x ' + cs.height,
      regras: batem,
    };
  }
  return { totalRegras: planas.length, alvos: resultado };
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    p.add_init_script(SEMEAR)
    p.goto(URL, wait_until="load")
    p.wait_for_timeout(2500)
    d = p.evaluate(JS)

    print(f"regras achatadas: {d['totalRegras']}")
    print()
    for nome, info in d["alvos"].items():
        if info.get("erro"):
            print(f"  {nome}: {info['erro']}")
            continue
        largura = info["computado"].split(" x ")[0]
        print(f"  {nome}   classe={info['classe']!r}   -> {info['computado']}")
        for reg in info["regras"]:
            vence = "  <<< VENCE" if reg["w"] == largura else ""
            print(f"      {reg['sel'][:66]:68} w={reg['w'] or '-':>7} h={(reg['h'] or reg['mh']) or '-':>7} [{reg['media']}]{vence}")
        print()

    ctx.close()
    b.close()
