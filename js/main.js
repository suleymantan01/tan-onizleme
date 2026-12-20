// Kaydırmalı film: filmin zamanı doğrudan kaydırmaya bağlı (aşağı = ileri, yukarı = geri).
// Masaüstü (yatay ekran): assets/video/d/film.mp4 tek video, currentTime kaydırmayla sarılır.
// Telefon (dikey ekran): assets/seq/m/NNNN.webp kare dizisi tuvale çizilir (iPhone'da akıcı).
// Her bölümde kısa bir durak var: yazı orada görünür, keskin durak karesi (assets/frames/{set}/K.jpg) belirir.
(async () => {
  const scenes = window.SCENES || [];
  const steps = scenes.length - 1;
  const story = document.getElementById("story");
  const film = document.getElementById("film");
  const still = document.getElementById("still");
  const copy = document.getElementById("copy");
  const nav = document.getElementById("chapters");
  const fill = document.getElementById("fill");
  const rail = document.getElementById("rail"), railfill = document.getElementById("railfill");
  const hint = document.getElementById("ipucu");
  const set = matchMedia("(min-aspect-ratio: 1/1) and (min-width: 700px)").matches ? "d" : "m";
  const HOLD = 0.16; // her bölüm durağının yarı genişliği (bölüm aralığının oranı): bu aralıkta film durur, yazı okunur

  copy.innerHTML = scenes.map((s, i) => `
    <div class="copy" data-i="${i}">
      <div class="n">${String(i + 1).padStart(2, "0")} · ${s.nav}</div>
      ${i === 0 ? `<h1>${s.title}</h1>` : `<h2>${s.title}</h2>`}
      <p>${s.text}</p>
      ${s.cta ? `<a class="btn" href="#liste">İlk hasat listesine yazıl</a>` : ""}
    </div>`).join("");
  nav.innerHTML = scenes.map((s, i) => `<a href="#" data-i="${i}">${s.nav}</a>`).join("");
  const copies = [...copy.children];
  rail.insertAdjacentHTML("beforeend", scenes.map((_, k) => `<b style="top:${(k / steps * 100).toFixed(2)}%"></b>`).join(""));
  const ticks = [...rail.querySelectorAll("b")];
  const links = [...nav.querySelectorAll("a")];

  let meta = { d: { fps: 24, frames: 0 }, m: { fps: 15, frames: 0 } };
  try { meta = await (await fetch("assets/film.json")).json(); } catch {}
  const total = meta[set].frames;
  // Bölüm k → filmde oran (0..1). Videolar farklı uzunlukta olabilir: assets/film.json "bounds".
  const B = set === "m" && meta.mbounds ? meta.mbounds : meta.bounds;  // telefon filmi (dikey) kendi sınırlarını taşır
  const bounds = B && B.length === scenes.length ? B : scenes.map((_, k) => k / steps);
  const frac = t => { const k = Math.min(steps - 1, Math.floor(t)); return bounds[k] + (bounds[k + 1] - bounds[k]) * (t - k); };

  // Telefon kırpma odağı: film oranı (0..1) → kaynakta yatay odak (0..1)
  const portrait = set === "m" && meta.m && meta.m.aspect === "9:16";  // dikey film: kırpma odağı gerekmez
  const filmLen = meta.d.frames / meta.d.fps || 1, F = portrait ? [[0, 0.5]] : meta.focus || [[0, 0.5]];
  const focusAt = f => { const t = f * filmLen; let k = 0; while (k < F.length - 1 && F[k + 1][0] <= t) k++; const a = F[k], b = F[k + 1] || a; return b[0] === a[0] ? a[1] : a[1] + (b[1] - a[1]) * Math.min(1, (t - a[0]) / (b[0] - a[0])); };

  // Durak kareleri önceden yüklenir.
  const stills = scenes.map((_, k) => { const im = new Image(); im.src = `assets/frames/${set}/${k + 1}.jpg`; return im; });

  // ---- Görüntü kaynağı: masaüstünde video, telefonda kare dizisi
  let show; // show(t): t = 0..steps film konumu
  if (set === "d") {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto";
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    v.src = "assets/video/d/film.mp4";
    film.prepend(v);
    let pending = null;
    v.addEventListener("seeked", () => { if (pending != null) { const t = pending; pending = null; seek(t); } });
    const seek = time => { if (v.seeking) { pending = time; return; } if (Math.abs(v.currentTime - time) > 0.02) v.currentTime = time; };
    show = t => { if (v.readyState >= 1 && v.duration) seek(Math.min(v.duration - 0.05, frac(t) * v.duration)); };
  } else {
    // Telefon: dikey (9:16) film kareleri tuvale çizilir (yatay kareler varsa kırpma film.json "focus" odağına göre).
    // Bellek: kareler sıkıştırılmış Blob olarak tutulur, yalnızca ekrandakinin çevresi çözülür (iPhone'da takılmayı önler).
    const c = document.createElement("canvas");
    film.prepend(c);
    const ctx = c.getContext("2d");
    const blobs = new Array(total), bmp = new Map(), busy = new Set(), MAX = 24;
    const src = i => `assets/seq/m/${String(i + 1).padStart(4, "0")}.webp`;
    let want = 0, drawn = -1, cw = 0, ch = 0;
    const decode = async i => {
      if (i < 0 || i >= total || bmp.has(i) || busy.has(i) || !blobs[i]) return;
      busy.add(i);
      try {
        const im = await createImageBitmap(blobs[i]);
        bmp.set(i, im);
        if (bmp.size > MAX) {                                        // en uzaktakini bırak
          let far = -1, fd = -1; for (const k of bmp.keys()) { const d = Math.abs(k - want); if (d > fd) { fd = d; far = k; } }
          if (far !== i) { bmp.get(far).close?.(); bmp.delete(far); }
        }
      } catch {} finally { busy.delete(i); }
      if (Math.abs(i - want) <= Math.abs(drawn - want)) draw();
    };
    const nearest = () => { for (let d = 0; d < total; d++) { if (bmp.has(want - d)) return want - d; if (bmp.has(want + d)) return want + d; } return -1; };
    const draw = () => {
      const i = nearest(); if (i < 0 || (i === drawn && !draw.force)) return; drawn = i; draw.force = false;
      const img = bmp.get(i), sc = Math.max(cw / img.width, ch / img.height), w = img.width * sc, h = img.height * sc;
      const x = Math.min(0, Math.max(cw - w, cw / 2 - focusAt(i / (total - 1)) * w));
      ctx.drawImage(img, x, (ch - h) / 2, w, h);
    };
    const size = () => {
      const r = c.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
      if (W === cw && H === ch) return;                               // adres çubuğu oynayınca boşuna yeniden kurma
      c.width = cw = W; c.height = ch = H; draw.force = true; draw();
    };
    new ResizeObserver(size).observe(c); size();
    show = t => {
      want = Math.round(frac(t) * (total - 1));
      for (const d of [0, 1, -1, 2, -2, 3, 4]) decode(want + d);      // yakındakileri önceden çöz
      draw();
    };
    // Yükleme sırası: baştan seyrek → sık; böylece kaydırma hemen çalışır.
    const order = [], seen = new Set();
    for (const st of [16, 8, 4, 2, 1]) for (let i = 0; i < total; i += st) if (!seen.has(i)) { seen.add(i); order.push(i); }
    let cur = 0;
    const worker = async () => { while (cur < order.length) { const i = order[cur++]; try { blobs[i] = await (await fetch(src(i))).blob(); if (Math.abs(i - want) < 17) decode(i); } catch {} } };
    for (let k = 0; k < 6; k++) worker();
  }

  // ---- Kaydırma → film konumu (bölüm duraklarıyla)
  const toFilm = u => { // u: 0..steps kaydırma konumu
    const k = Math.min(steps - 1, Math.floor(u)), f = u - k;
    if (u >= steps) return steps;
    return k + Math.min(1, Math.max(0, (f - HOLD) / (1 - 2 * HOLD)));
  };
  let target = 0, pos = 0, active = -2, lastY = scrollY, dir = 1, idle, snapping = false;
  let uT = 0, uS = 0, moved = 0, firstDone = false;            // ham kaydırma konumu (hedef/yumuşatılmış), son kaydırma anı
  const stopY = k => { const r = story.getBoundingClientRect(); return scrollY + r.top + (r.height - innerHeight) * (k / steps); };
  // Kaydırma bırakılınca en yakın durağa yerleş (gidiş yönüne öncelik vererek); devam edince geçiş sürer.
  function onScroll() {
    if (scrollY !== lastY && !snapping) dir = scrollY > lastY ? 1 : -1;
    const r = story.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    uT = p * steps; target = toFilm(uT);
    if (scrollY !== lastY || moved) moved = performance.now();
    if (p > 0.01) firstDone = true;
    fill.style.transform = `scaleX(${p})`;
    document.body.classList.toggle("past-film", r.bottom < innerHeight * 0.5);
    lastY = scrollY;
  }
  // Yumuşatma: konum hedefe her karede biraz yaklaşır → ani kaydırmalar video gibi akar.
  function tick() {
    pos += (target - pos) * 0.2;                                   // yalnızca yumuşatma; kaydırma durunca film de durur
    if (Math.abs(target - pos) < 0.0005) pos = target;
    uS += (uT - uS) * 0.2; if (Math.abs(uT - uS) < 0.0005) uS = uT;
    show(pos);
    if (set === "m") {
      // Telefon: yazı parmağa bağlı kayar ve solar; geçişte kamera hafifçe yaklaşır → kaydırma hissedilir
      copies.forEach((c, j) => {
        const d = uS - j, v = Math.min(1, Math.max(0, (HOLD + 0.07 - Math.abs(d)) / 0.1));
        c.style.opacity = v.toFixed(3);
        c.style.transform = `translate3d(0,${(-d * 170).toFixed(1)}px,0)`;
        c.classList.toggle("on", v > 0.6);
      });
      const fr = pos - Math.floor(pos);
      const zoom = fr > 0 && pos < steps ? 1 + 0.06 * Math.sin(Math.PI * fr) : 1;
      // Son bölüm: şişeye varırken görüntü hafifçe yükselir, yazı altta açılan koyu zemine oturur (etiket açık kalır)
      const e = Math.min(1, Math.max(0, (pos - (steps - 1) - 0.55) / 0.45)), lift = e * e * (3 - 2 * e) * 15;
      film.style.transform = zoom !== 1 || lift ? `translate3d(0,${(-lift).toFixed(2)}%,0) scale(${zoom.toFixed(4)})` : "";
      const near = Math.round(uS);
      ticks.forEach((t, j) => { t.classList.toggle("gecti", uS >= j - HOLD); t.classList.toggle("on", j === near && Math.abs(uS - near) < HOLD); });
      railfill.style.transform = `scaleY(${(uS / steps).toFixed(4)})`;
    } else {
      // Yazı, film durağa gerçekten vardığında görünür
      const near = Math.round(pos), kk = Math.abs(pos - near) < 0.03 ? near : -1;
      if (kk !== active) {
        active = kk;
        copies.forEach((c, j) => c.classList.toggle("on", j === kk));
        if (kk >= 0) links.forEach((a, j) => a.classList.toggle("on", j === kk));
      }
    }
    // Kaydırma ipucu: bir durakta bekleniyorsa (son bölüm hariç) "Kaydırın" belirir
    {
      const k = Math.round(uS), atStop = Math.abs(uS - k) < HOLD && k < steps;
      const quiet = performance.now() - moved > 900;
      hint.classList.toggle("on", atStop && quiet);
      hint.classList.toggle("ilk", atStop && quiet && !firstDone);
    }
    const k = Math.round(pos);
    const rest = Math.abs(pos - k) < 0.002 && pos === target;
    if (rest && stills[k].complete && stills[k].naturalWidth) {
      if (!still.classList.contains("on") || still.dataset.k != k) {
        still.src = stills[k].src; still.dataset.k = k;
        if (set === "m") {                                             // telefonda filmle aynı odakla kırp
          const bw = film.clientWidth, bh = film.clientHeight, im = stills[k], w = im.naturalWidth * Math.max(bw / im.naturalWidth, bh / im.naturalHeight);
          const p = w > bw ? (bw / 2 - focusAt(bounds[k]) * w) / (bw - w) : 0.5;
          still.style.objectPosition = `${(Math.min(1, Math.max(0, p)) * 100).toFixed(1)}% 50%`;
        }
        still.classList.add("on");
      }
    } else still.classList.remove("on");
    requestAnimationFrame(tick);
  }

  nav.addEventListener("click", e => {
    const a = e.target.closest("a"); if (!a) return;
    e.preventDefault();
    const r = story.getBoundingClientRect();
    snapping = true; setTimeout(() => (snapping = false), 1500);
    scrollTo({ top: stopY(+a.dataset.i), behavior: "smooth" });
  });
  addEventListener("scroll", onScroll, { passive: true });
  onScroll(); pos = target; tick();
})();

