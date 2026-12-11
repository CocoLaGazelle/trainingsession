/* Détection de posture (MoveNet Lightning), entièrement sur l'appareil. */
(function () {
  const T = 192, toile = document.createElement('canvas'); toile.width = toile.height = T;
  const ctx = toile.getContext('2d', { willReadFrequently: true });
  let modele = null, cadre = null;
  const plein = (w, h) => { const c = Math.max(w, h); return { x: (w - c) / 2, y: (h - c) / 2, c }; };
  // Recadre autour de la personne pour l'image suivante
  function suivant(k, w, h) {
    const ok = i => k[i].s > .2;
    if (!((ok(5) || ok(6)) && (ok(11) || ok(12)))) return plein(w, h);
    const hs = [11, 12].filter(ok), cx = hs.reduce((a, i) => a + k[i].x, 0) / hs.length, cy = hs.reduce((a, i) => a + k[i].y, 0) / hs.length;
    let torse = 0, corps = 0;
    k.forEach((p, i) => { if (p.s <= .2) return; const d = Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy)); corps = Math.max(corps, d); if ([5, 6, 11, 12].includes(i)) torse = Math.max(torse, d); });
    const demi = Math.min(Math.max(torse * 1.9, corps * 1.25), Math.max(cx, w - cx, cy, h - cy));
    return demi * 2 > Math.max(w, h) ? plein(w, h) : { x: cx - demi, y: cy - demi, c: demi * 2 };
  }
  window.Vision = {
    async charger(progres) {
      if (modele) return;
      try { await tf.setBackend('webgl'); } catch (e) { await tf.setBackend('cpu'); }
      await tf.ready();
      const m = await tf.loadGraphModel('modele/movenet-lightning.json', { onProgress: progres });
      const z = tf.zeros([1, T, T, 3], 'int32'), r = m.execute(z); await r.data(); z.dispose(); r.dispose();
      modele = m;
    },
    oublier() { cadre = null; },
    async analyser(source, w, h) {
      if (!cadre) cadre = plein(w, h);
      const c = cadre;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, T, T);
      ctx.drawImage(source, -c.x * T / c.c, -c.y * T / c.c, w * T / c.c, h * T / c.c);
      const r = tf.tidy(() => modele.execute(tf.expandDims(tf.browser.fromPixels(toile), 0).toInt()));
      const d = await r.data(); r.dispose();
      const k = []; for (let i = 0; i < 17; i++) k.push({ y: d[i * 3] * c.c + c.y, x: d[i * 3 + 1] * c.c + c.x, s: d[i * 3 + 2] });
      cadre = suivant(k, w, h);
      return k;
    }
  };
})();
