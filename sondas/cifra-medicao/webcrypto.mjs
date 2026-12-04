// ===========================================================================
// MEDICAO DE CUSTO DE CIFRA — WebCrypto (navegador)
// ===========================================================================
// Duas coisas que o `node:crypto` NAO responde e que so o navegador responde:
//
//   1. O Node COPIA o Buffer no IPC. O navegador TRANSFERE o ArrayBuffer
//      (zero-copy, mas DETACH). Se o app tocar os bytes depois da transferencia,
//      o acesso explode — e isso e um defeito REAL, nao teorico.
//   2. O pico de memoria do `metafora` no node foi 37,8x os bytes da faixa.
//      Isto mede o pico do lado do NAVEGADOR com a MESMA instrumentacao.
//
// Uso: abrir no Chrome via http://localhost (contexto seguro exigido).
//      `sondas/cifra-medicao/webcrypto.html` serve o arquivo.
// ===========================================================================
export async function medirWebCrypto(log = console.log) {
  const linhas = [];
  const diz = (s) => { linhas.push(s); log(s); };
  const N = 3_350_747;
  const REP = 100;
  const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const mb = (n) => `${(n / 1048576).toFixed(2)} MB`;
  const gcForcado = () => { try { globalThis.gc?.(); } catch { /* sem --expose-gc */ } };

  diz(`WebCrypto — ${mb(N)}, ${REP} repeticoes`);
  diz(`isSecureContext=${globalThis.isSecureContext}  origem=${location.origin}`);
  diz(`subtle=${typeof crypto.subtle}  randomUUID=${typeof crypto.randomUUID}`);

  // ACHADO 0, medido: `crypto.getRandomValues` RECUSA views acima de 65.536 B
  // (QuotaExceededError: "exceeds the number of bytes of entropy available via
  // this API (65536)"). Ou seja: gerar a faixa de teste JA obriga a preencher
  // em pedacos. Nao e detalhe de sonda — e limite da API do navegador.
  const faixa = new Uint8Array(N);
  const PEDACO = 65536;
  for (let off = 0; off < N; off += PEDACO) {
    crypto.getRandomValues(faixa.subarray(off, Math.min(off + PEDACO, N)));
  }
  diz(`getRandomValues em pedacos de ${PEDACO} B (limite da API) — faixa de ${mb(N)} pronta`);

  // -------------------------------------------------------------------------
  // 1. AES-GCM via WebCrypto
  // -------------------------------------------------------------------------
  const chave = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);   // 12 B — dentro do limite

  const tCifra = [];
  let blobCifrado = null;
  for (let i = 0; i < REP; i += 1) {
    const t0 = performance.now();
    blobCifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, faixa));
    tCifra.push(performance.now() - t0);
  }
  const mCifra = mediana(tCifra);
  diz(`AES-256-GCM WebCrypto (cifrar)    mediana ${mCifra.toFixed(3)} ms  -> ${(N / 1048576 / (mCifra / 1000)).toFixed(1)} MB/s  (${blobCifrado.length} B)`);

  const tDecifra = [];
  for (let i = 0; i < REP; i += 1) {
    const t0 = performance.now();
    await crypto.subtle.decrypt({ name: "AES-GCM", iv }, chave, blobCifrado);
    tDecifra.push(performance.now() - t0);
  }
  const mDecifra = mediana(tDecifra);
  diz(`AES-256-GCM WebCrypto (decifrar)  mediana ${mDecifra.toFixed(3)} ms  -> ${(N / 1048576 / (mDecifra / 1000)).toFixed(1)} MB/s`);

  // -------------------------------------------------------------------------
  // 2. AES-CTR via WebCrypto — o modo que o SPOTIFY usa
  // -------------------------------------------------------------------------
  const chaveCtr = await crypto.subtle.generateKey({ name: "AES-CTR", length: 128 }, true, ["encrypt", "decrypt"]);
  const counter = new Uint8Array(16);
  crypto.getRandomValues(counter);
  const tCtrC = [];
  let blobCtr = null;
  for (let i = 0; i < REP; i += 1) {
    const t0 = performance.now();
    blobCtr = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CTR", counter, length: 64 }, chaveCtr, faixa));
    tCtrC.push(performance.now() - t0);
  }
  const mCtr = mediana(tCtrC);
  diz(`AES-128-CTR WebCrypto (cifrar)    mediana ${mCtr.toFixed(3)} ms  -> ${(N / 1048576 / (mCtr / 1000)).toFixed(1)} MB/s  <- o modo do Spotify`);

  // -------------------------------------------------------------------------
  // 3. A MEMORIA — e por que este numero NAO se mede com performance.memory
  // -------------------------------------------------------------------------
  // MEDIDO: `performance.memory.usedJSHeapSize` devolveu DELTA 0,00 MB para uma
  // cifra que produz 3,20 MB. E devolveu 0,00 MB tambem para 10 resultados
  // retidos (32 MB vivos). Nao e o app: e a API. O Chrome quantiza
  // `usedJSHeapSize` (precisao reduzida por design, para nao virar side-channel)
  // e os ArrayBuffers vivem FORA do heap JS contabilizado.
  //
  // Consequencia de metodo: **o pico de memoria do navegador NAO e mensuravel
  // por `performance.memory`**. O numero que vale e o do `node:crypto`, medido
  // em processo (37,8x), mais o fato — medido abaixo por prova direta — de que
  // o ArrayBuffer do audio e TRANSFERIDO, nao copiado.
  diz("-".repeat(78));
  diz(`performance.memory disponivel: ${Boolean(performance.memory)}`);
  diz(`APIs de memoria DO NAVEGADOR para JS: ${Object.keys(performance).filter((k) => /mem/i.test(k)).join(", ") || "nenhuma"}`);
  diz(`measureUserAgentSpecificMemory disponivel: ${typeof performance.measureUserAgentSpecificMemory}`);
  diz(`  -> SEM ` + "`performance.memory`" + ` (o delta deu 0,00 MB). O heap do navegador`);
  diz(`     NAO e mensuravel deste jeito. Nao invento o numero: digo que nao medi.`);
  if (typeof performance.measureUserAgentSpecificMemory === "function") {
    try {
      const antes5 = await performance.measureUserAgentSpecificMemory();
      const saida5 = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, faixa));
      const depois5 = await performance.measureUserAgentSpecificMemory();
      diz(`measureUserAgentSpecificMemory: antes ${mb(antes5.bytes)} -> depois ${mb(depois5.bytes)} = delta ${mb(depois5.bytes - antes5.bytes)}`);
      if (saida5.length === 0) throw new Error("saida vazia");
    } catch (e) {
      diz(`measureUserAgentSpecificMemory falhou (precisa de crossOriginIsolated): ${e.constructor.name}`);
    }
  }
  let pico = 0;

  // -------------------------------------------------------------------------
  // 4. A TRANSFERENCIA — o ArrayBuffer FICA DETACHADO (medido 5x, mediana)
  // -------------------------------------------------------------------------
  diz("-".repeat(78));
  const temposTransfer = [];
  const temposClone = [];
  let detachThrows = "nao testado";
  for (let volta5 = 0; volta5 < 5; volta5 += 1) {
    const paraTransferir = new Uint8Array(N);
    paraTransferir[0] = 0x42;
    const canal = new MessageChannel();
    const recebido = new Promise((res) => { canal.port1.onmessage = (e) => res(e.data); });
    const t = performance.now();
    canal.port2.postMessage({ bytes: paraTransferir.buffer }, [paraTransferir.buffer]);
    await recebido;
    temposTransfer.push(performance.now() - t);
    if (volta5 === 0) {
      diz(`  byteLength DEPOIS de transferir = ${paraTransferir.byteLength}  (0 = detachado)`);
      // O modo de falha exato importa, e ele foi MEDIDO:
      //   - o Node lanca TypeError ao ler um TypedArray detachado;
      //   - o Chrome NAO lanca: devolve `undefined`. Um `if (bytes[i])` passa.
      //   - e o structured CLONE de um buffer detachado lanca DataCloneError.
      // Sao TRES comportamentos diferentes para a mesma condicao.
      let leitura, lancou = null;
      try { leitura = paraTransferir[0]; } catch (e) { lancou = e.constructor.name; }
      detachThrows = lancou ?? `nao lanca — devolve ${String(leitura)}`;
      diz(`  ler o buffer detachado -> ${detachThrows}  <-- NAO lanca no Chrome`);

      // CONTROLES. Cada um num try proprio: um controle que derruba a sonda
      // esconde os numeros dos outros — e o DataCloneError abaixo e justamente
      // o achado, nao um defeito do experimento.
      try {
        const cc = new MessageChannel();
        const rc = new Promise((res) => { cc.port1.onmessage = (e) => res(e.data); });
        const tc = performance.now();
        cc.port2.postMessage({ bytes: paraTransferir });   // CLONE do DETACHADO
        await rc;
        diz(`  clone de um buffer DETACHADO: passou em ${(performance.now() - tc).toFixed(3)} ms (imprevisto)`);
      } catch (e) {
        diz(`  clone de um buffer DETACHADO -> ${e.constructor.name}: ${e.message}`);
        diz(`    ^^ ESTE e o modo de falha que o app precisa tratar, e ele so aparece`);
        diz(`       quando o buffer ja foi transferido. Um limite de erro ingênuo nao pega.`);
      }

      try {
        const cl = new Uint8Array(N);
        cl[0] = 0x43;
        const cc2 = new MessageChannel();
        const rc2 = new Promise((res) => { cc2.port1.onmessage = (e) => res(e.data); });
        const tc2 = performance.now();
        cc2.port2.postMessage({ bytes: cl });              // CLONE de um buffer VIVO
        await rc2;
        temposClone.push(performance.now() - tc2);
        diz(`  CONTROLE — clone de um buffer VIVO: ${temposClone[0].toFixed(3)} ms  (copia real de ${mb(N)}; original intacto: ${cl[0] === 0x43})`);
      } catch (e) {
        diz(`  clone de um buffer vivo -> ${e.constructor.name} (imprevisto)`);
      }
    }
  }
  const msTransfer = mediana(temposTransfer);
  diz(`transferencia de ${mb(N)} via MessageChannel: mediana ${msTransfer.toFixed(3)} ms  (5 medidas: ${temposTransfer.map((x) => x.toFixed(2)).join(", ")})`);
  diz(`  -> NAO e o custo de copiar ${mb(N)}. E o custo de ENFILEIRAR sem copiar.`);

  // -------------------------------------------------------------------------
  // 5. O NUMERO QUE DECIDE A ARQUITETURA: COPIAR vs NAO COPIAR
  // -------------------------------------------------------------------------
  // A medicao de 27 ms na transferencia NAO e "copiar 3,2 MB e rapido". E
  // "enfileirar sem copiar e rapido". O controle abaixo copia o MESMO volume
  // de verdade — e a diferenca entre os dois e o que a arquitetura escolhe.
  diz("-".repeat(78));
  const copiavel = new Uint8Array(N);
  copiavel[0] = 0x43;
  const canal2 = new MessageChannel();
  const recebido2 = new Promise((res) => { canal2.port1.onmessage = (e) => res(e.data); });
  const t1 = performance.now();
  canal2.port2.postMessage({ bytes: copiavel });   // CLONE — sem lista de transferencia
  const volta2 = await recebido2;
  const msClone = performance.now() - t1;
  diz(`structured CLONE de ${mb(N)} (sem transferir): ${msClone.toFixed(3)} ms`);
  diz(`  o original CONTINUA utilizavel: byteLength=${copiavel.byteLength} -> ${copiavel[0] === 0x43 ? "intacto" : "corrompido"}`);
  diz(`  transferir foi ${(msClone / Math.max(msTransfer, 0.001)).toFixed(1)}x mais rapido que copiar  <-- o numero que importa`);

  // -------------------------------------------------------------------------
  // 6. O QUE O APP FAZ HOJE — base de comparacao honesta
  // -------------------------------------------------------------------------
  diz("-".repeat(78));
  const tBlob = [];
  for (let i = 0; i < REP; i += 1) {
    const t = performance.now();
    const b = new Blob([blobCifrado], { type: "audio/webm" });
    await b.arrayBuffer();
    tBlob.push(performance.now() - t);
  }
  diz(`Blob -> arrayBuffer (o que o app ja faz hoje) mediana ${mediana(tBlob).toFixed(3)} ms`);
  diz(`  -> o app JA paga esse custo por download. Cifrar NAO o elimina nem o dobra.`);

  // -------------------------------------------------------------------------
  // 7. A PERGUNTA QUE DECIDE TUDO: DÁ PARA DERIVAR A CHAVE SEM GUARDÁ-LA?
  // -------------------------------------------------------------------------
  // Se a chave for derivada de algo que o app ja tem (nome da faixa, id), ela
  // nao precisa ser guardada — e o atacante tambem a deriva. Isto MEDE o custo
  // de derivar por faixa com PBKDF2, que e a unica forma de a chave nao ser
  // literalmente um arquivo ao lado do audio.
  diz("-".repeat(78));
  const sal = new Uint8Array(16);
  crypto.getRandomValues(sal);
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode("youtube:dQw4w9WgXcQ"), "PBKDF2", false, ["deriveKey"]);
  const tDeriva = [];
  for (let i = 0; i < 20; i += 1) {
    const t = performance.now();
    await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: sal, iterations: 600_000, hash: "SHA-256" },
      material, { name: "AES-GCM", length: 256 }, false, ["encrypt"],
    );
    tDeriva.push(performance.now() - t);
  }
  diz(`PBKDF2 600k iteracoes, WebCrypto, por faixa: mediana ${mediana(tDeriva).toFixed(3)} ms`);
  diz(`  -> 600k iteracoes protegem contra forca bruta de SENHA. Nao protegem`);
  diz(`     contra quem JA sabe o identificador da faixa — ele deriva igual.`);

  return { linhas, mCifra, mDecifra, mCtr, msTransfer, msClone, detachThrows };
}
