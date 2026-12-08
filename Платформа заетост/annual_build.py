"""Annual read-only adapter, aggregated output with no personal data."""
from pathlib import Path
import csv,json,re,hashlib,collections,datetime as dt
import openpyxl
from physical import resolve_imports,utc,portions
from physical_build import build_physical
from project_capacity import project_capacity
from preparation import preparation_days,merge_continuations
ROOT=Path(__file__).resolve().parent.parent;OUT=Path(__file__).resolve().parent
CFG=json.loads((ROOT/'Настройки/правила.json').read_text(encoding='utf-8-sig'));ALLOWED=set(CFG['class_order'])
START=dt.datetime(2025,1,1);STOP=dt.datetime(2027,1,1);ASOF='2026-10-29'
issues=collections.Counter();sources=[];manifest=[]
def date(v):
    if isinstance(v,dt.datetime):return v.replace(tzinfo=None)
    for f in ('%d.%m.%Y %H:%M','%d.%m.%Y %H:%M:%S','%d.%m.%Y','%Y-%m-%d %H:%M:%S'):
        try:return dt.datetime.strptime(str(v),f)
        except ValueError:pass
    raise ValueError('Invalid date')
def city(v):return str(v or 'Неуточнена локация').split(' - ')[0].strip()
def code(v):
    m=re.search(r'(L_)?[A-Z]{4}_\d+',str(v));return m.group() if m else 'Неуточнен клас'
def rows(p):
    w=openpyxl.load_workbook(p,read_only=True,data_only=True)
    try:
        it=w.active.iter_rows(values_only=True);h=next(it)
        for r in it:
            if len(r)>1 and r[1] is not None:yield h,r
    finally:w.close()
def source(p,kind,count,**kw):
    name=str(p.relative_to(ROOT));sources.append(name)
    manifest.append(dict(file=name,kind=kind,rows=count,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),**kw))
def packed(m):return [[*k,round(v,6)] for k,v in sorted(m.items())]
def build():
    global STOP
    groups=collections.defaultdict(list);months_seen=set()
    for year in (2025,2026):
        for p in sorted((ROOT/f'Входни файлове/Резервации {year}').glob('*.xlsx')):
            if p.name.startswith('~$'):continue
            count=0;months=set()
            for h,r in rows(p):
                count+=1
                if h[1]!='Рез. №' or h[16]!='Вкарана на':raise ValueError('Unknown schema: '+p.name)
                if len(h)==33 and any(r[i]!=r[i+16] for i in [1,2,3,4,5,6,7,8,9,11,12,14,16]):raise ValueError('Unequal parallel columns: '+p.name)
                try:a,b=date(r[3]),date(r[4])
                except ValueError:issues['Невалидни дати на резервации']+=1;continue
                if b<=a:issues['Неположителни интервали на резервации']+=1;continue
                months.add(a.strftime('%Y-%m'))
                try:created=date(r[16])
                except ValueError:created=None;issues['Липсва дата на създаване']+=1
                if created and created>a:created=None;issues['Създаване след началото — неизвестна предварителност']+=1
                key=(hashlib.sha256(str(r[1]).strip().encode()).hexdigest(),str(r[2]),city(r[5]),code(r[12]))
                groups[key].append(dict(a=a,b=b,origin=city(r[5]),dest=city(r[6]),cls=code(r[12]),actual=code(r[2]),vehicle=str(r[2]),status=str(r[14]),created=created))
            if months_seen&months:raise ValueError('Multiple active monthly exports: '+p.name)
            months_seen.update(months);source(p,'reservations',count,months=sorted(months));print('Reservations:',p.name,count,flush=True)
    years=sorted({int(m[:4]) for m in months_seen})
    STOP=dt.datetime(max(years)+1,1,1)
    groups,quarantine,duplicates=resolve_imports(groups)
    issues['Повторни еднакви записи — премахнати']=duplicates;issues['Застъпващи се противоречиви записи — изключени']=len(quarantine)
    segments=[r for items in groups.values() for r in items];rentals=[]
    for items in groups.values():
        merged=merge_continuations(items);issues['Обединени непрекъснати сегменти']=issues.get('Обединени непрекъснати сегменти',0)+len(items)-len(merged);rentals.extend(merged)
    events=collections.Counter();rental=collections.defaultdict(float);prep=collections.defaultdict(float)
    for r in rentals:
        for kind,t,c in [('pickup',r['a'],r['origin']),('dropoff',r['b'],r['dest'])]:
            if START<=t<STOP:events[t.date().isoformat(),c,r['cls'],kind]+=1
        for day,n in portions(max(utc(START),utc(r['a'])),min(utc(STOP),utc(r['b']))):rental[day,r['origin'],r['cls']]+=n
        for day,n in preparation_days(r['b'],CFG['operations']['preparation_hours'],START,STOP):prep[day,r['dest'],r['cls']]+=n
    cap=collections.defaultdict(float);cap_scope=collections.defaultdict(float);cap_dates=set()
    for p in sorted((ROOT/'Входни файлове/Брой автомобили по локации').rglob('*.csv')):
        count=0;days=set()
        with p.open(encoding='utf-8-sig',newline='') as f:
            for r in csv.DictReader(f):
                count+=1;d=date(r['Дата']).date().isoformat();days.add(d)
                if str(r.get('Статус','')).strip().casefold()!='активни':continue
                n=float(r['Брой автомобили']);c=city(r['Офис група']);k=r['Аcriss код'];fleet=r['Автопарк'].strip().casefold()
                if n<0:raise ValueError('Negative capacity')
                cap[d,c,k]+=n;cap_scope[d,c,k,fleet]+=n
        if days&cap_dates:raise ValueError('Overlapping daily capacity snapshots: '+p.name)
        cap_dates.update(days);source(p,'capacity',count,start=min(days),end=max(days))
    maintenance={}
    for year in (2025,2026):
        records=[]
        for p in sorted((ROOT/f'Входни файлове/Поддръжки автопарк/{year}').glob('*.xlsx')):
            count=0
            for h,r in rows(p):
                count+=1;fields=['Статус на автомобила','Начало поддръжка','Край поддръжка','Локация на поддръжката','Рег. номер','Акрис','Автопарк']
                if not set(fields)<=set(h):raise ValueError('Missing maintenance columns: '+p.name)
                x={n:r[h.index(n)] for n in fields}
                try:a,b=date(x['Начало поддръжка']),date(x['Край поддръжка'])
                except ValueError:issues['Невалидни дати поддръжки']+=1;continue
                if b<=a:issues['Неположителни интервали поддръжки']+=1;continue
                status=str(x['Статус на автомобила'] or '').strip().casefold()
                issues['Поддръжки — активни' if status=='активни' else 'Поддръжки — изключени неактивни']+=1
                records.append(dict(a=a,b=b,vehicle=x['Рег. номер'],cls=x['Акрис'] or 'Неуточнен клас',city=city(x['Локация на поддръжката']),fleet=str(x['Автопарк'] or '').strip().casefold(),status=status))
            source(p,'maintenance',count,year=year)
        maintenance[year]=records
    physical={n:[] for n in ['physicalRentalIso','physicalMaintenanceIso','physicalPreparationIso','physicalReasons','physicalNotices']}
    for year in years:
        start=dt.datetime(year,1,1);stop=dt.datetime(year+1,1,1)
        rr=[r for r in rentals if r['a']<stop and r['b']+dt.timedelta(hours=3)>start]
        bad=[r for _,r in quarantine if r['a']<stop and r['b']+dt.timedelta(hours=3)>start]
        result=build_physical(rr,bad,maintenance.get(year,[]),[(*k,n) for k,n in cap_scope.items() if k[0].startswith(str(year))],CFG['operations']['preparation_hours'],start,stop)
        for name in physical:physical[name].extend(result[name])
        print('Physical:',year,len(rr),flush=True)
    for key in cap:
        if key[0].startswith('2025-01'):physical['physicalReasons'].append([*key,['Няма резервации с начало преди 2025 — възможни липсващи прехвърлящи наеми']])
    for field in ['physicalReasons','physicalNotices']:
        combined=collections.defaultdict(set)
        for d,c,k,why in physical[field]:combined[d,c,k].update(why)
        physical[field]=[[*k,sorted(v)] for k,v in sorted(combined.items())]
    catalog=json.loads((ROOT/'Настройки/празници.json').read_text(encoding='utf-8'))
    bookings=collections.Counter();quality=collections.defaultdict(lambda:[0,0]);daily=collections.defaultdict(lambda:[0,0,0])
    event_list=[dict(date=d,day=int(d[-2:]),city=c,cls=k,kind=kind,count=n) for (d,c,k,kind),n in sorted(events.items()) if k in ALLOWED]
    for h in catalog:
        for year,period in h['periods'].items():
            begin=dt.datetime.fromisoformat(period['start'])-dt.timedelta(days=3);end=dt.datetime.fromisoformat(period['end'])+dt.timedelta(days=1);lo=begin.date().isoformat();hi=end.date().isoformat()
            for r in segments:
                if begin<=r['a']<end and r['cls'] in ALLOWED:
                    created=r['created'].date().isoformat() if r['created'] else None
                    bookings[h['id'],int(year),r['origin'],r['cls'],created]+=1
                    if not created:quality[h['id'],int(year),r['origin'],r['cls']][1]+=1
            for _,r in quarantine:
                if begin<=r['a']<end and r['cls'] in ALLOWED:quality[h['id'],int(year),r['origin'],r['cls']][0]+=1
            for e in event_list:
                if lo<=e['date']<hi:daily[h['id'],int(year),e['date'],e['city'],e['cls']][0 if e['kind']=='pickup' else 1]+=e['count']
            for (day,c,k),n in rental.items():
                if lo<=day<hi and k in ALLOWED:daily[h['id'],int(year),day,c,k][2]+=n
    data=dict(years=years,defaultMonth='2026-10',sourceAsOf=ASOF,asOf=dt.date.fromisoformat(ASOF).strftime('%d.%m.%Y'),reservationMonths=sorted(months_seen),rentalCoverage=['2025-01-01',(STOP-dt.timedelta(days=1)).date().isoformat()],maintenanceCoverageByYear={'2025':['2025-01-01','2025-12-31'],'2026':['2026-01-01','2026-10-23']},maintenanceCoverage=['2025-01-01','2026-10-23'],capacityCoverage=[min(cap_dates),max(cap_dates)],sources=sources,sourceManifest=manifest,issues=dict(issues),classes=CFG['class_order'],classGroups=CFG['occupancy_class_groups'],classModels=CFG['class_models'],fleetWarning=CFG['fleet_warning'],fleetCritical=CFG['fleet_critical'],preparationHours=CFG['operations']['preparation_hours'],eventsIso=event_list,rentalIso=packed(rental),preparationIso=packed(prep),capacityIso=packed(cap),**physical,holidayCatalog=catalog,holidayRules=CFG['holiday_analysis'],holidayBookings=[[*k,n] for k,n in bookings.items()],holidayQuality=[[*k,*v] for k,v in quality.items()],holidayDaily=[[*k,*[round(n,3) for n in v]] for k,v in daily.items()],holidays=[])
    for field in ['rentalIso','preparationIso','capacityIso',*physical]:data[field]=[r for r in data[field] if r[2] in ALLOWED]
    data=project_capacity(data)
    text=json.dumps(data,ensure_ascii=False,separators=(',',':'))
    (OUT/'data.json').write_text(text,encoding='utf-8');(OUT/'data.js').write_text('window.FLEET_DATA='+text+';',encoding='utf-8')
    (OUT/'Обхват-източници.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
    write_audit(data)
    print(json.dumps({'issues':dict(issues),'data_MB':round(len(text.encode())/1e6,1),'months':len(months_seen),'holidays':len(catalog)},ensure_ascii=False),flush=True)
def write_audit(data):
    maps=[{tuple(r[:3]):r[3] for r in data[n]} for n in ['physicalRentalIso','physicalMaintenanceIso','physicalPreparationIso']];reasons={tuple(r[:3]):r[3] for r in data['physicalReasons']};cap={tuple(r[:3]):r[3] for r in data['capacityIso']};keys=set(cap)|set(reasons)
    for m in maps:keys.update(m)
    with (OUT/'Проверка-наеми-подготовка.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f,delimiter=';');w.writerow(['Дата','Град','Действителен ACRISS','Наем ч.','Поддръжка ч.','Подготовка ч.','Блокирано ч.','Капацитет ч.','Недостъпност %','Причини','Изчислена недостъпност % (непотвърдена при сигнали)'])
        for key in sorted(keys):
            day,c,k=key;values=[m.get(key,0) for m in maps];errors=list(reasons.get(key,[]));d=dt.datetime.fromisoformat(day);denom=cap[key]*(utc(d+dt.timedelta(days=1))-utc(d)).total_seconds()/3600 if key in cap else None
            if day>data['maintenanceCoverageByYear'].get(day[:4],['',''])[1]:errors.append('Непълен обхват на поддръжките')
            if not denom:errors.append('Липсва положителен капацитет')
            elif sum(values)>denom+1e-5:errors.append('Блокираното време надвишава капацитета')
            w.writerow([*key,*values,round(sum(values),6),denom if denom is not None else '',round(sum(values)/denom*100,3) if not errors else '', '; '.join(errors),round(sum(values)/denom*100,3) if denom and data['rentalCoverage'][0]<=day<=data['rentalCoverage'][1] else ''])
if __name__=='__main__':build()
