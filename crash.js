// Absturz von außen: Das Flugzeug schlägt auf und explodiert.
const IMPACT = 0.8; // Sekunden bis zum Aufschlag

function screenPoint(x, y, z) {
  const p = camera(x, y, z);
  return p[2] > 2 ? { x: W / 2 + p[0] / p[2] * F, y: H / 2 - p[1] / p[2] * F, scale: F / p[2] } : null;
}

function ball(x, y, z, radius, color) {
  const p = screenPoint(x, y, z);
  if (!p) return;
  g.beginPath();
  g.arc(p.x, p.y, Math.max(0, radius * p.scale), 0, 2 * Math.PI);
  g.fillStyle = color;
  g.fill();
}

// Flugzeug: u = nach vorne, v = nach rechts, w = nach oben
function drawPlane(x, y, z, psi, pitch) {
  const at = (u, v, w) => ({
    x: x + u * Math.sin(psi) + v * Math.cos(psi),
    y: y + u * Math.cos(psi) - v * Math.sin(psi),
    z: z + w + u * Math.sin(pitch)
  });
  const shape = (color, points) => poly(points.map(p => at(...p)), color);
  shape('#b9c2cc', [[4, -2, 3], [-3, -18, 3], [-7, -18, 3], [-5, -2, 3]]);
  shape('#e9edf2', [[19, 0, 3.5], [15, 0, 6], [-13, 0, 6], [-19, 0, 5], [-13, 0, 2], [15, 0, 2]]);
  shape('#2b62b0', [[15, 0, 4.6], [-13, 0, 4.6], [-13, 0, 4], [15, 0, 4]]);
  shape('#2b62b0', [[-11, 0, 6], [-17, 0, 14], [-20, 0, 14], [-18, 0, 5]]);
  shape('#d5dbe2', [[4, 2, 3], [-3, 18, 2], [-7, 18, 2], [-5, 2, 3]]);
  shape('#d5dbe2', [[-14, 0, 5], [-19, 7, 5], [-21, 7, 5], [-18, 0, 5]]);
}

function drawCrash(crash) {
  const { x, y, z, psi, t } = crash;
  const pilot = s, look = psi - 70 * D, dist = 90, eye = z + 30;
  // Kamera kurz an einen Standort neben der Absturzstelle setzen
  s = { ...pilot, x: x - dist * Math.sin(look), y: y - dist * Math.cos(look), h: eye - 4, psi: look,
    theta: Math.atan2(z + 8 - eye, dist), phi: 0 };
  drawView(true);

  const boom = t - IMPACT;
  if (boom < 0) {
    drawPlane(x + boom * 60 * Math.sin(psi), y + boom * 60 * Math.cos(psi), z - boom * 30, psi, -18 * D);
  } else {
    // Rauch
    for (let i = 0; i < 14; i++) {
      const age = (boom * .5 + hash(i, 1)) % 1;
      if (boom < .3 + hash(i, 2)) continue;
      ball(x + (hash(i, 3) - .5) * 16, y + (hash(i, 4) - .5) * 16, z + 5 + age * 45, 4 + age * 9,
        `rgba(45,45,48,${.8 * (1 - age)})`);
    }
    // Trümmer fliegen im Bogen und bleiben liegen
    for (let i = 0; i < 30; i++) {
      const w = hash(i, 5) * 2 * Math.PI, speed = 6 + 22 * hash(i, 6), up = 10 + 25 * hash(i, 7);
      const air = Math.min(boom, up / 4.9);
      ball(x + Math.cos(w) * speed * air, y + Math.sin(w) * speed * air, z + up * air - 4.9 * air * air + .5,
        .5 + hash(i, 8), ['#e9edf2', '#2b62b0', '#33363b'][i % 3]);
    }
    // Feuerball
    const grow = Math.min(1, boom * 3), fade = Math.max(.35, 1 - boom / 3);
    for (let i = 0; i < 16; i++) {
      const flicker = 1 + .15 * Math.sin(boom * 20 + i);
      ball(x + (hash(i, 9) - .5) * 26 * grow, y + (hash(i, 10) - .5) * 26 * grow, z + 2 + hash(i, 11) * 18 * grow,
        (3 + 7 * hash(i, 12)) * grow * fade * flicker, ['#ff3b12', '#ff8a12', '#ffd23f'][i % 3]);
    }
    if (boom < .25) {
      g.fillStyle = `rgba(255,240,200,${1 - boom * 4})`;
      g.fillRect(0, 0, W, H);
    }
  }
  s = pilot;
}
