const assert=require('node:assert/strict'),R=require('./rolling-targets.js'),C=require('../Настройки/правила.json').occupancy_alerts;
const dates=Array.from({length:7},(_,i)=>`2026-10-${26+i<=31?26+i:'01'}`);dates[6]='2026-11-01';
const D={classes:['X'],capacityIso:dates.map(d=>[d,'Sofia','X',1])};
function check(day,ratio){return R.calculate(D,{summarizePhysical:()=>({ratio,total:ratio*168,denominator:168,numerator:ratio*168,maintenance:0,validDays:7,reasons:[]})},C,day,'Sofia','X')[0];}
for(const day of ['2026-10-26','2026-10-27']){assert.equal(check(day,.9).deviations.length,0);assert.equal(check(day,.899).deviations.length,1);assert.equal(check(day,1).deviations.length,0);}
for(const day of ['2026-10-28','2026-10-29','2026-10-30','2026-10-31','2026-11-01']){assert.equal(check(day,.9).deviations.length,1);assert.equal(check(day,.95).deviations.length,1);assert.equal(check(day,.951).deviations.length,0);assert.equal(check(day,1).deviations.length,0);assert.equal(check(day,1.01).status,'quality');}
assert.equal(check('2026-11-02',.9).low,.9);
console.log('PASS: Mon/Tue 90%, Wed/Sun exclusive 95%, 100% accepted, >100 quality, weekly reset.');
