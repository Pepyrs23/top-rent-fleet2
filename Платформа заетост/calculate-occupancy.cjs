const fs=require('node:fs'),path=require('node:path');
const {monthWeeks,summarizePhysical}=require('./occupancy.js');
const d=JSON.parse(fs.readFileSync(path.join(__dirname,'data.json'),'utf8'));
const cap=new Map(d.capacityIso.map(r=>[JSON.stringify(r.slice(0,3)),r[3]]));
const cities=['Sofia','Plovdiv','Varna','Burgas','Ruse'];
const header=['От','До','Локация','ACRISS','Дни с данни','Дни общо','Наем ч.','Подготовка ч.','Поддръжка ч.','Общо недостъпни ч.','Капацитет ч.','Изчислена заетост %','Сигнали'];
const daily=[],weekly=[],seen=new Set();
const row=(days,c,k)=>{const s=summarizePhysical(days,c,k,cap,d);return [days[0],days.at(-1),c,k,s.validDays??(s.ratio!==null?1:0),days.length,s.numerator,s.preparation,s.maintenance,s.total,s.denominator,s.ratio===null?'':Math.round(s.ratio*100000)/1000,[...s.reasons,...s.notices].join('; ')];};
for(const month of d.reservationMonths)for(const w of monthWeeks(month)){
  if(seen.has(w.dates[0]))continue;seen.add(w.dates[0]);
  for(const c of cities)for(const k of d.classes){weekly.push(row(w.dates,c,k));for(const day of w.dates)if(day>=d.rentalCoverage[0]&&day<=d.rentalCoverage[1])daily.push(row([day],c,k));}
}
for(const [name,rows] of [['Заетост-по-дни.csv',daily],['Заетост-по-седмици.csv',weekly]]){
  const csv=[header,...rows].map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n');
  fs.writeFileSync(path.join(__dirname,name),'\ufeff'+csv);
}
console.log(JSON.stringify({daily:daily.length,weekly:weekly.length,weeklyWithPercent:weekly.filter(r=>r[11]!=='').length}));
