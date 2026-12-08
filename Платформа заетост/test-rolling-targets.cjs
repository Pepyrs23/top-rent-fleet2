const assert=require('node:assert/strict'),{calculate,monday}=require('./rolling-targets.js'),A=require('./occupancy.js');
assert.equal(monday('2026-10-28'),'2026-10-26');assert.equal(monday('2026-11-02'),'2026-11-02');assert.equal(monday('2027-01-01'),'2026-12-28');
const C={weeklyTargets:[[.8,.9],[.7,.8],[.6,.7],[.4,.6],[.2,.4],[.1,.2]]};
const dates=['2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30','2026-10-31','2026-11-01'];
const D={classes:['X'],capacityIso:dates.map(d=>[d,'Sofia','X',10]),physicalRentalIso:dates.map(d=>[d,'Sofia','X',204]),physicalMaintenanceIso:[],physicalPreparationIso:[],physicalReasons:[],physicalNotices:[],rentalCoverage:['2026-01-01','2027-12-31'],maintenanceCoverage:['2026-01-01','2027-12-31']};
let r=calculate(D,A,C,'2026-10-28','Sofia','X');assert.equal(r.length,6);assert.equal(r[0].status,'onTarget');assert.equal(r[0].ratio,.85);assert.equal(r[1].status,'missing');assert.equal(r[5].low,.1);
D.capacityIso.pop();assert.equal(calculate(D,A,C,'2026-10-28','Sofia','X')[0].status,'missing');
assert.equal(calculate(D,A,C,'2026-11-02','Sofia','X')[0].low,.8);
console.log('PASS: Monday rollover, year boundary, six targets, weighted occupancy and incomplete weeks.');
