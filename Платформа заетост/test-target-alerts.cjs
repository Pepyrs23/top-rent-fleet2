const assert=require('node:assert/strict');
const D=require('./data.json'),A=require('./occupancy.js'),B=require('./alerts.js'),rules=require('../Настройки/правила.json');
const opts={...rules.occupancy_alerts,warning:rules.fleet_warning,critical:rules.fleet_critical,asOf:D.sourceAsOf,reference:'2026-10-29',horizon:42};
const targets=B.build(D,A,opts).signals.filter(s=>s.kind==='target');
assert.ok(targets.some(s=>s.ratio<s.low));assert.ok(targets.some(s=>s.ratio>s.high&&s.ratio<=1));
assert.ok(targets.some(s=>s.forecast&&s.uncertain));assert.ok(targets.every(s=>s.ratio<s.low||s.ratio>s.high));
assert.ok(B.build(D,A,{...opts,reference:'2026-10-30'}).signals.some(s=>s.kind==='target'&&s.stale));
console.log('PASS: low/high weekly alerts, forecasts with disclosed limitations, stale snapshot labels.');
