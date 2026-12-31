// Landschaft: Hügel, Wälder, Dörfer und Städte. Gezeichnet wird von hinten nach vorne.
function city(name, lat, lon, radius, towers = 0) {
  return { name, radius, towers, x: (lon - 11.786) * 111320 * Math.cos(49 * D), y: (lat - 48.354) * 111320 };
}
const CITIES = [
  city('München', 48.137, 11.575, 5000, 3),
  city('Augsburg', 48.370, 10.898, 2500),
  city('Ingolstadt', 48.766, 11.425, 2000),
  city('Nürnberg', 49.453, 11.077, 3500, 2),
  city('Würzburg', 49.794, 9.951, 2200),
  city('Aschaffenburg', 49.975, 9.150, 1800),
  city('Frankfurt', 50.111, 8.682, 3500, 16)
];

// rund um die Landebahnen bleibt alles frei
function clearOfRunways(x, y) {
  return [MUC, FRA].every(a => {
    const r = onRunway(a, x, y);
    return Math.abs(r.side) > 1000 || r.along < -3000 || r.along > a.length + 3000;
  });
}

function tree(x, y, size) {
  const rx = Math.cos(s.psi) * size * .4, ry = -Math.sin(s.psi) * size * .4;
  poly([{ x: x - rx, y: y - ry }, { x: x + rx, y: y + ry }, { x, y, z: size }], '#1f4a22');
}

function block(x, y, w, height, wall, roof, pointed) {
  const c = [[-w, -w], [w, -w], [w, w], [-w, w]].map(([a, b]) => ({ x: x + a, y: y + b }));
  const up = p => ({ x: p.x, y: p.y, z: height });
  const sides = c.map((a, i) => [a, c[(i + 1) % 4], i]);
  const dist = ([a, b]) => Math.hypot((a.x + b.x) / 2 - s.x, (a.y + b.y) / 2 - s.y);
  sides.sort((a, b) => dist(b) - dist(a));
  for (const [a, b, i] of sides.slice(2)) poly([a, b, up(b), up(a)], wall[i % 2]);
  if (pointed) for (const [a, b] of sides) poly([up(a), up(b), { x, y, z: height + w }], roof);
  else poly(c.map(up), roof);
}

function disc(x, y, radius, color) {
  poly(Array.from({ length: 9 }, (_, i) => {
    const w = i / 9 * 2 * Math.PI, r = radius * (.8 + .2 * hash(i, Math.round(x)));
    return { x: x + Math.cos(w) * r, y: y + Math.sin(w) * r };
  }), color);
}

function drawHill(h) {
  const n = 10, top = { x: h.x, y: h.y, z: h.height };
  const rim = Array.from({ length: n }, (_, i) =>
    ({ x: h.x + Math.cos(i / n * 2 * Math.PI) * h.radius, y: h.y + Math.sin(i / n * 2 * Math.PI) * h.radius }));
  rim.map((a, i) => ({ a, b: rim[(i + 1) % n], i }))
    .sort((p, q) => Math.hypot(q.a.x - s.x, q.a.y - s.y) - Math.hypot(p.a.x - s.x, p.a.y - s.y))
    .forEach(({ a, b, i }) => poly([a, b, top], ['#4a6b33', '#55783a', '#628641', '#55783a', '#466530'][i % 5]));
}

function drawScenery() {
  const items = [];
  const range = s.h < 2000 ? 10000 : 20000;
  const add = (x, y, draw) => {
    const dist = Math.hypot(x - s.x, y - s.y);
    const ahead = (x - s.x) * Math.sin(s.psi) + (y - s.y) * Math.cos(s.psi);
    if (ahead > -2000) items.push({ dist, draw: () => draw(dist) });
  };

  const cell = 1400, cx = Math.floor(s.x / cell), cy = Math.floor(s.y / cell), n = Math.ceil(range / cell);
  for (let i = cx - n; i <= cx + n; i++) for (let j = cy - n; j <= cy + n; j++) {
    const kind = hash(i, j), x = (i + .5) * cell, y = (j + .5) * cell;
    if (kind > .34 || Math.hypot(x - s.x, y - s.y) > range || !clearOfRunways(x, y)
      || CITIES.some(c => Math.hypot(x - c.x, y - c.y) < c.radius + 500)) continue;
    if (kind < .24) add(x, y, dist => {
      disc(x, y, 650, '#2c5428');
      if (dist < 3000 && s.h < 900)
        for (let k = 0; k < 25; k++) tree(x + (hash(i + k, j) - .5) * 900, y + (hash(i, j + k) - .5) * 900, 22 + 14 * hash(k, i));
    });
    else add(x, y, dist => {
      if (dist > 4000 || s.h > 1500) return disc(x, y, 300, '#b08a6a');
      for (let k = 0; k < 9; k++)
        block(x + (k % 3 - 1) * 90 + 40 * hash(i, k), y + (Math.floor(k / 3) - 1) * 90 + 40 * hash(k, j),
          14, 14, ['#e8dfc8', '#c4baa2'], '#a8452f', true);
      block(x + 180, y, 11, 50, ['#ddd6c4', '#b5ad99'], '#5a3a30', true);
    });
  }

  for (const c of CITIES) {
    if (Math.hypot(c.x - s.x, c.y - s.y) > range + c.radius + 10000) continue;
    add(c.x, c.y, dist => {
      disc(c.x, c.y, c.radius, '#8d8a85');
      if (dist > c.radius + 9000) return;
      const houses = [];
      for (let k = 0; k < 90 + c.towers; k++) {
        const tower = k >= 90, w = hash(k, c.radius) * 2 * Math.PI;
        const r = Math.sqrt(hash(c.radius, k)) * c.radius * (tower ? .25 : .85);
        const x = c.x + Math.cos(w) * r, y = c.y + Math.sin(w) * r;
        if (clearOfRunways(x, y)) houses.push({ x, y, tower, k, d: Math.hypot(x - s.x, y - s.y) });
      }
      houses.sort((a, b) => b.d - a.d).forEach(({ x, y, tower, k }) => {
        if (tower) block(x, y, 30, 100 + 150 * hash(k, 3), ['#9fc3da', '#6f93ad'], '#cfe3ee');
        else block(x, y, 45, 25 + 30 * hash(k, 5), ['#d8d2c6', '#a8a298'], k % 3 ? '#9a4a38' : '#6c6f74');
      });
    });
  }

  // Wolken
  const sky = 1800, sx = Math.floor(s.x / sky), sy = Math.floor(s.y / sky);
  for (let i = sx - 4; i <= sx + 4; i++) for (let j = sy - 4; j <= sy + 4; j++) {
    if (hash(i + 77, j + 13) > .35) continue;
    const x = (i + hash(i, j + 41)) * sky, y = (j + hash(i + 41, j)) * sky, z = 500 + 2900 * hash(j, i + 9);
    add(x, y, dist => {
      if (dist < 40) return;
      for (let k = 0; k < 6; k++)
        ball(x + (k - 2.5) * 60, y + (hash(i, k) - .5) * 150, z + hash(k, j) * 40, 60 + 40 * hash(i + k, j), 'rgba(255,255,255,.45)');
    });
  }

  // Pfosten am Rand der Startbahnen
  for (const a of [MUC, FRA]) for (let d = 0; d <= a.length; d += 60) for (const side of [-38, 38]) {
    const p = pointAt(a, d, side);
    if (Math.hypot(p.x - s.x, p.y - s.y) < 1500) add(p.x, p.y, () => block(p.x, p.y, .5, 3, ['#fff', '#ccc'], '#ff8a12'));
  }

  for (const h of hillsNear(s.x, s.y, range + 4000)) add(h.x, h.y, () => drawHill(h));

  items.sort((a, b) => b.dist - a.dist).forEach(i => i.draw());
}
