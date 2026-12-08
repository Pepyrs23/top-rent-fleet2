(function(root){
 'use strict';
 const shift=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 const monday=s=>shift(s,-((new Date(s+'T00:00:00Z').getUTCDay()+6)%7));
 function windowFor(reference,mode='current'){
  const base=monday(reference),monthEnd=n=>{const d=new Date(reference+'T00:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,end));return d.toISOString().slice(0,10);};
  return mode==='extended'?{start:shift(base,14),end:shift(base,42)}:mode==='sixMonths'?{start:shift(base,14),end:monthEnd(6)}:mode==='year'?{start:shift(base,14),end:monthEnd(12)}:{start:base,end:shift(base,14)};
 }
 function calculate(D,A,C,reference,city='',cls=''){
  const cap=new Map(D.capacityIso.map(r=>[JSON.stringify(r.slice(0,3)),r[3]]));
  const cities=city?[city]:['Sofia','Plovdiv','Varna','Burgas','Ruse'],classes=cls?[cls]:D.classes;
  const window=C.checkMode?windowFor(reference,C.checkMode):null;
  const plans=Array.from({length:window?Math.ceil((Date.parse(window.end)-Date.parse(monday(reference)))/604800000):C.weeklyTargets.length},(_,i)=>C.weeklyTargets[i]||C.longTermTarget);
  const boundary=new Date(reference+'T00:00:00Z');boundary.setUTCMonth(boundary.getUTCMonth()+(C.toleranceFirstMonths||3));
  return plans.map((pair,i)=>{
   if(!pair)return null;let [low,high]=pair;
   const weekStart=shift(monday(reference),i*7);
   if(window&&(weekStart<window.start||weekStart>=window.end))return null;
   const tolerance=i<2?0:(weekStart<boundary.toISOString().slice(0,10)?(C.toleranceNear||0):(C.toleranceFar||0));
   const baseLow=low,baseHigh=high;low=Math.max(0,low-tolerance);high=Math.min(1,high+tolerance);
   const weekday=(new Date(reference+'T00:00:00Z').getUTCDay()+6)%7;
   const currentRule=i===0&&C.currentWeek;
   const lowInclusive=!!(currentRule&&weekday>=currentRule.earlyDays&&currentRule.lateMinimumExclusive);
   if(currentRule){low=weekday<currentRule.earlyDays?currentRule.earlyMinimum:currentRule.lateMinimum;high=currentRule.maximum;}
   const isLow=r=>lowInclusive?r<=low+1e-9:r<low-1e-9;
   const start=shift(monday(reference),i*7),dates=Array.from({length:7},(_,j)=>shift(start,j));
   let total=0,capacity=0,rental=0,maintenance=0,complete=true,uncertain=false,count=0;const deviations=[];
   for(const c of cities)for(const k of classes){
    // Absent classes do not become zero occupancy or zero capacity.
    const s=A.summarizePhysical(dates,c,k,cap,D);
    if(!dates.some(d=>cap.has(JSON.stringify([d,c,k])))){complete=false;continue;}
    count++;total+=s.total||0;capacity+=s.denominator||0;rental+=s.numerator||0;maintenance+=s.maintenance||0;
    if(s.validDays!==7)complete=false;
    uncertain ||= !!s.reasons.length;
    if(s.validDays===7&&s.ratio!==null&&(isLow(s.ratio)||s.ratio>high+1e-9))deviations.push({city:c,cls:k,ratio:s.ratio,total:s.total,capacity:s.denominator,uncertain:!!s.reasons.length});
   }
   const ratio=capacity?total/capacity:null;
   const status=!complete||!count?'missing':uncertain||ratio>1?'quality':isLow(ratio)?'low':ratio>high+1e-9?'high':'onTarget';
   return {start,end:dates[6],low,high,lowInclusive,baseLow:currentRule?low:baseLow,baseHigh:currentRule?high:baseHigh,tolerance,ratio,total,capacity,rental,maintenance,status,deviations,complete};
  }).filter(Boolean);
 }
 const api={calculate,monday,windowFor};if(typeof module!=='undefined')module.exports=api;
 root.FLEET_ROLLING_TARGETS=api;
})(typeof window==='undefined'?globalThis:window);
