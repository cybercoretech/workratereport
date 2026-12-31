/* Builds a member's clay wrestler out of its parts.
 *   WRLook.draw(canvas, look)     paints it on a square canvas
 *   WRLook.make(look, size)       a new canvas, for the posters
 * The parts are pale clay in public/outlaw/parts. Each is colored here, then they're stacked from the back to the front.
 */
(() => {
  const DATA = JSON.parse(document.getElementById('otw-colors')?.textContent || '{"beards":{},"tints":{}}');
  const files = new Map(), colored = new Map(), blank = (s) => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };
  const pic = (name) => { if (!files.has(name)) files.set(name, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { files.delete(name); no(new Error(name)); }; i.src = `/outlaw/parts/${name}.webp`; })); return files.get(name); };

  /** [picture, which color it takes, how dark its shadow is], from the back to the front. */
  function layers(o) {
    const hair = o.head === 'soft' ? 'fine' : o.head, who = `${o.head}-${o.face}`, full = o.mask === 'full', on = (k) => o[k] && o[k] !== 'none', beard = full ? [] : DATA.beards[o.beard] ?? [];
    return [[`body-${o.build}`, 'skin', 0], ...(on('gear') ? [[`gear-${o.build}-${o.gear}-a`, 'main', 1], [`gear-${o.build}-${o.gear}-b`, 'trim', 0]] : []), [`head-${who}`, 'skin', 1],
      ...(on('paint') ? [[`paint-${who}-${o.paint}`, 'trim', 0]] : []), ...(on('mask') ? [[`mask-${who}-${o.mask}-a`, 'main', 0], [`mask-${who}-${o.mask}-b`, 'trim', 0]] : []),
      ...(beard.includes('beard') ? [[`beard-${hair}-${o.beard}`, 'hairColor', 1]] : []), [`face-${who}`, null, 0], ...(beard.includes('tash') ? [[`tash-${hair}-${o.beard}`, 'hairColor', 1]] : []),
      ...(full ? [] : [[`brow-${who}`, 'hairColor', 1], ...(on('hair') ? [[`hair-${hair}-${o.hair}`, 'hairColor', 1]] : [])])];
  }
  /** One part in one color, with the light on the clay left in. */
  async function tint(name, hex, size) {
    const key = `${name}|${hex}|${size}`;
    if (colored.has(key)) return colored.get(key);
    const img = await pic(name), c = blank(size), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, size, size);
    if (hex) {
      const d = g.getImageData(0, 0, size, size), p = d.data, k = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)), curve = Array.from({ length: 256 }, (_, v) => [(v / 229.5) ** 1.35 * 1.1, Math.max(0, v / 255 - .72) * 70]);
      for (let i = 0; i < p.length; i += 4) if (p[i + 3]) for (let j = 0; j < 3; j++) { const [m, shine] = curve[p[i + j]]; p[i + j] = k[j] * m + shine; }
      g.putImageData(d, 0, 0);
    }
    if (colored.size > 160) colored.delete(colored.keys().next().value);
    colored.set(key, c); return c;
  }
  async function make(o, size) {
    const list = layers(o), [bg, ...parts] = await Promise.all([pic('bg'), ...list.map(([name, k]) => tint(name, k && DATA.tints[k][o[k]], size))]);
    const man = blank(size), g = man.getContext('2d');
    parts.forEach((p, i) => {
      if (list[i][2]) { // a soft shadow, only on the clay already there
        const s = blank(size), x = s.getContext('2d'); x.shadowColor = '#000'; x.shadowBlur = size * .03; x.shadowOffsetX = size * 2; x.shadowOffsetY = size * .012; x.drawImage(p, -size * 2, 0);
        g.globalCompositeOperation = 'source-atop'; g.globalAlpha = .45; g.drawImage(s, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      }
      g.drawImage(p, 0, 0);
    });
    const c = blank(size), out = c.getContext('2d'); out.drawImage(bg, 0, 0, size, size); out.drawImage(man, 0, 0); return c;
  }
  const turn = new WeakMap();
  async function draw(canvas, o) {
    const mine = (turn.get(canvas) ?? 0) + 1; turn.set(canvas, mine);
    const c = await make(o, canvas.width); if (turn.get(canvas) === mine) canvas.getContext('2d').drawImage(c, 0, 0);
  }
  window.WRLook = { make, draw, layers };
})();
