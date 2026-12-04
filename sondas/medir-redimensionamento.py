#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O REDIMENSIONAMENTO QUEBRA O LAYOUT?

O operador relatou: *"as vezes ao usar o web version ao diminuir a guia ele fica
todo mal feito"*.

Isso e DIFERENTE de carregar em varias resolucoes. Carregar mede o breakpoint
inicial. **Redimensionar mede o layout que reage a mudanca** — e sao coisas
diferentes quando ha estado acumulado (larguras calculadas uma vez, scroll
horizontal residual, `grid-template-columns` fixo).

Esta sonda: carrega LARGO, encolhe AOS POUCOS, e verifica em cada passo se
aparece rolagem horizontal ou elemento estourando a viewport.
"""
import json
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4187"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

SEMEAR = """
try {
  const fila = [
    { id:'z',entryId:'z',name:'Zebra',creator:'Anitta',durationSeconds:300,source:'audius',streamUrl:'https://e.invalid/z.mp3' },
    { id:'a',entryId:'a',name:'Abelha',creator:'Zeca',durationSeconds:100,source:'audius',streamUrl:'https://e.invalid/a.mp3' },
  ];
  localStorage.setItem('roquetify:playback-session', JSON.stringify({
    currentTrack: fila[0], queueTracks: fila, position:0, volume:0.8,
    playbackRate:1, shuffleEnabled:false, repeatMode:0 }));
} catch (e) {}
"""

MEDIR = """() => {
  const doc = document.documentElement;
  const overflowX = doc.scrollWidth - doc.clientWidth;

  // Quem estoura? Varre os elementos visiveis e acha os que passam da viewport.
  const estouram = [];
  const largura = doc.clientWidth;
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    // Passa da direita da viewport em mais de 1px?
    if (r.right > largura + 1) {
      estouram.push({
        tag: el.tagName + (el.id ? '#' + el.id : '') + (el.className ? '.' + String(el.className).split(' ').slice(0,2).join('.') : ''),
        right: Math.round(r.right), largura: Math.round(r.width),
      });
    }
  }
  // Os maiores estouros primeiro, no maximo 6
  estouram.sort((a, b) => b.right - a.right);

  return {
    scrollWidth: doc.scrollWidth,
    clientWidth: doc.clientWidth,
    overflowX,
    total: estouram.length,
    piores: estouram.slice(0, 6),
  };
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    p = b.new_page(viewport={"width": 1920, "height": 900})
    p.add_init_script(SEMEAR)
    p.goto(URL, wait_until="load")
    p.wait_for_timeout(2500)

    print("=" * 78)
    print("REDIMENSIONAMENTO — encolhendo a janela com o app JA carregado")
    print("=" * 78)
    print()

    larguras = [1920, 1600, 1366, 1280, 1100, 1024, 900, 820, 768, 700, 620, 560, 480, 420, 390]
    problemas = []

    for w in larguras:
        p.set_viewport_size({"width": w, "height": 900})
        p.wait_for_timeout(450)
        d = p.evaluate(MEDIR)
        marca = "OK " if d["overflowX"] <= 0 and d["total"] == 0 else "RUIM"
        print(f"  [{marca}] {w:>5}px  scroll={d['scrollWidth']:>5} client={d['clientWidth']:>5} "
              f"overflow={d['overflowX']:>4}  estouram={d['total']}")
        if d["total"]:
            for e in d["piores"][:3]:
                print(f"           {e['tag'][:58]:60} right={e['right']:>5} w={e['largura']}")
        if d["overflowX"] > 0 or d["total"] > 0:
            problemas.append((w, d))

    print()
    print("=" * 78)
    if problemas:
        print(f">>> {len(problemas)} largura(s) com problema:")
        for w, d in problemas:
            print(f"      {w}px -> overflow {d['overflowX']}px, {d['total']} elemento(s) passando")
        sys.exit(1)
    print(">>> SEM ROLAGEM HORIZONTAL E SEM ESTOURO EM NENHUMA LARGURA")

    b.close()
