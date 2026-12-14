/* Détection de posture, entièrement sur l'appareil.
   1. MoveNet MultiPose repère les personnes à l'image ; on garde la plus grande, celle au premier plan, et on la suit.
   2. MoveNet Lightning détaille sa posture sur un cadrage autour d'elle.
   3. Les points qui sortent de son cadre, ou qui contredisent le repérage, sont écartés : ils viennent souvent d'une autre personne. */
(function () {
  const T = 192, TM = 256;
  const toile = document.createElement('canvas'); toile.width = toile.height = T;
  const ctx = toile.getContext('2d', { willReadFrequently: true });
  const toileM = document.createElement('canvas'); toileM.width = toileM.height = TM;
  const ctxM = toileM.getContext('2d', { willReadFrequently: true });
  let modele = null, multi = null, cadre = null, cible = null, vuCible = -9, n = 0, dernieres = null;
  const plein = (w, h) => { const c = Math.max(w, h); return { x: (w - c) / 2, y: (h - c) / 2, c }; };
  const aire = b => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
  const iou = (a, b) => { const i = aire({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }); return i / (aire(a) + aire(b) - i + 1e-6); };

  // Recadre autour de la personne pour l'image suivante
  function suivant(k, w, h) {
    const ok = i => k[i].s > .2;
    if (!((ok(5) || ok(6)) && (ok(11) || ok(12)))) {
      const p = k.filter(q => q.s > .3); if (p.length < 3) return plein(w, h);
      const x0 = Math.min(...p.map(q => q.x)), x1 = Math.max(...p.map(q => q.x)), y0 = Math.min(...p.map(q => q.y)), y1 = Math.max(...p.map(q => q.y));
      const demi = Math.max(x1 - x0, y1 - y0, .45 * Math.max(w, h)) * .85;
      return demi * 2 > Math.max(w, h) ? plein(w, h) : { x: (x0 + x1) / 2 - demi, y: (y0 + y1) / 2 - demi, c: demi * 2 };
    }
    const hs = [11, 12].filter(ok), cx = hs.reduce((a, i) => a + k[i].x, 0) / hs.length, cy = hs.reduce((a, i) => a + k[i].y, 0) / hs.length;
    let torse = 0, corps = 0;
    k.forEach((p, i) => { if (p.s <= .2) return; const d = Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy)); corps = Math.max(corps, d); if ([5, 6, 11, 12].includes(i)) torse = Math.max(torse, d); });
    const demi = Math.min(Math.max(torse * 1.9, corps * 1.25), Math.max(cx, w - cx, cy, h - cy));
    return demi * 2 > Math.max(w, h) ? plein(w, h) : { x: cx - demi, y: cy - demi, c: demi * 2 };
  }

  // Toutes les personnes de l'image : cadre, score et points
  async function personnes(source, w, h) {
    const c = plein(w, h);
    ctxM.fillStyle = '#000'; ctxM.fillRect(0, 0, TM, TM);
    ctxM.drawImage(source, -c.x * TM / c.c, -c.y * TM / c.c, w * TM / c.c, h * TM / c.c);
    const r = tf.tidy(() => multi.execute(tf.expandDims(tf.browser.fromPixels(toileM), 0).toInt()));
    const d = await r.data(); r.dispose();
    const l = [];
    for (let i = 0; i < 6; i++) {
      const o = i * 56, s = d[o + 55]; if (s < .25) continue;
      const k = []; for (let j = 0; j < 17; j++) k.push({ y: d[o + j * 3] * c.c + c.y, x: d[o + j * 3 + 1] * c.c + c.x, s: d[o + j * 3 + 2] });
      l.push({ s, k, b: { y0: d[o + 51] * c.c + c.y, x0: d[o + 52] * c.c + c.x, y1: d[o + 53] * c.c + c.y, x1: d[o + 54] * c.c + c.x } });
    }
    return l;
  }
  // Garde la même personne d'une image à l'autre ; au départ ou si on la perd, prend la plus grande
  function choisir(l, t) {
    if (!l.length) return null;
    const grande = l.reduce((a, b) => aire(b.b) * b.s > aire(a.b) * a.s ? b : a);
    if (cible) {
      const m = l.reduce((a, b) => iou(b.b, cible) > iou(a.b, cible) ? b : a);
      if (iou(m.b, cible) > .2) {
        // Quelqu'un passe devant, nettement plus grand et durablement : on bascule
        if (m !== grande && aire(grande.b) > 2.2 * aire(m.b) && iou(grande.b, m.b) < .3) { if ((cible.rival = (cible.rival || 0) + 1) < 8) return m; return grande; }
        cible.rival = 0; return m;
      }
      if (t - vuCible < 1.2) return null;
    }
    return grande;
  }
  const dans = (p, b, marge) => { const mx = (b.x1 - b.x0) * marge, my = (b.y1 - b.y0) * marge; return p.x > b.x0 - mx && p.x < b.x1 + mx && p.y > b.y0 - my && p.y < b.y1 + my; };

  window.Vision = {
    async charger(progres) {
      if (modele) return;
      try { await tf.setBackend('webgl'); } catch (e) { await tf.setBackend('cpu'); }
      await tf.ready();
      let a = 0, b = 0; const p = () => progres && progres(a * .33 + b * .67);
      const [m, mm] = await Promise.all([
        tf.loadGraphModel('modele/movenet-lightning.json', { onProgress: x => { a = x; p(); } }),
        tf.loadGraphModel('modele/movenet-multipose.json', { onProgress: x => { b = x; p(); } })
      ]);
      for (const [x, s] of [[m, T], [mm, TM]]) { const z = tf.zeros([1, s, s, 3], 'int32'), r = x.execute(z); await r.data(); z.dispose(); r.dispose(); }
      modele = m; multi = mm;
    },
    oublier() { cadre = null; cible = null; dernieres = null; },
    get cible() { return cible; },
    async analyser(source, w, h, t = performance.now() / 1000) {
      // Repérage des personnes une image sur trois (et à chaque image tant que personne n'est suivi)
      if (!cible || n++ % 3 === 0) {
        const l = await personnes(source, w, h), c = choisir(l, t);
        if (c) { cible = Object.assign({}, c.b, { rival: cible && cible.rival }); vuCible = t; dernieres = c.k; }
        else if (cible && t - vuCible > 1.2) { cible = null; dernieres = null; }
      }
      if (cible) {
        const cx = (cible.x0 + cible.x1) / 2, cy = (cible.y0 + cible.y1) / 2, demi = Math.max(cible.x1 - cible.x0, cible.y1 - cible.y0) * .62;
        cadre = demi * 2 > Math.max(w, h) ? plein(w, h) : { x: cx - demi, y: cy - demi, c: demi * 2 };
      } else if (!cadre) cadre = plein(w, h);
      const c = cadre;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, T, T);
      ctx.drawImage(source, -c.x * T / c.c, -c.y * T / c.c, w * T / c.c, h * T / c.c);
      const r = tf.tidy(() => modele.execute(tf.expandDims(tf.browser.fromPixels(toile), 0).toInt()));
      const d = await r.data(); r.dispose();
      const k = []; for (let i = 0; i < 17; i++) k.push({ y: d[i * 3] * c.c + c.y, x: d[i * 3 + 1] * c.c + c.x, s: d[i * 3 + 2] });
      if (cible) {
        const taille = Math.max(cible.x1 - cible.x0, cible.y1 - cible.y0);
        k.forEach((p, i) => {
          // Point hors du cadre de la personne suivie : on l'écarte
          if (!dans(p, cible, .35)) { p.s = 0; return; }
          // Point en désaccord avec le repérage : on garde celui du repérage s'il est sûr
          const q = dernieres && dernieres[i];
          if (q && q.s > .4 && p.s < .4 && Math.hypot(p.x - q.x, p.y - q.y) > .25 * taille) { p.x = q.x; p.y = q.y; p.s = q.s * .8; }
        });
      } else cadre = suivant(k, w, h);
      return k;
    }
  };
})();
