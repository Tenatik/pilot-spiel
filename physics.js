// Flugphysik und Regeln. Einheiten: Meter, Sekunden, Radiant. x = Osten, y = Norden.
const D = Math.PI / 180;

// Zahlen zum Ausprobieren
const PLANE = { mass: 65000, wing: 122, thrust: 340000, stall: 15 * D };
const WARP = 12;
// Arcade-Tempo: so viel schneller als echt läuft das Spiel, kurz vor dem Boden etwas langsamer
const PACE = 2.2, LANDING_PACE = 1.5;

function airport(name, lat, lon, course) {
  return {
    name,
    x: (lon - 11.786) * 111320 * Math.cos(49 * D),
    y: (lat - 48.354) * 111320,
    course: course * D,
    length: 4000,
    width: 60
  };
}
const MUC = airport('München', 48.354, 11.786, 260);
const FRA = airport('Frankfurt', 50.033, 8.570, 250);

// Position relativ zur Landebahn: along = vom Bahnanfang, side = seitlich (rechts positiv)
function onRunway(a, x, y) {
  const dx = x - a.x, dy = y - a.y, s = Math.sin(a.course), c = Math.cos(a.course);
  return { along: dx * s + dy * c, side: dx * c - dy * s };
}
function pointAt(a, along, side = 0) {
  const s = Math.sin(a.course), c = Math.cos(a.course);
  return { x: a.x + along * s + side * c, y: a.y + along * c - side * s };
}
const ROUTE = [pointAt(MUC, 0), pointAt(MUC, 9000), pointAt(FRA, -22000), pointAt(FRA, 0)];

// Pseudozufall 0..1: dieselbe Stelle sieht immer gleich aus
function hash(i, j) {
  const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

const HILL_CELL = 5000;
function hillsNear(x, y, range) {
  const hills = [], cx = Math.floor(x / HILL_CELL), cy = Math.floor(y / HILL_CELL), n = Math.ceil(range / HILL_CELL);
  for (let i = cx - n; i <= cx + n; i++) for (let j = cy - n; j <= cy + n; j++) {
    if (hash(i + 31, j - 17) > .16) continue;
    const h = {
      x: (i + .5) * HILL_CELL, y: (j + .5) * HILL_CELL,
      radius: 1000 + 1200 * hash(i, j + 5), height: 120 + 280 * hash(i + 5, j)
    };
    // nicht in der Nähe der Flughäfen
    if ([MUC, FRA].every(a => Math.hypot(h.x - a.x, h.y - a.y) > 14000)) hills.push(h);
  }
  return hills;
}
const hitsHill = s => hillsNear(s.x, s.y, HILL_CELL)
  .some(h => s.h < h.height * (1 - Math.hypot(s.x - h.x, s.y - h.y) / h.radius));

function newFlight() {
  const p = pointAt(MUC, 100);
  return {
    x: p.x, y: p.y, h: 0, v: 0, gamma: 0, theta: 0, phi: 0, psi: MUC.course,
    throttle: 0, gear: true, flaps: 1, brake: false,
    ground: true, flown: false, stall: false, odo: 0, warp: false,
    damage: [], result: null
  };
}

// Nächste Stelle auf der Route: wie viele Meter vom Start der Route entfernt
function progress(x, y) {
  let best = Infinity, result = 0, before = 0;
  for (let i = 1; i < ROUTE.length; i++) {
    const a = ROUTE[i - 1], dx = ROUTE[i].x - a.x, dy = ROUTE[i].y - a.y, len = Math.hypot(dx, dy);
    // die letzte Strecke geht über die Landebahn weiter
    const end = i === ROUTE.length - 1 ? 1 + 3000 / len : 1;
    const t = Math.max(0, Math.min(end, ((x - a.x) * dx + (y - a.y) * dy) / (len * len)));
    const dist = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
    if (dist < best) { best = dist; result = before + t * len; }
    before += len;
  }
  return result;
}
function routePoint(d) {
  for (let i = 1; i < ROUTE.length; i++) {
    const a = ROUTE[i - 1], b = ROUTE[i], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= len || i === ROUTE.length - 1) return { x: a.x + (b.x - a.x) * d / len, y: a.y + (b.y - a.y) * d / len };
    d -= len;
  }
}
const ROUTE_LENGTH = ROUTE.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - ROUTE[i].x, p.y - ROUTE[i].y), 0);
// Steigflug 6°, Reiseflug 3000 m, Sinkflug 3° bis zum Aufsetzpunkt
const routeHeight = d => Math.max(0, Math.min(3000, (d - 2000) * Math.tan(6 * D), (ROUTE_LENGTH + 400 - d) * Math.tan(3 * D)));

// Flugweg ab der aktuellen Position als Liste von Punkten {x, y, z}
function guide(s, spacing = 250, count = 36) {
  const missed = !s.ground && onRunway(FRA, s.x, s.y);
  const goAround = missed && missed.along > 1500 && missed.along < 15000 && Math.abs(missed.side) < 3000;
  const radius = s.ground ? 300 : Math.max(600, s.v * s.v / (9.81 * Math.tan(25 * D)));
  let x = s.x, y = s.y, z = s.h, psi = s.psi;
  const points = [];
  const height = () => goAround ? 800 : routeHeight(progress(x, y));
  let before = height();
  for (let i = 0; i < count; i++) {
    const d = progress(x, y);
    // durchstarten: zurück zum Anflugpunkt
    const target = goAround ? ROUTE[2] : routePoint(d + 2500);
    const turn = Math.atan2(Math.sin(Math.atan2(target.x - x, target.y - y) - psi), Math.cos(Math.atan2(target.x - x, target.y - y) - psi));
    psi += Math.max(-spacing / radius, Math.min(spacing / radius, turn));
    x += spacing * Math.sin(psi);
    y += spacing * Math.cos(psi);
    // dem Höhenprofil folgen und Abweichungen allmählich ausgleichen
    const want = height(), change = want - before + (before - z) * spacing / 700;
    before = want;
    z += Math.max(-spacing * Math.tan(5 * D), Math.min(spacing * Math.tan(7 * D), change));
    points.push({ x, y, z: Math.max(0, z), psi });
  }
  return points;
}

function zone(s) {
  for (const a of [MUC, FRA]) {
    const r = onRunway(a, s.x, s.y);
    if (r.along > -400 && r.along < a.length + 400 && Math.abs(r.side) < 350) {
      const paved = r.along >= -30 && r.along <= a.length && Math.abs(r.side) <= a.width / 2;
      return { a, paved, ...r };
    }
  }
  return null;
}

function damage(s, text) {
  if (!s.damage.includes(text)) s.damage.push(text);
}

function end(s, type, text) {
  s.result = { type, text };
  s.v = 0;
}

function touchdown(s) {
  const sink = -s.v * Math.sin(s.gamma), z = zone(s);
  if (!s.gear) return end(s, 'unfall', 'Ohne Fahrwerk gelandet!');
  if (!z) return end(s, 'unfall', 'Abseits vom Flughafen auf den Boden geprallt.');
  if (sink > 9) return end(s, 'unfall', 'Viel zu hart aufgeschlagen.');
  if (Math.abs(s.phi) > 20 * D) return end(s, 'unfall', 'Mit dem Flügel den Boden berührt.');
  if (s.theta < -3 * D) return end(s, 'unfall', 'Mit der Nase zuerst aufgeschlagen.');
  if (sink > 5) damage(s, 'Zu hart aufgesetzt');
  if (!z.paved) damage(s, 'Neben der Landebahn aufgesetzt');
  s.sink = sink;
}

// input: { x: -1..1 (rechts positiv), y: -1..1 (ziehen positiv) }
// real = echte Sekunden, damit der Zeitraffer die Steuerung nicht beschleunigt
function steer(s, input, real) {
  if (s.ground) {
    const grip = Math.min(s.v / 8, 1) * Math.min(1, 25 / Math.max(s.v, 1));
    s.psi += input.x * 18 * D * grip * real;
    s.theta += input.y * 9 * D * real * Math.min(1, s.v / 50);
    if (input.y <= 0.05) s.theta -= 4 * D * real;
    s.theta = Math.max(0, Math.min(13 * D, s.theta));
    s.phi = 0;
  } else {
    s.phi = Math.max(-45 * D, Math.min(45 * D, s.phi + input.x * 40 * D * real));
    // losgelassen richtet sich das Flugzeug wieder gerade
    if (Math.abs(input.x) < .1) s.phi -= Math.sign(s.phi) * Math.min(Math.abs(s.phi), 30 * D * real);
    s.theta = Math.max(-20 * D, Math.min(25 * D, s.theta + input.y * 9 * D * real));
  }
}

function physics(s, dt) {
  const g = 9.81, { mass, wing, stall } = PLANE;
  const rho = 1.225 * Math.exp(-s.h / 8500);
  const alpha = s.theta - s.gamma;
  let cl = 0.2 + [0, 0.3, 0.8][s.flaps] + 5.5 * alpha;
  s.stall = !s.ground && alpha > stall;
  if (s.stall) cl *= Math.max(0.35, 1 - (alpha - stall) * 5);
  cl = Math.max(-1, cl);
  const cd = 0.022 + 0.045 * cl * cl + (s.gear ? 0.02 : 0) + [0, 0.012, 0.055][s.flaps]
    + (s.stall ? 0.12 : 0) + Math.pow(Math.max(0, s.v - 230) / 100, 2) * 0.1;
  const q = 0.5 * rho * s.v * s.v * wing;
  const lift = q * cl, drag = q * cd;
  const thrust = s.throttle * PLANE.thrust * Math.pow(rho / 1.225, 0.5);

  if (s.ground) {
    const load = Math.max(0, mass * g - lift - thrust * Math.sin(s.theta));
    const friction = load * (s.brake ? 0.35 : 0.02);
    s.v = Math.max(0, s.v + (thrust - drag - friction) / mass * dt);
    s.gamma = 0;
    if (load === 0 && s.v > 50) { s.ground = false; s.flown = true; s.h = 0.1; }
  } else {
    const v = Math.max(s.v, 30);
    s.v = Math.max(20, s.v + ((thrust * Math.cos(alpha) - drag) / mass - g * Math.sin(s.gamma)) * dt);
    s.gamma += ((lift * Math.cos(s.phi) + thrust * Math.sin(alpha)) / (mass * v) - g * Math.cos(s.gamma) / v) * dt;
    s.gamma = Math.max(-1.2, Math.min(1.2, s.gamma));
    s.psi += g * Math.tan(s.phi) / v * dt;
    if (s.stall) s.theta -= 3 * D * dt;
  }

  const flat = s.v * Math.cos(s.gamma) * dt;
  s.x += flat * Math.sin(s.psi);
  s.y += flat * Math.cos(s.psi);

  if (!s.ground) {
    s.h += s.v * Math.sin(s.gamma) * dt;
    if (hitsHill(s)) return end(s, 'unfall', 'Gegen einen Hügel geflogen.');
    if (s.h <= 0) {
      s.h = 0;
      touchdown(s);
      s.ground = true;
      s.gamma = 0;
      s.phi = 0;
      s.theta = Math.max(0, s.theta);
    }
    return;
  }

  const z = zone(s);
  if (!z) return end(s, 'schaden', 'Über das Flughafengelände hinausgerollt.');
  if (!z.paved && s.v > 2) damage(s, 'Neben die Landebahn gerollt');
  if (s.flown && s.v < 1) {
    if (z.a !== FRA) end(s, s.damage.length ? 'schaden' : 'zurueck', 'Wieder in München gelandet.');
    else end(s, s.damage.length ? 'schaden' : 'ok', 'Willkommen in Frankfurt!');
  }
}

function step(s, input, real) {
  if (s.result) return;
  const far = [MUC, FRA].every(a => Math.hypot(s.x - a.x, s.y - a.y) > 12000);
  // nach dem Anflugpunkt Richtung Frankfurt bleibt der Zeitraffer aus
  const approach = Math.hypot(s.x - FRA.x, s.y - FRA.y) < 23000;
  s.warp = !s.ground && far && !approach && s.h > 1000 && !s.stall
    && Math.abs(s.phi) < 10 * D && Math.abs(s.gamma) < 8 * D;
  steer(s, input, real);
  const landing = !s.ground && s.h < 150 && s.gamma < 0;
  let left = real * (s.warp ? WARP : landing ? LANDING_PACE : PACE);
  while (left > 0 && !s.result) {
    const dt = Math.min(left, 0.02);
    physics(s, dt);
    s.odo += s.v * dt;
    left -= dt;
  }
}

if (typeof module !== 'undefined') module.exports = { D, MUC, FRA, ROUTE, newFlight, step, onRunway, pointAt, guide };
