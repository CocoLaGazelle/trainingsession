(function () {
  const { EXOS, Seance, N, CHARGES, ecrireCharge, kcal, kcalTour, MET_REPOS } = Moteur, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const lire = (c, d) => { try { return JSON.parse(localStorage.getItem(c)) || d; } catch (e) { return d; } };
  const ecrire = (c, v) => { try { localStorage.setItem(c, JSON.stringify(v)); } catch (e) { } };
  const mn = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fin = s => { const d = Math.floor(Math.max(0, s) * 10); return Math.floor(d / 600) + ':' + String(Math.floor(d / 10) % 60).padStart(2, '0') + ',' + d % 10; };
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pl = (n, m) => n + ' ' + m + (n > 1 ? 's' : '');

  // Pictogrammes : position de départ estompée, bout du mouvement plein. [tête x, y], tracés
  const FIG = {
    squat: [[34, 12, 'M34 22V46M34 46L36 62L34 78M34 28L48 34'], [66, 28, 'M68 38L58 56M58 56L78 58L74 78M70 42L88 44']],
    fente: [[30, 12, 'M30 22V46M30 46L30 78'], [66, 20, 'M66 30V52M66 52L84 56L84 78M66 52L58 72L42 78']],
    pompe: [[92, 34, 'M82 40L48 52L14 66M80 42L82 68'], [94, 56, 'M83 59L48 63L14 68M80 60L68 50L82 70']],
    dips: [[28, 14, 'M28 24V54H48V78M28 28L12 38L24 50'], [84, 14, 'M84 24V54H104V78M84 28L72 46L74 66']],
    couche: [[11, 46, 'M18 52H66L80 62V78M14 62H74M28 52L29 14M14 14H44M14 8V20M44 8V20'], [11, 46, 'M18 52H66L80 62V78M14 62H74M28 52L20 40L29 34M14 34H44M14 28V40M44 28V40']],
    coucheH: [[11, 46, 'M18 52H66L80 62V78M14 62H74M28 52L29 14M22 14H36M22 9V19M36 9V19'], [11, 46, 'M18 52H66L80 62V78M14 62H74M28 52L18 42L22 32M15 32H29M15 27V37M29 27V37']],
    triceps: [[36, 12, 'M36 22V54L30 80M36 54L42 80M36 26L38 44L56 36M84 2L56 36M80 2H90'], [36, 12, 'M36 22V54L30 80M36 54L42 80M36 26L38 44L42 64M84 2L42 64M80 2H90']],
    traction: [[34, 34, 'M34 44V70L32 84M34 44L24 26L22 8M34 44L44 26L46 8M14 8H54'], [84, 12, 'M84 24V50L82 70M84 24L68 28L72 8M84 24L100 28L96 8M62 8H106']],
    curl: [[34, 12, 'M34 22V50L34 78M34 26L36 42L44 56'], [80, 12, 'M80 22V50L80 78M80 26L82 44L94 28']],
    developpe: [[32, 24, 'M32 34V58L26 80M32 58L38 80M32 36L18 44L18 28M32 36L46 44L46 28'], [84, 24, 'M84 34V58L78 80M84 58L90 80M84 36L72 24L72 4M84 36L96 24L96 4']],
    abdo: [[12, 66, 'M22 70H54L74 50L86 74'], [58, 26, 'M56 36L54 70L74 50L86 74M56 42L74 48']],
    jack: [[30, 12, 'M30 22V50L28 80M30 50L32 80M30 26L22 46M30 26L38 46'], [82, 16, 'M82 26V52L66 80M82 52L98 80M82 30L66 8M82 30L98 8']]
  };
  const pic = e => '<svg class="fig" viewBox="0 0 112 86" aria-hidden="true">' + FIG[e].map((f, i) => `<g class="${i ? '' : 'avant'}"><circle cx="${f[0]}" cy="${f[1]}" r="8"/><path d="${f[2]}"/></g>`).join('') + '</svg>';

  /* ---------- Accueil ---------- */
  const reg = Object.assign({ passages: 3, repos: 90, finAuto: 8, amplitude: 'normale', son: 'bip', prepa: 10, cam: 'user' }, lire('repete-reglages', {}), { programme: [] });
  const CHOIX = {
    repos: [[60, '1:00'], [90, '1:30'], [120, '2:00'], [150, '2:30'], [0, 'Libre']],
    finAuto: [[5, '5 s'], [8, '8 s'], [12, '12 s'], [0, 'Manuel']], amplitude: [['souple', 'Souple'], ['normale', 'Normale'], ['stricte', 'Stricte']],
    son: [['bip', 'Bip'], ['voix', 'Voix'], ['muet', 'Muet']], prepa: [[5, '5 s'], [10, '10 s'], [20, '20 s']]
  };
  let histo = lire('repete-historique', []);
  /* ---------- Profil ---------- */
  // Calories : MET × dépense de repos par heure. Profil complet : repos selon Mifflin-St Jeor ; sinon 1 kcal par kg et par heure.
  reg.profil = Object.assign({ sexe: '', naissance: '', taille: '', poids: reg.poids || '' }, reg.profil); delete reg.poids;
  const pf = reg.profil, age = () => pf.naissance ? new Date().getFullYear() - pf.naissance : 0;
  const complet = () => !!(pf.poids && pf.taille && pf.naissance);
  function facteur() {
    if (!complet()) return +pf.poids || 70;
    return (10 * pf.poids + 6.25 * pf.taille - 5 * age() + ({ h: 5, f: -161 }[pf.sexe] ?? -78)) / 24;
  }
  const nb = v => String(v).replace('.', ',');
  function baseTexte() {
    if (!pf.poids) return 'pour 70 kg par défaut (profil à remplir)';
    return 'pour ' + [nb(pf.poids) + ' kg', pf.taille && nb(pf.taille) + ' cm', pf.naissance && age() + ' ans', { h: 'homme', f: 'femme' }[pf.sexe]].filter(Boolean).join(', ');
  }
  const charges = lire('repete-charges', {});
  const garderCharge = (exo, v) => { charges[exo] = v; ecrire('repete-charges', charges); };
  const changeCharge = (exo, v, d) => Math.max(0, Math.min(500, Math.round((v + d * CHARGES[EXOS[exo].charge].pas) * 100) / 100));
  // Dernière séance contenant l'exercice (avant la séance h si donnée) : charge max et répétitions
  function avant(exo, h) {
    for (const x of histo.slice(h ? histo.indexOf(h) + 1 : 0)) {
      const t = x.tours.filter(y => y.exo === exo); if (t.length) return { max: Math.max(...t.map(y => y.charge || 0)), reps: t.map(y => y.reps) };
    }
    return null;
  }
  const dernier = exo => { const a = avant(exo); return a ? 'Dernière fois : ' + a.reps.join(', ') + (a.max ? ' à ' + ecrireCharge(exo, a.max) : '') : EXOS[exo].vue; };
  function accueil() {
    $('#programme').innerHTML = reg.programme.map((p, i) => `<div class="exo">${pic(p.exo)}<span class="nom"><b>${EXOS[p.exo].nom}</b><small>${esc(dernier(p.exo))}</small></span>${reg.programme.length ? `<button class="sup" data-sup="${i}" aria-label="Retirer ${EXOS[p.exo].nom} de la séance"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>` : '<span></span>'}<span class="pas" data-i="${i}"><button aria-label="Diminuer l'objectif de ${EXOS[p.exo].nom}">−</button><button class="val" aria-label="Objectif de ${EXOS[p.exo].nom} : ${p.objectif ? p.objectif + ' répétitions' : 'libre'}. Toucher pour saisir">${p.objectif ? p.objectif + ' rép.' : 'Libre'}</button><button aria-label="Augmenter l'objectif de ${EXOS[p.exo].nom}">+</button></span><span class="pas charge" data-c="${i}"><button aria-label="Diminuer la charge de ${EXOS[p.exo].nom}">−</button><button class="val" aria-label="Charge de ${EXOS[p.exo].nom} : ${ecrireCharge(p.exo, p.charge)}. Toucher pour saisir">${ecrireCharge(p.exo, p.charge)}</button><button aria-label="Augmenter la charge de ${EXOS[p.exo].nom}">+</button></span></div>`).join('');
    if (!reg.programme.length) $('#programme').innerHTML = '<small class="vide">Aucun exercice pour l\'instant. Choisis-en un pour commencer.</small>';
    $('#ajouter').textContent = reg.programme.length ? 'Ajouter un exercice' : 'Choisir un exercice';
    $('#ajouter').classList.toggle('principal', !reg.programme.length); $('#ajouter').classList.toggle('large', !!reg.programme.length);
    $('#lancer').textContent = reg.programme.length ? 'Commencer la séance' : 'Choisir un exercice';
    $('#v-passages').textContent = reg.passages ? pl(reg.passages, 'série') : 'Libre';
    $('#aide-passages').textContent = !reg.programme.length ? '' : reg.passages ? pl(reg.passages * reg.programme.length, 'tour') + ' au total' : 'Sans limite, tu arrêtes quand tu veux';
    $('#historique').innerHTML = histo.length ? histo.slice(0, 30).map((h, i) => `<button data-h="${i}"><b>${new Date(h.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: new Date(h.date).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}</b><b>${h.tours.reduce((a, t) => a + t.reps, 0)}</b><small>${pl(h.tours.length, 'tour')} en ${mn(h.total)}, ≈ ${Math.round(h.tours.reduce((a, t) => a + kcalTour(t, h.facteur || h.poids || facteur()), 0))} kcal, ${[...new Set(h.tours.map(t => EXOS[t.exo].nom.toLowerCase()))].join(', ')}</small></button>`).join('') : '<small>Tes séances terminées s\'afficheront ici.</small>';
    $('#aide-repos').textContent = reg.repos ? 'Le tour suivant démarre seul à la fin du repos. L\'écran clignote 5 secondes avant. Pause arrête le décompte.' : 'Tu relances toi-même chaque tour.';
    $('#aide-amp').textContent = { souple: 'Souple : une répétition compte même si tu ne vas pas tout à fait au bout.', normale: 'Normale : il faut faire l\'essentiel du mouvement.', stricte: 'Stricte : il faut aller au bout du mouvement à chaque fois.' }[reg.amplitude];
    const { programme, ...rest } = reg; ecrire('repete-reglages', rest);
  }
  for (const f of $$('[data-choix]')) {
    const c = f.dataset.choix;
    f.insertAdjacentHTML('beforeend', CHOIX[c].map(([v, l]) => `<label><input type="radio" name="${c}" value="${v}" ${reg[c] === v ? 'checked' : ''}><span>${l}</span></label>`).join(''));
    f.addEventListener('change', e => { reg[c] = CHOIX[c].find(x => String(x[0]) === e.target.value)[0]; accueil(); });
  }
  // Appui long sur − / + : répète de plus en plus vite (1 par 1, puis 5 par 5)
  let tient = null, tenu = false;
  const lacher = () => { clearTimeout(tient); tient = null; };
  $('#accueil').addEventListener('pointerdown', e => {
    const b = e.target.closest('.pas button:not(.val)'); if (!b) return; tenu = false;
    const p = b.parentElement, i = [...document.querySelectorAll('#accueil .pas')].indexOf(p);
    let n = 0;
    const tic = () => { tenu = true; n++; const q = b.isConnected ? b : document.querySelectorAll('#accueil .pas')[i]?.children[b === p.firstElementChild ? 0 : 2]; if (q) pas(q, n > 10 ? 5 : 1); tient = setTimeout(tic, n > 10 ? 320 : 150); };
    tient = setTimeout(tic, 420);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('#accueil').addEventListener(ev, lacher);
  function pas(b, k) {
    const p = b.parentElement, d = (b === p.firstElementChild ? -1 : 1) * k;
    if (p.dataset.pas) reg.passages = Math.max(0, Math.min(20, reg.passages + Math.sign(d)));
    else if (p.dataset.c) { const o = reg.programme[p.dataset.c]; o.charge = changeCharge(o.exo, o.charge || 0, Math.sign(d)); garderCharge(o.exo, o.charge); }
    else { const o = reg.programme[p.dataset.i]; o.objectif = Math.max(0, Math.min(200, (k > 1 ? Math.round(o.objectif / 5) * 5 : o.objectif) + d)); }
    accueil();
  }
  $('#accueil').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.closest('.pas')) { if (!tenu) pas(b, 1); tenu = false; return; }
    if (b.dataset.sup) reg.programme.splice(b.dataset.sup, 1);
    else if (b.dataset.h) return bilan(histo[b.dataset.h]);
    else return;
    accueil();
  });
  $('#grille').innerHTML = Object.keys(EXOS).map(e => `<button data-e="${e}">${pic(e)}<span>${EXOS[e].nom}</span><small>${EXOS[e].vue}</small></button>`).join('');
  $('#ajouter').onclick = () => $('#choix').showModal();
  $('[data-fermer]').onclick = () => $('#choix').close();
  $('#grille').onclick = e => { const b = e.target.closest('button'); if (b) { reg.programme.push({ exo: b.dataset.e, objectif: 10, charge: charges[b.dataset.e] || 0 }); $('#choix').close(); accueil(); } };
  const montrer = id => { for (const m of ['accueil', 'seance', 'bilan', 'profil']) $('#' + m).hidden = m !== id; scrollTo(0, 0); };

  /* ---------- Sons ---------- */
  let audio = null;
  function bip(f, d = .09, q = 0, v = .35) {
    if (!audio || reg.son === 'muet') return;
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + q;
    o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d);
  }
  function dire(x) {
    if (reg.son !== 'voix' || !window.speechSynthesis) return false;
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(x)); u.lang = 'fr-FR'; u.rate = 1.15; speechSynthesis.speak(u); return true;
  }
  const vibre = m => { try { navigator.vibrate && navigator.vibrate(m); } catch (e) { } };

  /* ---------- Séance ---------- */
  const ecran = $('#seance'), video = $('#video'), toile = $('#dessin'), cx = toile.getContext('2d');
  let S = null, flux = null, jeton = 0, avecCam = false, pret = false, enPause = false, decale = 0, pauseA = 0, verrou = null, vuLe = 0;
  const tps = () => ((enPause ? pauseA : performance.now()) - decale) / 1000;

  const annonce = t => { const a = $('#annonce'); a.textContent = ''; setTimeout(() => { a.textContent = t; }, 50); };
  function signal(quoi, x) {
    if (quoi === 'rep') {
      if (!dire(x)) bip(S && S.etape.objectif && x >= S.etape.objectif ? 1320 : 880);
      if (reg.son !== 'voix') annonce(pl(x, 'répétition'));
      vibre(40); ecran.classList.remove('bat'); void ecran.offsetWidth; ecran.classList.add('bat');
    }
    if (quoi === 'debut' && S && S.tours.length) { bip(1040, .35); vibre(150); if (!dire('C\'est reparti')) annonce('C\'est reparti'); }
    if (quoi === 'tour') { bip(660, .18, .15); bip(990, .3, .33); vibre([120, 60, 120]); annonce('Tour terminé, repos'); setTimeout(() => S && S.etat === 'repos' && dire('Tour terminé. Suivant : ' + EXOS[S.etape.exo].nom), 700); }
    if (quoi === 'fini') { [660, 880, 1320].forEach((f, i) => bip(f, .3, .15 + i * .18)); vibre([200, 80, 200]); setTimeout(() => dire('Séance terminée'), 700); }
  }

  async function ouvrirCam() {
    fermerCam();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error(), { name: 'Indisponible' });
    flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: reg.cam, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    video.srcObject = flux; await video.play();
    const sens = flux.getVideoTracks()[0].getSettings().facingMode || reg.cam;
    ecran.classList.toggle('miroir', sens !== 'environment');
    Vision.oublier();
  }
  function fermerCam() { if (flux) flux.getTracks().forEach(t => t.stop()); flux = null; video.srcObject = null; }
  async function veille() { try { verrou = await navigator.wakeLock.request('screen'); } catch (e) { } }

  function souci(e) {
    const t = {
      NotAllowedError: ['La caméra est bloquée', 'Autorise la caméra pour ce site dans les réglages du navigateur, puis réessaie.'],
      NotFoundError: ['Aucune caméra trouvée', 'Cet appareil ne semble pas avoir de caméra disponible.'],
      NotReadableError: ['Caméra déjà utilisée', 'Ferme l\'autre application qui utilise la caméra, puis réessaie.'],
      Indisponible: ['Caméra indisponible ici', 'La caméra ne fonctionne que si l\'application est ouverte depuis une adresse en https.']
    }[e.name] || ['Le démarrage a échoué', 'Vérifie ta connexion pour le premier lancement, puis réessaie.'];
    $('#s-titre').textContent = t[0]; $('#s-texte').textContent = t[1] + ' Sans caméra, le chrono et les tours marchent, et tu touches le chiffre pour compter.';
    $('#souci').showModal();
  }

  async function commencer(cam) {
    const moi = ++jeton;
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { }
    if (reg.son === 'voix' && window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
    avecCam = cam; pret = false; enPause = false; decale = 0;
    S = new Seance({ programme: reg.programme.map(p => ({ ...p, charge: p.charge || 0 })), passages: reg.passages, repos: reg.repos, finAuto: reg.finAuto, amplitude: reg.amplitude }, signal);
    ecran.classList.toggle('sans', !cam); $('#compte').setAttribute('aria-label', cam ? 'Ajuster les répétitions et la charge' : 'Ajouter une répétition (appui long pour ajuster)'); $('#decompte').hidden = true; cx.clearRect(0, 0, toile.width, toile.height);
    montrer('seance'); statut(cam ? 'Ouverture de la caméra…' : 'Touche le chiffre à chaque répétition, appui long pour corriger'); peindre();
    veille();
    if (cam) try {
      await ouvrirCam(); if (moi !== jeton) return fermerCam();
      statut('Préparation de la détection…');
      await Vision.charger(p => statut('Préparation de la détection… ' + Math.round(p * 100) + ' %'));
      if (moi !== jeton) return;
      analyser(moi);
      await compterARebours(moi); if (moi !== jeton) return;
    } catch (e) { if (moi !== jeton) return; console.error(e); jeton++; fermerCam(); montrer('accueil'); return souci(e); }
    pret = true; if (cam) S.compteur.raz();
    boucle(moi);
  }
  async function compterARebours(moi) {
    const d = $('#decompte'); d.hidden = false;
    for (let i = reg.prepa; i > 0 && moi === jeton; i--) { d.innerHTML = `${i}<small>Téléphone à 2 ou 3 m, ${esc(EXOS[S.etape.exo].vue.toLowerCase())}. Si tout ton corps n'entre pas, garde au moins le muscle travaillé bien visible</small>`; if (i <= 3) bip(520, .08); await new Promise(r => setTimeout(r, 1000)); }
    d.hidden = true; if (moi === jeton) bip(1040, .35);
  }
  const statut = t => { const s = $('#statut'); if (s.textContent !== t) s.textContent = t; };

  async function analyser(moi) {
    let dernier = -1;
    while (moi === jeton) {
      if (enPause || document.hidden || !flux || video.readyState < 2 || video.currentTime === dernier) { await new Promise(r => setTimeout(r, enPause ? 120 : 8)); continue; }
      dernier = video.currentTime;
      const w = video.videoWidth, h = video.videoHeight, t = tps();
      let k; try { k = await Vision.analyser(video, w, h); } catch (e) { console.error(e); await new Promise(r => setTimeout(r, 200)); continue; }
      if (moi !== jeton) return;
      dessiner(k, w, h);
      const r = pret ? (enPause ? null : S.posture(t, k)) : S.compteur.maj(t, k);
      if (r) {
        const j = $('.jauge i'); j.style.transform = `scaleY(${r.p || 0})`; j.parentElement.classList.toggle('lu', (r.p || 0) >= S.compteur.haut);
        if (r.visible) vuLe = performance.now();
        statut(r.visible ? (pret ? (S.etat === 'pret' && !S.essai ? 'Fais 2 répétitions pour lancer le tour' : '') : 'Je te vois, tiens-toi prêt') : 'Je ne vois pas le mouvement : montre le muscle qui travaille');
      }
      await new Promise(r => requestAnimationFrame(r));
    }
  }
  const OS = [['epG', 'epD'], ['haG', 'haD'], ['epG', 'haG'], ['epD', 'haD'], ['epG', 'coG'], ['coG', 'poG'], ['epD', 'coD'], ['coD', 'poD'], ['haG', 'geG'], ['geG', 'chG'], ['haD', 'geD'], ['geD', 'chD']];
  function dessiner(k, w, h) {
    if (toile.width !== w || toile.height !== h) { toile.width = w; toile.height = h; }
    cx.clearRect(0, 0, w, h); cx.lineCap = 'round'; cx.beginPath();
    for (const [a, b] of OS) { const p = k[N[a]], q = k[N[b]]; if (p.s > .25 && q.s > .25) { cx.moveTo(p.x, p.y); cx.lineTo(q.x, q.y); } }
    const l = Math.max(w, h) / 110; cx.lineWidth = l * 1.8; cx.strokeStyle = '#161616'; cx.stroke(); cx.lineWidth = l; cx.strokeStyle = '#fff'; cx.stroke();
  }
  let dernierBip = null;
  function boucle(moi) {
    if (moi !== jeton) return;
    const t = tps();
    if (!enPause) S.horloge(t);
    if (S.etat === 'fini') return terminer();
    // Repos minuté : alerte dans les 5 dernières secondes, puis départ automatique (sauf en pause)
    const reste = S.etat === 'repos' && S.c.repos ? S.c.repos - S.tempsRepos(t) : null;
    ecran.classList.toggle('alerte', reste !== null && reste <= 5 && !enPause);
    if (reste !== null && !enPause) {
      const s = Math.ceil(reste);
      if (s <= 5 && s >= 1 && s !== dernierBip) { dernierBip = s; bip(s <= 3 ? 740 : 620, .1); if (s === 5) { vibre(60); annonce('Reprise dans 5 secondes'); } }
      if (reste <= 0) { dernierBip = null; S.demarrer(S.fin + S.c.repos); }
    }
    peindre(); requestAnimationFrame(() => boucle(moi));
  }
  const met = (s, t) => { const e = $(s); if (e.textContent !== String(t)) e.textContent = t; };
  let nTours = '';
  function peindre() {
    const t = tps(), e = S.etape, repos = S.etat === 'repos', d = S.tours[S.tours.length - 1];
    if (ecran.dataset.etat !== S.etat) ecran.dataset.etat = S.etat;
    met('#exo', (repos ? 'Suivant : ' : '') + EXOS[e.exo].nom);
    met('#etape', 'Tour ' + (S.tours.length + 1) + (S.c.passages ? ' sur ' + S.c.passages * S.c.programme.length : ''));
    const ch = ecrireCharge(e.exo, e.charge || 0);
    if (!$('#s-charge input')) met('#s-charge .val', ch); met('#l-charge', repos ? 'Charge du prochain tour' : 'Charge');
    met('#charge-txt', ch); met('#pop-t', repos ? 'Répétitions du dernier tour' : 'Répétitions');
    met('#pop-n', S.etat === 'effort' ? S.reps : repos ? d.reps : 0);
    met('#reps', S.etat === 'effort' ? S.reps : S.essai ? 1 : repos ? d.reps : 0);
    met('#but', repos && !S.essai ? 'au dernier tour' : e.objectif ? 'sur ' + e.objectif : 'répétitions');
    const minute = repos && S.c.repos;
    met('#l-chrono', enPause ? 'En pause' : repos ? 'Repos' : 'Tour');
    $('#chrono').setAttribute('aria-label', minute ? 'Reprise dans' : ''); met('#chrono', fin(repos ? (minute ? Math.max(0, S.c.repos - S.tempsRepos(t)) + .099 : S.tempsRepos(t)) : S.tempsTour(t))); met('#total', mn(S.total(t))); met('#kcal', Math.round(kcalLive(t)));
    met('#action', S.etat === 'effort' ? 'Fin du tour' : repos && S.c.repos ? 'Démarrer maintenant' : 'Démarrer'); $('#pause').setAttribute('aria-label', enPause ? 'Reprendre' : 'Pause'); $('#pause').classList.toggle('lecture', enPause);
    met('#second', repos ? (S._avant ? 'Reprendre le tour précédent' : '') : S.etat === 'pret' && S.c.programme.length > 1 ? 'Passer cet exercice' : '');
    const c = S.tours.map(x => x.reps).join() + S.tours.length;
    if (c !== nTours) nTours = c;
  }
  // Calories depuis le début : tours terminés + tour ou repos en cours
  function kcalLive(t) {
    const p = facteur();
    return S.tours.reduce((a, x) => a + kcalTour(x, p), 0) + kcal(EXOS[S.etape.exo].met, p, S.tempsTour(t)) + kcal(MET_REPOS, p, S.etat === 'repos' ? S.tempsRepos(t) : S.etat === 'effort' && S.fin !== null ? S.debut - S.fin : 0);
  }
  const actif = f => () => { if (S && pret && !enPause) { f(tps()); } };
  $('#lancer').onclick = () => reg.programme.length ? commencer(true) : $('#choix').showModal();
  $('#action').onclick = actif(t => S.etat === 'effort' ? S.terminerTour(t, 'manuel') : S.demarrer(t));
  $('#s-charge').onclick = e => {
    const b = e.target.closest('button:not(.val)'); if (!b || !S || S.etat === 'fini') return;
    const i = S.index % S.c.programme.length, o = S.c.programme[i];
    o.charge = changeCharge(o.exo, o.charge || 0, b === b.parentElement.firstElementChild ? -1 : 1);
    garderCharge(o.exo, o.charge); if (reg.programme[i] && reg.programme[i].exo === o.exo) reg.programme[i].charge = o.charge;
    // Changée pendant un tour : s'applique à ce tour
    peindre();
  };
  /* Panneau Ajuster : corriger les répétitions et la charge, sans encombrer l'écran */
  let presse = null, long = false, ferme = null;
  const pop = $('#pop');
  function ouvrirPop() { if (!S || !pret) return; pop.hidden = false; peindre(); $('#pop-ok').focus(); relancePop(); }
  function fermerPop() { if (pop.hidden) return; pop.hidden = true; clearTimeout(ferme); $('#compte').focus(); }
  const relancePop = () => { clearTimeout(ferme); ferme = setTimeout(() => { if (pop.querySelector('input')) relancePop(); else fermerPop(); }, 6000); };
  $('#compte').onclick = actif(t => { if (long) { long = false; return; } if (avecCam) ouvrirPop(); else S.corriger(1, t); });
  $('#compte').addEventListener('pointerdown', () => { long = false; if (!avecCam) presse = setTimeout(() => { long = true; vibre(30); ouvrirPop(); }, 550); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('#compte').addEventListener(ev, () => clearTimeout(presse));
  $('#compte').addEventListener('contextmenu', e => e.preventDefault());
  $('#charge-txt').onclick = ouvrirPop;
  $('#s-reps').onclick = e => { const b = e.target.closest('button'); if (!b) return; actif(t => S.corriger(b === b.parentElement.firstElementChild ? -1 : 1, t))(); peindre(); relancePop(); };
  $('#pop-ok').onclick = fermerPop;
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') fermerPop(); });
  pop.addEventListener('pointerdown', relancePop);
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('#compte, #charge-txt')) fermerPop(); });
  $('#second').onclick = actif(t => S.etat === 'repos' ? S.reprendre(t) : S.passer());
  $('#pause').onclick = () => { if (!pret) return; if (enPause) { decale += performance.now() - pauseA; enPause = false; statut(''); } else { pauseA = performance.now(); enPause = true; peindre(); } };
  $('#tourner').onclick = async () => { reg.cam = reg.cam === 'user' ? 'environment' : 'user'; ecrire('repete-reglages', reg); try { await ouvrirCam(); } catch (e) { statut('Cette caméra n\'est pas disponible'); reg.cam = reg.cam === 'user' ? 'environment' : 'user'; ouvrirCam().catch(() => { }); } };
  let arme = 0;
  $('#quitter').onclick = () => {
    if (!S) return; const q = $('#quitter');
    if (!arme) { q.classList.add('arme'); q.setAttribute('aria-label', 'Confirmer la fin de la séance'); arme = setTimeout(() => { arme = 0; q.classList.remove('arme'); q.setAttribute('aria-label', 'Terminer la séance'); }, 3000); return; }
    clearTimeout(arme); arme = 0; q.classList.remove('arme'); q.setAttribute('aria-label', 'Terminer la séance'); S.arreter(tps()); terminer();
  };
  function terminer() {
    const t = S.total(tps()), s = S; jeton++; pret = false; fermerCam(); if (verrou) { verrou.release().catch(() => { }); verrou = null; }
    const tours = s.tours.filter(x => x.reps > 0 || x.duree > 3); S = null;
    if (!tours.length) { montrer('accueil'); return accueil(); }
    const h = { date: Date.now(), total: t, tours, facteur: facteur(), base: baseTexte() }; histo.unshift(h); ecrire('repete-historique', histo); bilan(h);
  }
  // Retour sur l'appli : iOS coupe la caméra et relâche l'écran quand elle passe en arrière-plan
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || ecran.hidden) return; veille();
    if (avecCam && flux && flux.getVideoTracks()[0].readyState === 'ended') ouvrirCam().catch(souci); else if (avecCam && flux) video.play().catch(() => { });
  });
  $('#s-retry').onclick = () => { $('#souci').close(); commencer(true); };
  $('#s-sans').onclick = () => { $('#souci').close(); commencer(false); };
  $('#s-annuler').onclick = () => { $('#souci').close(); montrer('accueil'); };

  /* ---------- Bilan ---------- */
  let vu = null;
  const parExo = h => Object.entries(h.tours.reduce((a, t) => { const x = a[t.exo] = a[t.exo] || { r: 0, d: 0, m: 0, v: 0 }; x.r += t.reps; x.d += t.duree; x.m = Math.max(x.m, t.charge || 0); x.k = (x.k || 0) + kcalTour(t, h.facteur || h.poids || facteur()); x.v += t.reps * (t.charge || 0) * (EXOS[t.exo].charge === 'halteres' ? 2 : 1); return a; }, {}));
  // Calories : une décimale sous 10, entier au-delà
  const fk = v => (v < 9.95 ? v.toFixed(1).replace('.', ',') : String(Math.round(v))) + ' kcal';
  let ouverts = new Set();
  function bilan(h) {
    if (h !== vu) ouverts = new Set();
    vu = h; montrer('bilan');
    $('#b-titre').textContent = pl(h.tours.reduce((a, t) => a + t.reps, 0), 'répétition');
    const P = h.facteur || h.poids || facteur(), K = h.tours.reduce((a, t) => a + kcalTour(t, P), 0);
    const eff = h.tours.reduce((a, t) => a + t.duree, 0), rep = h.tours.reduce((a, t) => a + t.repos, 0);
    const vol = h.tours.reduce((a, t) => a + t.reps * (t.charge || 0) * (EXOS[t.exo].charge === 'halteres' ? 2 : 1), 0);
    $('#b-sous').textContent = `${pl(h.tours.length, 'série')}, ${new Date(h.date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}`;
    $('#b-stats').innerHTML = [['Calories', '≈ ' + fk(K)], ['Durée', mn(h.total)], ['Effort', mn(eff)], ['Repos', mn(rep)]].concat(vol ? [['Volume', Math.round(vol).toLocaleString('fr-FR') + ' kg']] : []).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    $('#b-tours').innerHTML = h.tours.map((t, i) => `<div class="rang"><i>${i + 1}</i><span><b>${EXOS[t.exo].nom}</b><small>${t.reps} rép.${t.charge ? ' à ' + esc(ecrireCharge(t.exo, t.charge)) : ''} · ${mn(t.duree)}${t.repos >= 1 ? ' · repos ' + mn(t.repos) + ' avant' : ''} · ≈ ${fk(kcalTour(t, P))}</small></span><button class="modif" data-m="${i}" aria-expanded="${ouverts.has(i)}" aria-controls="ctrl-${i}">${ouverts.has(i) ? 'Fermer' : 'Modifier'}</button><div class="ctrl" id="ctrl-${i}" ${ouverts.has(i) ? '' : 'hidden'}><span class="pas" data-t="${i}"><button aria-label="Retirer une répétition au tour ${i + 1}">−</button><button class="val" aria-label="Répétitions du tour ${i + 1} : ${t.reps}. Toucher pour saisir">${t.reps}</button><button aria-label="Ajouter une répétition au tour ${i + 1}">+</button></span><span class="pas charge" data-k="${i}"><button aria-label="Diminuer la charge du tour ${i + 1}">−</button><button class="val" aria-label="Charge du tour ${i + 1} : ${ecrireCharge(t.exo, t.charge || 0)}. Toucher pour saisir">${ecrireCharge(t.exo, t.charge || 0)}</button><button aria-label="Augmenter la charge du tour ${i + 1}">+</button></span><button class="supp" data-x="${i}">Supprimer cette série</button></div></div>`).join('');
    $('#b-exos').innerHTML = parExo(h).map(([e, x]) => {
      const a = avant(e, h), dif = a && x.m && a.max ? x.m - a.max : 0;
      const ch = `≈ ${fk(x.k)}` + (x.m ? '. ' : '') + (x.m ? `Charge max ${ecrireCharge(e, x.m)}${dif ? ` (${dif > 0 ? '+' : '−'}${String(Math.abs(dif)).replace('.', ',')} kg)` : a && a.max ? ' (comme la dernière fois)' : ''}, volume ${Math.round(x.v).toLocaleString('fr-FR')} kg` : '');
      return `<div class="total"><b>${EXOS[e].nom}</b><b>${x.r}</b><span>${x.r && x.d / x.r >= .5 ? (x.d / x.r).toFixed(1).replace('.', ',') + ' s/rép.' : ''}</span>${ch ? `<small>${esc(ch)}</small>` : ''}</div>`;
    }).join('');
    $('#b-kcal').textContent = `Estimation ${h.base || (h.poids ? 'pour ' + String(h.poids).replace('.', ',') + ' kg' : baseTexte())}. Chaque série compte à l'intensité de son exercice (Compendium of Physical Activities 2024), le repos entre les séries compte comme une récupération légère. La charge soulevée et la dépense après la séance ne sont pas prises en compte, et corriger les répétitions ne change pas les calories, qui dépendent du temps. L'écart réel peut dépasser 30 %.`;
  }
  $('#b-tours').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m) { const i = +b.dataset.m; ouverts.has(i) ? ouverts.delete(i) : ouverts.add(i); const y = scrollY; bilan(vu); scrollTo(0, y); $(`[data-m="${i}"]`).focus(); return; }
    if (b.dataset.x) { ouverts = new Set(); vu.tours.splice(b.dataset.x, 1); if (!vu.tours.length) return supprimer(); }
    else if (b.parentElement.dataset.k) { const t = vu.tours[b.parentElement.dataset.k]; t.charge = changeCharge(t.exo, t.charge || 0, b === b.parentElement.firstElementChild ? -1 : 1); }
    else { const p = b.parentElement, t = vu.tours[p.dataset.t]; t.reps = Math.max(0, t.reps + (b === p.firstElementChild ? -1 : 1)); }
    ecrire('repete-historique', histo); const y = scrollY; bilan(vu); scrollTo(0, y);
  };
  function supprimer() { histo = histo.filter(h => h !== vu); ecrire('repete-historique', histo); montrer('accueil'); accueil(); }
  let sur = 0;
  $('#effacer').onclick = e => { if (sur) { clearTimeout(sur); sur = 0; e.target.textContent = 'Supprimer'; supprimer(); } else { e.target.textContent = 'Confirmer ?'; sur = setTimeout(() => { sur = 0; e.target.textContent = 'Supprimer'; }, 3000); } };
  $('#copier').onclick = async e => {
    const x = $('#b-titre').textContent + '\n' + $('#b-sous').textContent + '\n' + [...$$('#b-stats div')].map(d => d.firstChild.textContent + ' : ' + d.lastChild.textContent).join(', ') + '\n' + vu.tours.map((t, i) => `${i + 1}. ${EXOS[t.exo].nom} : ${t.reps}${t.charge ? ' à ' + ecrireCharge(t.exo, t.charge) : ''} en ${mn(t.duree)}`).join('\n');
    try { await navigator.clipboard.writeText(x); e.target.textContent = 'Copié'; } catch (_) { e.target.textContent = 'Copie impossible'; }
    setTimeout(() => { e.target.textContent = 'Copier le bilan'; }, 1800);
  };
  $('#retour').onclick = () => { montrer('accueil'); accueil(); };

  const CH = { poids: [30, 250, 'Entre 30 et 250 kg'], taille: [120, 230, 'Entre 120 et 230 cm'], naissance: [new Date().getFullYear() - 100, new Date().getFullYear() - 12, 'Année entre ' + (new Date().getFullYear() - 100) + ' et ' + (new Date().getFullYear() - 12)] };
  function profil() {
    for (const k in CH) { $('#p-' + k).value = pf[k] ? nb(pf[k]) : ''; $('#e-' + k).textContent = ''; $('#p-' + k).removeAttribute('aria-invalid'); }
    for (const i of $$('[name=p-sexe]')) i.checked = i.value === pf.sexe;
    etatProfil(); montrer('profil');
  }
  function etatProfil() {
    $('#p-etat').textContent = complet() ? `Estimation ajustée à ton profil : environ ${Math.round(facteur() * 24)} kcal par jour au repos.` : 'Remplis poids, taille et année de naissance pour une estimation plus juste. Sans poids, le calcul se base sur 70 kg.';
    $('#p-point').hidden = complet();
    $('#aller-profil').setAttribute('aria-label', complet() ? 'Profil' : 'Profil, à compléter');
  }
  function lireChamp(k) {
    const f = $('#p-' + k), t = f.value.trim(), v = parseFloat(t.replace(',', '.')), [a, b, msg] = CH[k];
    const ok = t === '' || (isFinite(v) && v >= a && v <= b);
    $('#e-' + k).textContent = ok ? '' : msg; ok ? f.removeAttribute('aria-invalid') : f.setAttribute('aria-invalid', 'true');
    if (ok) pf[k] = t === '' ? '' : (k === 'poids' ? Math.round(v * 10) / 10 : Math.round(v));
    return ok;
  }
  for (const k in CH) $('#p-' + k).addEventListener('change', () => { if (lireChamp(k)) { ecrireReg(); etatProfil(); } });
  $('#p-sexe').addEventListener('change', e => { pf.sexe = e.target.value; ecrireReg(); etatProfil(); });
  const ecrireReg = () => { const { programme, ...rest } = reg; ecrire('repete-reglages', rest); };
  const quitterProfil = () => { if (Object.keys(CH).every(lireChamp)) { ecrireReg(); montrer('accueil'); accueil(); } else $('[aria-invalid]').focus(); };
  $('#aller-profil').onclick = profil; $('#p-retour').onclick = quitterProfil; $('#p-ok').onclick = quitterProfil;
  for (const k in CH) $('#p-' + k).addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  etatProfil();

  /* ---------- Saisie manuelle : toucher une valeur ouvre un champ ---------- */
  function cible(p) {
    const ent = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
    const kgs = v => Math.max(0, Math.min(500, Math.round(v * 100) / 100));
    if (p.dataset.i !== undefined) { const o = reg.programme[p.dataset.i]; return { v: o.objectif, kg: 0, set: v => { o.objectif = ent(v, 999); }, fin: accueil }; }
    if (p.dataset.c !== undefined) { const o = reg.programme[p.dataset.c]; return { v: o.charge || 0, kg: 1, h: o.exo, set: v => { o.charge = kgs(v); garderCharge(o.exo, o.charge); }, fin: accueil }; }
    if (p.dataset.t !== undefined) { const t = vu.tours[p.dataset.t]; return { v: t.reps, kg: 0, set: v => { t.reps = ent(v, 999); ecrire('repete-historique', histo); }, fin: () => { const y = scrollY; bilan(vu); scrollTo(0, y); } }; }
    if (p.dataset.k !== undefined) { const t = vu.tours[p.dataset.k]; return { v: t.charge || 0, kg: 1, h: t.exo, set: v => { t.charge = kgs(v); ecrire('repete-historique', histo); if (vu === histo[0]) garderCharge(t.exo, t.charge); }, fin: () => { const y = scrollY; bilan(vu); scrollTo(0, y); } }; }
    if (p.id === 's-charge' && S) { const i = S.index % S.c.programme.length, o = S.c.programme[i]; return { v: o.charge || 0, kg: 1, h: o.exo, set: v => { o.charge = kgs(v); garderCharge(o.exo, o.charge); if (reg.programme[i] && reg.programme[i].exo === o.exo) reg.programme[i].charge = o.charge; }, fin: () => peindre() }; }
    return null;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.pas .val'); if (!b) return;
    e.stopPropagation(); const c = cible(b.parentElement); if (!c) return;
    const f = document.createElement('input');
    f.type = 'text'; f.inputMode = c.kg ? 'decimal' : 'numeric'; f.enterKeyHint = 'done'; f.autocomplete = 'off';
    f.value = c.v ? String(c.v).replace('.', ',') : ''; f.placeholder = c.kg ? (c.h && EXOS[c.h].charge === 'halteres' ? 'kg/haltère' : 'kg') : 'rép.';
    f.setAttribute('aria-label', c.kg ? (c.h && EXOS[c.h].charge === 'halteres' ? 'Charge d\'un haltère en kg' : 'Charge en kg') : 'Nombre de répétitions');
    b.replaceWith(f); f.focus(); f.select();
    let fait = false;
    const finir = ok => {
      if (fait) return; fait = true;
      const v = parseFloat(f.value.replace(',', '.').replace(/[^0-9.]/g, ''));
      if (ok && (isFinite(v) || f.value.trim() === '')) c.set(isFinite(v) ? v : 0);
      if (f.isConnected) f.replaceWith(b); c.fin();
    };
    f.addEventListener('keydown', k => { if (k.key === 'Enter') { k.preventDefault(); finir(true); } if (k.key === 'Escape') finir(false); });
    f.addEventListener('blur', () => finir(true));
  }, true);

  accueil();

  /* ---------- Mises à jour automatiques ---------- */
  // Vérifie à l'ouverture, au retour sur l'appli et toutes les 5 min ; ne recharge jamais pendant une séance ou un bilan
  const SW = navigator.serviceWorker;
  if (SW && location.protocol !== 'file:') {
    let neuf = false; const dejaLa = !!SW.controller;
    const appliquer = () => { if (neuf && !$('#accueil').hidden && !$('dialog[open]')) { try { sessionStorage.setItem('repete-maj', '1'); } catch (e) { } location.reload(); } };
    SW.addEventListener('controllerchange', () => { if (dejaLa) { neuf = true; appliquer(); } else demander(); });
    SW.addEventListener('message', e => { if (e.data && e.data.version) { let m = ''; try { m = sessionStorage.getItem('repete-maj') ? ', mise à jour à l\'instant' : ''; sessionStorage.removeItem('repete-maj'); } catch (_) { } $('#version').textContent = 'Version ' + e.data.version + m; } });
    const demander = () => SW.controller && SW.controller.postMessage('version');
    demander();
    SW.register('sw.js', { updateViaCache: 'none' }).then(g => {
      const voir = () => { if (!document.hidden) { appliquer(); g.update().catch(() => { }); } };
      document.addEventListener('visibilitychange', voir); setInterval(voir, 300000);
    }).catch(() => { });
    for (const b of ['#retour', '#s-annuler', '[data-fermer]']) $(b).addEventListener('click', () => setTimeout(appliquer, 0));
  }
})();
