const assert=require('node:assert/strict'),B=require('./alerts.js'),A=require('./occupancy.js'),C=require('../Настройки/правила.json').occupancy_alerts;
const D={sourceAsOf:'2026-10-29',classes:['X'],capacityIso:[],physicalRentalIso:[],physicalMaintenanceIso:[],physicalPreparationIso:[],physicalReasons:[],physicalNotices:[],holidayCatalog:[],rentalCoverage:['2026-01-01','2027-12-31'],maintenanceCoverage:['2026-01-01','2027-12-31']};
for(let i=0;i<14;i++){const day=B.shift('2026-10-26',i);D.capacityIso.push([day,'Sofia','X',1]);D.physicalRentalIso.push([day,'Sofia','X',i===0?30:18]);}
const opts={...C,asOf:D.sourceAsOf,reference:D.sourceAsOf,checkMode:'current',warning:.8,critical:.95};
let r=B.build(D,A,opts);assert.ok(!r.signals.some(s=>s.kind==='quality'));assert.ok(r.signals.some(s=>s.kind==='target'));assert.ok(r.signals.every(s=>s.start==='2026-10-26'||s.start==='2026-11-02'));
D.physicalRentalIso.forEach(r=>r[3]=30);r=B.build(JSON.parse(JSON.stringify(D)),A,opts);assert.equal(r.signals.filter(s=>s.kind==='quality').length,2);
console.log('PASS: isolated high day does not trigger weekly >100; weekly totals trigger quality; ISO week boundaries.');

