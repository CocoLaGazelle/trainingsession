/* Moteur : transforme des postures en répétitions, et des répétitions en tours.
   Aucune dépendance au navigateur : tout passe par des temps en secondes. */
(function (G) {
  // Ordre des 17 points MoveNet (COCO)
  const N = { nez: 0, epG: 5, epD: 6, coG: 7, coD: 8, poG: 9, poD: 10, haG: 11, haD: 12, geG: 13, geD: 14, chG: 15, chD: 16 };
  const COTES = [['epG', 'coG', 'poG', 'haG', 'geG', 'chG'], ['epD', 'coD', 'poD', 'haD', 'geD', 'chD']];
  const SMIN = 0.25;
  const borne = v => Math.max(0, Math.min(1, v));
  const entre = (v, a, b) => borne((v - a) / (b - a));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const angle = (a, b, c) => {
    const u = Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x);
    let d = Math.abs(u * 180 / Math.PI); return d > 180 ? 360 - d : d;
  };
  // Évalue f sur chaque côté du corps assez visible, renvoie [{v, s}]
  function cotes(k, idx, f) {
    const r = [];
    for (const c of COTES) {
      const p = idx.map(i => k[N[c[i]]]);
      const s = Math.min(...p.map(q => q.s));
      if (s >= SMIN) { const v = f(...p); if (v !== null && isFinite(v)) r.push({ v, s }); }
    }
    return r;
  }
  const meilleur = r => r.length ? r.reduce((a, b) => b.s > a.s ? b : a).v : null;
  const moyenne = r => r.length ? r.reduce((a, b) => a + b.v, 0) / r.length : null;
  const ponderee = r => r.length ? r.reduce((a, b) => a + b.v * b.s * b.s, 0) / r.reduce((a, b) => a + b.s * b.s, 0) : null;
  const maxi = r => r.length ? Math.max(...r.map(a => a.v)) : null;

  // Chaque mesure renvoie 0 (départ) à 1 (bout du mouvement), ou null si le corps n'est pas lisible
  const cuisse = k => cotes(k, [3, 4, 5], (h, g, c) => { const t = dist(g, c); return t < 1e-3 ? null : 1 - (g.y - h.y) / t; });
  // De face, le genou avance vers la caméra et la cuisse trompe : on suit aussi la baisse du bassin,
  // comparée à sa hauteur debout (m.ref, qui s'oublie lentement si la personne change de place)
  const descente = (k, m, dt) => {
    const h = moyenne(cotes(k, [3, 5], (a, c) => c.y - a.y)); if (h === null || h <= 0) return 0;
    m.ref = Math.max(h, (m.ref || 0) * Math.exp(-dt / 25));
    const d = entre(1 - h / m.ref, .05, .38);
    // Bassin « bas » mais cuisse verticale pendant 4 s : la personne s'est éloignée, on repart de sa nouvelle hauteur
    m.doute = d > .3 && moyenne(cuisse(k)) < .12 ? (m.doute || 0) + dt : 0;
    if (m.doute > 4) { m.ref = h; m.doute = 0; return 0; }
    return d;
  };
  const levee = k => cotes(k, [0, 1, 2], (e, c, p) => (e.y - p.y) / (dist(e, c) + dist(c, p) + 1e-6));
  function couche(k) {
    const h = moyenne(levee(k)), a = ponderee(cotes(k, [0, 1, 2], (e, c, p) => p.y > e.y + dist(e, c) * .3 ? null : angle(e, c, p)));
    if (h === null && a === null) return null;
    return Math.max(h === null ? 0 : 1 - entre(h, .3, .82), a === null ? 0 : 1 - entre(a, 85, 155));
  }
  const EXOS = {
    squat: { met: 6.5, charge: 'corps', nom: 'Squats', vue: 'De face ou de profil', min: .6, f: (k, m, dt) => { const v = moyenne(cuisse(k)); return v === null ? null : Math.max(entre(v, .05, .65), descente(k, m, dt)); } },
    fente: { met: 6.5, charge: 'corps', nom: 'Fentes', vue: 'De profil', min: .6, f: (k, m, dt) => { const v = maxi(cuisse(k)); return v === null ? null : Math.max(entre(v, .08, .7), descente(k, m, dt)); } },
    pompe: { met: 7.5, charge: 'corps', nom: 'Pompes', vue: 'De profil, téléphone au sol', min: .5, f: k => { const v = ponderee(cotes(k, [0, 1, 2], (e, c, p) => p.y < e.y ? null : angle(e, c, p))); return v === null ? null : 1 - entre(v, 85, 160); } },
    // Machine type Hammer Strength : départ coudes pliés, bout bras tendus vers le bas
    dips: { met: 5, charge: 'machine', nom: 'Dips assis (machine)', vue: 'De profil, bras visible', min: .6, f: k => { const v = ponderee(cotes(k, [0, 1, 2], (e, c, p) => p.y < e.y ? null : angle(e, c, p))); return v === null ? null : entre(v, 88, 155); } },
    // Allongé sur le banc : départ bras tendus vers le haut, bout charge à la poitrine.
    // Deux mesures, on garde la plus nette : hauteur du poignet au-dessus de l'épaule, et pli du coude (vue de profil)
    couche: { met: 5, charge: 'barre', nom: 'Développé couché (barre)', vue: 'De profil, téléphone à hauteur du banc', min: .7, f: couche },
    coucheH: { met: 5, charge: 'halteres', nom: 'Développé couché (haltères)', vue: 'De profil, téléphone à hauteur du banc', min: .7, f: couche },
    // Poulie avec corde : départ coudes pliés, bout bras tendus (vers le bas ou à l'horizontale, seul le pli du coude compte)
    triceps: { met: 5, charge: 'machine', nom: 'Extension triceps à la corde', vue: 'De profil, coude et main visibles', min: .6, f: k => { const v = ponderee(cotes(k, [0, 1, 2], (e, c, p) => angle(e, c, p))); return v === null ? null : entre(v, 80, 158); } },
    traction: { met: 7.5, charge: 'corps', nom: 'Tractions', vue: 'De face ou de dos', min: .7, f: k => { const v = moyenne(levee(k)); return v === null || v < -.15 ? null : 1 - entre(v, .25, .9); } },
    curl: { met: 5, charge: 'halteres', nom: 'Curls biceps', vue: 'De profil ou de face', min: .6, f: k => { const v = cotes(k, [0, 1, 2], (e, c, p) => c.y < e.y ? null : angle(e, c, p)); return v.length ? 1 - entre(Math.min(...v.map(a => a.v)), 60, 150) : null; } },
    developpe: { met: 5, charge: 'halteres', nom: 'Développé épaules', vue: 'De face', min: .6, f: k => { const v = moyenne(levee(k)); return v === null ? null : entre(v, .3, .88); } },
    abdo: { met: 3.8, charge: 'corps', nom: 'Relevés de buste', vue: 'De profil, téléphone au sol', min: .6, flottant: true, f: k => { const v = meilleur(cotes(k, [0, 3, 4], (e, h, g) => angle(e, h, g))); return v === null ? null : (118 - v) / 53; } },
    jack: { met: 7.5, charge: 'corps', nom: 'Jumping jacks', vue: 'De face', min: .35, f: k => { const v = moyenne(levee(k)); return v === null ? null : entre(v, -.65, .6); } }
  };
  // Charges : pas d'incrément et façon d'écrire (haltères : poids d'un haltère ; poids du corps : lest ajouté)
  const CHARGES = { barre: { pas: 2.5 }, machine: { pas: 2.5 }, halteres: { pas: 1 }, corps: { pas: 2.5 } };
  const kg = v => String(Math.round(v * 100) / 100).replace('.', ',') + ' kg';
  function ecrireCharge(exo, v) {
    const t = EXOS[exo].charge;
    if (t === 'corps') return v ? 'PdC + ' + kg(v) : 'Poids du corps';
    if (!v) return 'Sans charge';
    return t === 'halteres' ? '2 × ' + kg(v) : kg(v);
  }
  /* Dépense estimée : 1 MET ≈ 1 kcal par kg et par heure.
     Effort : valeurs du Compendium of Physical Activities 2024 (02020, 02022, 02052, 02057). Repos entre séries : 1,5 MET. */
  const MET_REPOS = 1.5;
  const kcal = (met, poids, s) => met * poids * s / 3600;
  const kcalTour = (t, poids) => kcal(EXOS[t.exo].met, poids, t.duree) + kcal(MET_REPOS, poids, t.repos || 0);
  /* ---------- Mesures de secours, quand le corps n'est vu qu'en partie ----------
     Chacune renvoie {v, ech} : une valeur qui varie avec le mouvement, et l'échelle sous laquelle une variation n'est que du bruit.
     L'amplitude se calibre seule sur le mouvement de la personne. */
  const vis = (k, i) => k[i].s >= .3;
  const angleMesure = (a, b, c) => k => {
    const r = cotes(k, [a, b, c], (p, q, s) => angle(p, q, s)); const v = ponderee(r);
    return v === null ? null : { v, ech: 32 };
  };
  // Hauteur moyenne des points visibles, rapportée à la taille d'un segment du corps visible
  const SEG = [[5, 7], [6, 8], [7, 9], [8, 10], [11, 13], [12, 14], [13, 15], [14, 16], [5, 6], [11, 12], [5, 11], [6, 12]];
  function echelle(k) {
    const l = SEG.filter(([a, b]) => vis(k, a) && vis(k, b)).map(([a, b]) => dist(k[a], k[b])).sort((a, b) => a - b);
    return l.length ? l[l.length >> 1] : null;
  }
  const hauteur = (pts, x) => k => {
    const p = pts.filter(i => vis(k, i)); if (!p.length) return null;
    const e = echelle(k); if (!e) return null;
    return { v: -p.reduce((a, i) => a + (x ? Math.abs(k[i].x - (k[5].x + k[6].x) / 2) : k[i].y), 0) / p.length, ech: e * .4 };
  };
  // ep, co, po, ha, ge, ch (côtés 0 = gauche)
  const coude = angleMesure(0, 1, 2), genou = angleMesure(3, 4, 5), hanche = angleMesure(0, 3, 4), aisselle = angleMesure(3, 0, 1);
  const SECOURS = {
    squat: [genou, hanche, hauteur([11, 12]), hauteur([5, 6]), hauteur([0])],
    fente: [genou, hauteur([11, 12]), hauteur([5, 6]), hauteur([0])],
    pompe: [coude, hauteur([5, 6]), hauteur([0])],
    dips: [coude, hauteur([9, 10])],
    couche: [coude, hauteur([9, 10]), hauteur([7, 8])],
    coucheH: [coude, hauteur([9, 10]), hauteur([7, 8])],
    triceps: [coude, hauteur([9, 10])],
    traction: [coude, hauteur([0]), hauteur([5, 6])],
    curl: [coude, hauteur([9, 10])],
    developpe: [coude, hauteur([9, 10]), hauteur([7, 8])],
    abdo: [hanche, hauteur([0]), hauteur([5, 6])],
    jack: [aisselle, hauteur([9, 10]), hauteur([7, 8]), hauteur([15, 16], true)]
  };

  // Une mesure suivie seule : calibrage de l'amplitude et passage d'un bout à l'autre
  class Canal {
    constructor(f) { this.f = f; this.raz(); }
    raz() { this.v = null; this.bas = null; this.haut = null; this.ech = null; this.etat = null; this.depart = null; this.t = null; this.vu = -9; this.debut = null; }
    maj(t, k) {
      const m = this.f(k);
      if (!m) { if (t - this.vu > 1) this.raz(); return null; }
      const dt = this.t === null ? 0 : t - this.t; this.t = t;
      if (this.v === null) { this.v = this.bas = this.haut = m.v; this.ech = m.ech; this.debut = t; }
      this.vu = t;
      this.v += (m.v - this.v) * (1 - Math.exp(-dt / .08));
      this.ech += (m.ech - this.ech) * (1 - Math.exp(-dt / 1));
      // Les bouts s'oublient lentement : après une pause, il faut de nouveau bouger franchement
      const oubli = 1 - Math.exp(-dt / 7);
      this.bas = this.v < this.bas ? this.v : this.bas + (this.v - this.bas) * oubli;
      this.haut = this.v > this.haut ? this.v : this.haut + (this.v - this.haut) * oubli;
      const ampl = this.haut - this.bas;
      if (ampl < this.ech) { this.etat = null; return { p: null, rep: false }; }
      const p = (this.v - this.bas) / ampl, cote = p < .28 ? 'b' : p > .72 ? 'h' : null;
      let rep = false;
      if (cote) {
        // L'amplitude vient d'apparaître : on est au bout opposé au départ
        if (this.etat === null) { this.etat = cote; this.depart = cote === 'b' ? 'h' : 'b'; }
        else if (cote !== this.etat) { rep = cote === this.depart; this.etat = cote; }
      }
      return { p: this.depart === 'h' ? 1 - p : p, rep };
    }
  }

  const AMPLITUDES = { souple: .5, normale: .66, stricte: .85 };

  class Compteur {
    constructor(exo, amplitude) { this.exo = EXOS[exo]; this.canaux = (SECOURS[exo] || []).map(f => new Canal(f)); this.haut = AMPLITUDES[amplitude] || .66; this.bas = .3; this.raz(); }
    raz() { this.p = null; this.t = null; this.phase = '?'; this.depart = null; this.vu = -9; this.derniere = -9; this.m = {}; this.min = 9; this.max = -9; this.reps = []; this.cov = 0; this.tc = undefined; if (this.canaux) for (const c of this.canaux) c.raz(); }
    // Renvoie {p, visible, rep, depart}
    maj(t, k) {
      const b = k ? this.exo.f(k, this.m, this.t === null ? 0 : t - this.t) : null;
      // Les mesures de secours tournent toujours, pour être prêtes ; elles ne comptent que si le corps entier n'est pas lisible
      const sec = k ? this.canaux.map(c => c.maj(t, k)) : [];
      // Part du temps récent où la mesure principale est lisible (moyenne sur ~3 s)
      const dtc = this.tc === undefined ? 0 : t - this.tc; this.tc = t;
      this.cov = (this.cov ?? 0) + ((b === null ? 0 : 1) - (this.cov ?? 0)) * (1 - Math.exp(-dtc / 3));
      if (b === null) {
        if (t - this.vu > .8) { this.p = null; this.phase = '?'; this.min = 9; this.max = -9; this.m = {}; }
        const r = this.secours(t, sec);
        if (r) return r;
        return { p: this.p === null ? null : borne(this.p), visible: t - this.vu < .8, rep: false };
      }
      const dt = this.t === null ? 1 : t - this.t;
      this.t = t; this.vu = t;
      this.p = this.p === null ? b : this.p + (b - this.p) * (1 - Math.exp(-dt / (this.exo.min < .5 ? .05 : .1)));
      let rep = false, depart = this.depart;
      if (this.exo.flottant) {
        // Selon l'angle de prise de vue, la position allongée ne donne pas la même valeur : on compare au creux précédent
        if (this.phase !== 'bout') {
          if (this.p < this.min + .05) { this.min = Math.min(this.min, this.p); this.depart = t; this.phase = 'depart'; }
          if (this.p >= this.haut && this.p - this.min >= .5) { this.phase = 'bout'; this.max = this.p; }
        } else {
          this.max = Math.max(this.max, this.p);
          if (this.max - this.p >= .7 * (this.max - this.min) && t - this.derniere >= this.exo.min) { rep = true; this.derniere = t; this.phase = 'depart'; this.min = this.p; this.depart = t; }
        }
      } else if (this.p <= this.bas) {
        if (this.phase === 'bout' && t - this.derniere >= this.exo.min) { rep = true; this.derniere = t; }
        this.phase = 'depart'; this.depart = t;
      } else if (this.p >= this.haut && this.phase === 'depart') this.phase = 'bout';
      if (rep) this.note(t);
      return { p: borne(this.p), visible: true, rep, depart };
    }
    // Période des dernières répétitions, pour ne pas compter deux fois le même mouvement vu par deux mesures
    note(t) { this.reps.push(t); if (this.reps.length > 6) this.reps.shift(); }
    periode() {
      const d = []; for (let i = 1; i < this.reps.length; i++) d.push(this.reps[i] - this.reps[i - 1]);
      return d.length ? d.sort((a, b) => a - b)[d.length >> 1] : 0;
    }
    secours(t, sec) {
      // La mesure principale reste lisible presque tout le temps : ses brefs décrochages ne justifient pas un relais,
      // qui se décalerait d'une demi-répétition et compterait deux fois
      if (this.cov > .8) return { p: this.p === null ? null : borne(this.p), visible: true, rep: false, depart: this.depart };
      const ok = sec.map((r, i) => r && r.p !== null ? i : -1).filter(i => i >= 0);
      if (!ok.length) return sec.some(Boolean) ? { p: null, visible: true, rep: false, depart: this.depart } : null;
      const i = ok[0], r = sec[i];
      let rep = false;
      if (sec.some((x, j) => x && x.rep && ok.includes(j))) {
        const ecart = Math.max(this.exo.min, .6 * Math.min(this.periode() || 0, 4));
        if (t - this.derniere >= ecart) { rep = true; this.derniere = t; this.note(t); }
      }
      if (r.p !== null && r.p < .28) this.depart = t;
      return { p: r.p, visible: true, rep, depart: this.depart, partiel: true };
    }
  }

  /* Séance : prêt → effort → repos → effort … → fini.
     config : { programme:[{exo, objectif}], passages (0 = libre), finAuto (s, 0 = manuel), amplitude } */
  class Seance {
    constructor(config, signal) {
      this.c = config; this.signal = signal || (() => { });
      this.etat = 'pret'; this.tours = []; this.index = 0; this.reps = 0;
      this.t0 = null; this.debut = null; this.fin = null; this.derniereRep = null; this.essai = null; this.verrou = 0;
      this._compteur();
    }
    get etape() { return this.c.programme[this.index % this.c.programme.length]; }
    get passage() { return Math.floor(this.index / this.c.programme.length) + 1; }
    _compteur() { this.compteur = new Compteur(this.etape.exo, this.c.amplitude); }
    // Image analysée
    posture(t, k) {
      if (this.etat === 'fini') return { p: null, visible: false };
      const r = this.compteur.maj(t, k);
      if (r.rep) this._rep(t, r.depart === null ? t : r.depart);
      this.horloge(t);
      return r;
    }
    _rep(t, depart) {
      if (this.etat === 'effort') return this._ajoute(t);
      if (t < this.verrou) return;
      // Hors effort, il faut deux répétitions proches : se relever ou ramasser le téléphone ne lance rien
      if (this.etape.objectif === 1 || (this.essai && t - this.essai.t < 8)) {
        const d = this.essai ? this.essai : { debut: depart, t };
        const n = this.essai ? 1 : 0;
        this.demarrer(d.debut); this.reps = n; this._ajoute(t);
      } else { this.essai = { debut: depart, t }; this.signal('rep', 1); }
    }
    _ajoute(t) {
      this.reps++; this.derniereRep = t; this.signal('rep', this.reps);
      if (this.etape.objectif && this.reps >= this.etape.objectif) this.terminerTour(t, 'objectif');
    }
    horloge(t) {
      if (this.essai && t - this.essai.t >= 8) this.essai = null;
      if (this.etat === 'effort' && this.c.finAuto && this.derniereRep !== null && t - this.derniereRep >= this.c.finAuto)
        this.terminerTour(this.derniereRep, 'arret');
    }
    demarrer(t) {
      if (this.etat === 'effort' || this.etat === 'fini') return;
      if (this.fin !== null) t = Math.max(t, this.fin);
      if (this.t0 === null) this.t0 = t;
      this.etat = 'effort'; this.debut = t; this.reps = 0; this.derniereRep = null; this.essai = null;
      this.signal('debut');
    }
    terminerTour(t, cause) {
      if (this.etat !== 'effort') return;
      if (cause === 'manuel' && this.reps > 0 && this.derniereRep !== null) t = Math.max(this.debut, Math.min(t, this.derniereRep + 1.5));
      this.tours.push({ exo: this.etape.exo, objectif: this.etape.objectif, charge: this.etape.charge || 0, reps: this.reps, duree: t - this.debut, repos: this.fin === null ? 0 : this.debut - this.fin });
      this._avant = { debut: this.debut, fin: this.fin, index: this.index, derniereRep: this.derniereRep };
      this.fin = t; this.etat = 'repos'; this.essai = null; this.index++; this.verrou = t + 2.5;
      if (this.c.passages && this.index >= this.c.passages * this.c.programme.length) { this.etat = 'fini'; this.signal('fini'); return; }
      this._compteur(); this.signal('tour', cause);
    }
    // Le tour s'est fermé trop tôt : on le rouvre, le temps écoulé compte
    reprendre(t) {
      if (this.etat !== 'repos' || !this._avant) return;
      const a = this._avant, d = this.tours.pop();
      this.index = a.index; this.debut = a.debut; this.fin = a.fin; this.reps = d.reps; this.derniereRep = t; this._avant = null;
      this.etat = 'effort'; this.essai = null; this._compteur();
    }
    corriger(d, t) {
      if (this.etat === 'effort') {
        if (d > 0) this._ajoute(t); else this.reps = Math.max(0, this.reps - 1);
      } else if (this.etat === 'repos' && this.tours.length) { const u = this.tours[this.tours.length - 1]; u.reps = Math.max(0, u.reps + d); }
      else if (this.etat === 'pret' && d > 0) { this.demarrer(t); this._ajoute(t); }
    }
    passer() { if (this.etat === 'effort' || this.etat === 'fini') return; this.index++; this.essai = null; this._avant = null; this._compteur(); }
    arreter(t) { if (this.etat === 'effort' && this.reps > 0) { this.c.passages = 0; this.terminerTour(t, 'manuel'); } this.etat = 'fini'; }
    tempsTour(t) { return this.etat === 'effort' ? t - this.debut : 0; }
    tempsRepos(t) { return this.etat === 'repos' ? t - this.fin : 0; }
    total(t) { return this.t0 === null ? 0 : (this.etat === 'fini' && this.fin !== null ? this.fin : t) - this.t0; }
  }
  G.Moteur = { kcal, kcalTour, MET_REPOS, CHARGES, ecrireCharge, EXOS, Compteur, Seance, N, AMPLITUDES };
})(typeof window !== 'undefined' ? window : globalThis);
