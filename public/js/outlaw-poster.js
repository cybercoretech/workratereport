/* Draws an outlaw's wanted poster and The Office's letter on a canvas.
 * Used by /outlaw/blackballed/ and each /outlaw/wanted/<id>/ page:
 *   WROutlaw.draw(canvas, 'poster' | 'letter', { name, home, style, look, why }; `face` is the picture on one made before there was a look)
 */
(() => {
  let c = null; // the canvas being drawn on; every picture and font is ready before it's set
  /** A hometown in the middle of a sentence: "from parts unknown", but "from Texas". */
  const from = (home) => (/^parts unknown$/i.test(home) ? 'parts unknown' : home);
  const pics = {}, pic = (src) => (pics[src] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete pics[src]; no(new Error(src)); }; i.src = src; }));

  function fit(text, max, size, font) { do c.font = font(size); while (c.measureText(text).width > max && (size -= 2) > 14); return size; }
  function lines(text, max) { const out = []; let line = ''; for (const w of text.split(/\s+/)) { const next = line ? `${line} ${w}` : w; if (c.measureText(next).width > max && line) { out.push(line); line = w; } else line = next; } return [...out, line]; }
  /** Text that shrinks until it fits the space. */
  function para(text, x, y, max, high, size, font, gap = 1.25) { let l; do { c.font = font(size); l = lines(text, max); } while (l.length * size * gap > high && (size -= 1) > 16); l.forEach((t, i) => c.fillText(t, x, y + i * size * gap)); return y + l.length * size * gap; }
  /** The same specks every time, so the ink doesn't crawl while you type. */
  function worn(g, w, h, n, size) { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.globalAlpha = .25 + r() * .7; g.beginPath(); g.arc(r() * w, r() * h, r() * r() * size + .4, 0, 7); g.fill(); } }
  function stamp(text, x, y, turned, size) {
    const s = document.createElement('canvas'), g = s.getContext('2d'); g.font = `${size}px Anton`; const w = g.measureText(text).width + size * .7, h = size * 1.55; s.width = w + 20; s.height = h + 20;
    g.strokeStyle = g.fillStyle = '#a3101c'; g.lineWidth = size * .085; g.strokeRect(10, 10, w, h); g.font = `${size}px Anton`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 10 + w / 2, 10 + h * .53);
    worn(g, s.width, s.height, 900, 3.2);
    c.save(); c.translate(x, y); c.rotate(turned); c.globalCompositeOperation = 'source-over'; c.globalAlpha = .86; c.drawImage(s, -s.width / 2, -s.height / 2); c.restore();
  }
  const anton = (s) => `${s}px Anton`, body = (s) => `700 ${s}px "WRW Barlow"`, type = (s) => `400 ${s}px "Office Type"`, typeBold = (s) => `700 ${s}px "Office Type"`, marker = (s) => `${s}px "Permanent Marker"`;

  function wanted(m, face) {
    c.fillStyle = c.strokeStyle = '#1d1208'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.font = anton(168); c.letterSpacing = '14px'; c.fillText('WANTED', 547, 338); c.letterSpacing = '0px';
    c.font = body(31); c.fillText('BY EVERY CROWD. BY NO PROMOTER.', 540, 388);
    c.save(); c.filter = 'grayscale(1) sepia(.35) contrast(1.12) brightness(1.5)'; c.drawImage(face, 325, 412, 430, 430); c.restore(); c.lineWidth = 7; c.strokeRect(325, 412, 430, 430);
    const s = fit(m.name.toUpperCase(), 740, 92, anton); c.fillText(m.name.toUpperCase(), 540, 866 + s * .84);
    c.font = body(29); c.fillText(`${m.style}. From ${from(m.home)}.`, 540, 990); c.fillRect(190, 1010, 700, 4);
    para(`“${m.why}”`, 540, 1058, 700, 118, 35, body, 1.22);
    c.font = body(23); c.fillText('LAST SEEN HEADED FOR OUTLAW TERRITORY', 540, 1190);
    stamp('BLACKBALLED', 742, 772, -.16, 66);
  }
  function letter(m, face) {
    c.save(); c.translate(795, 340); c.rotate(.055); c.filter = 'grayscale(.15) contrast(1.05) brightness(1.15)'; c.drawImage(face, -143, -104, 286, 286); c.restore();
    c.fillStyle = '#1b1a22'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.font = anton(74); c.fillText('THE OFFICE', 150, 220); c.fillRect(150, 242, 420, 5);
    c.font = type(25); c.fillText('“We run wrestling.”', 150, 280);
    c.fillText('October 14, 1985', 150, 372);
    c.font = typeBold(27); c.fillText('To every promoter:', 150, 440); c.font = type(27);
    let y = para('Do not book the wrestler named below. Not for TV. Not for a county fair. Not for free.', 150, 482, 440, 180, 27, type, 1.32);
    c.font = type(25); c.fillText('Name', 150, 668); c.fillText('Style', 150, 722); c.fillText('From', 150, 776);
    fit(m.name, 610, 40, typeBold); c.fillText(m.name, 285, 670); fit(m.style, 610, 28, typeBold); c.fillText(m.style, 285, 722); fit(m.home, 610, 28, typeBold); c.fillText(m.home, 285, 776);
    c.font = type(25); c.fillText('What they did', 150, 846); y = para(m.why, 150, 890, 770, 140, 33, typeBold, 1.3);
    c.font = type(25); para('Anyone who books this person answers to us.', 150, 1066, 420, 70, 25, type, 1.3);
    c.save(); c.translate(150, 1180); c.rotate(-.045); c.font = marker(40); c.fillStyle = '#1f2c6b'; c.fillText('The Office', 0, 0); c.restore();
    stamp('DO NOT BOOK', 752, 1118, -.13, 76);
  }
  const turn = new WeakMap();
  async function draw(canvas, look, o) {
    const mine = (turn.get(canvas) ?? 0) + 1; turn.set(canvas, mine);
    const [plate, face] = await Promise.all([pic(`/outlaw/blackballed/${look}.webp`), o.look ? window.WRLook.make(o.look, 560) : pic(`/avatars/${o.face}.webp`), ...[anton, body, type, typeBold, marker].map((f) => document.fonts.load(f(20)))]);
    if (turn.get(canvas) !== mine) return; // something newer was asked for
    c = canvas.getContext('2d');
    c.globalCompositeOperation = 'source-over'; c.drawImage(plate, 0, 0, 1080, 1350); c.globalCompositeOperation = 'multiply'; (look === 'poster' ? wanted : letter)(o, face); c.globalCompositeOperation = 'source-over';
    c.textAlign = 'right'; c.font = body(24); c.fillStyle = '#ffffffd9'; c.fillText('workratereport.com', 1050, 1326);
    canvas.setAttribute('aria-label', look === 'poster' ? `Wanted poster: ${o.name}, ${o.style}, from ${from(o.home)}. Blackballed: ${o.why}` : `A letter from The Office to every promoter: do not book ${o.name}. What they did: ${o.why}`);
  }
  const save = (canvas, name) => canvas.toBlob((blob) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'outlaw'}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, 'image/jpeg', .92);
  window.WROutlaw = { draw, save, from };
})();
