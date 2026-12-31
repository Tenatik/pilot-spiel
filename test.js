// Test-Autopilot: fliegt einmal München → Frankfurt und prüft, dass das Spiel schaffbar ist. Start: node test.js
const { D, MUC, FRA, ROUTE, newFlight, step, onRunway } = require('./physics.js');
const s = newFlight(), dt = 1 / 60;
const clamp = v => Math.max(-1, Math.min(1, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let t = 0, leg = 1, touch;
s.throttle = 1;
while (!s.result && t < 1500) {
  const r = onRunway(FRA, s.x, s.y);
  if (leg < 3 && Math.hypot(ROUTE[leg].x - s.x, ROUTE[leg].y - s.y) < 4000) leg++;
  let course = Math.atan2(ROUTE[leg].x - s.x, ROUTE[leg].y - s.y), gamma = 0, speed = 200;
  if (leg === 1) course = MUC.course;
  if (leg === 3) course = FRA.course - clamp(r.side / 1200) * 30 * D;
  const toGo = 400 - r.along;
  let alt = 3000;
  if (leg >= 2 && Math.hypot(FRA.x - s.x, FRA.y - s.y) < 60000) { alt = Math.min(3000, Math.max(0, toGo * Math.tan(3 * D))); speed = leg === 3 ? 80 : 110; }
  gamma = Math.max(-5 * D, Math.min(7 * D, (alt - s.h) / 2000));
  if (leg === 3) gamma = -3 * D + Math.max(-2 * D, Math.min(3 * D, (alt - s.h) / 600));
  if (leg === 3 && s.h < 15) gamma = -0.8 * D;
  if (!s.ground) {
    s.throttle = Math.max(0, Math.min(1, s.throttle + (speed - s.v) * 0.002));
    if (leg === 3 && s.h < 8) s.throttle = 0;
    if (s.h > 100 && leg < 3) s.gear = false;
    if (s.v > 110 && leg < 3) s.flaps = 0;
    if (speed < 130 && s.v < 125) { s.flaps = 2; s.gear = true; }
  }
  const phi = Math.max(-25 * D, Math.min(25 * D, wrap(course - s.psi) * 1.5));
  const input = s.ground
    ? { x: clamp(wrap((s.flown ? FRA : MUC).course - s.psi) * 5), y: !s.flown && s.v > 75 ? 1 : 0 }
    : { x: clamp((phi - s.phi) * 8), y: clamp((gamma - s.gamma) * 25 + (s.stall ? -1 : 0)) };
  if (s.ground && s.flown) { s.throttle = 0; s.brake = true; touch = touch || t; }
  step(s, input, dt);
  t += dt;
}
console.log(s.result, s.damage, `Dauer ${(t / 60).toFixed(1)} min, Aufsetzen ${s.sink?.toFixed(1)} m/s`);
process.exit(s.result?.type === 'ok' ? 0 : 1);
