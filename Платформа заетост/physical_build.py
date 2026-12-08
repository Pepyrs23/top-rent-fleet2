import datetime as dt
from collections import defaultdict
from physical import vehicle_id, utc, portions, account

def build_physical(reservations,quarantined,maintenance,capacity,hours,start,stop):
    intervals=defaultdict(list); reasons=defaultdict(set); notices=defaultdict(set)
    metadata=defaultdict(set);cap=defaultdict(float)
    for r in maintenance:
        v=vehicle_id(r['vehicle'])
        if v:metadata[v].add((r['cls'],r['fleet'],r['status']))
    for day,city,cls,fleet,n in capacity:cap[day,city,cls,fleet]+=n
    left,right=utc(start),utc(stop)
    def flag(a,b,c,k,message):
        for day,_ in portions(max(left,a),min(right,b)):reasons[day,c,k].add(message)
    def add(v,a,b,kind,c,k,fleet):
        a,b=max(a,left),min(b,right)
        if a<b:intervals[v].append(dict(a=a,b=b,kind=kind,scope=(c,k,fleet)))
    for r in reservations:
        v=vehicle_id(r['vehicle']);a,b=utc(r['a']),utc(r['b']);end=b+dt.timedelta(hours=hours)
        k=r['actual'];meta=metadata.get(v,set());fleet='Неуточнен автопарк'
        errs=[]
        if not v:errs.append('Липсва надежден идентификатор на автомобил')
        if k=='Неуточнен клас':
            errs.append('Липсва действителен клас')
            flag(a,b,r['dest'],r['cls'],'Липсва действителен клас; резервираният не е заместител')
            flag(b,end,r['dest'],r['cls'],'Липсва действителен клас; резервираният не е заместител')
        if len(meta)!=1:errs.append('Липсва еднозначен клас/автопарк/статус по автомобил')
        else:
            mk,fleet,status=next(iter(meta))
            if mk!=k:errs.append('Различен действителен клас между източниците')
            if status!='активни':errs.append('Резервация за автомобил без потвърден активен статус')
        # Fleet transfers to the destination at rental start (confirmed business rule).
        for err in errs:
            flag(a,b,r['dest'],k,err);flag(b,end,r['dest'],k,err)
        if k!=r['cls']:
            for day,_ in portions(max(a,left),min(b,right)):
                notices[day,r['dest'],k].add('Предоставеният клас се различава от резервирания; използван е предоставеният')
        if v:
            add(v,a,b,'rental',r['dest'],k,fleet)
            add(v,b,end,'preparation',r['dest'],k,fleet)
    for r in quarantined:
        a,b=utc(r['a']),utc(r['b'])+dt.timedelta(hours=hours)
        for c in {r['origin'],r['dest']}:
            for k in {r['cls'],r['actual']}:
                flag(a,b,c,k,'Конфликтни версии на резервация — изключени до уточняване')
    for r in maintenance:
        if r['status']!='активни' or r['b']<=r['a']:continue
        v=vehicle_id(r['vehicle']);a,b=utc(r['a']),utc(r['b'])
        if not v:flag(a,b,r['city'],r['cls'],'Поддръжка без надежден автомобил');continue
        if not r['fleet']:flag(a,b,r['city'],r['cls'],'Поддръжка без автопарк')
        if r['city']=='Неуточнена локация':
            # Unknown city can affect every displayed city for this class.
            for c in {x[1] for x in capacity}:flag(a,b,c,r['cls'],'Поддръжка без локация')
        add(v,a,b,'maintenance',r['city'],r['cls'],r['fleet'])
    totals,conflicts=account(intervals)
    by_scope=defaultdict(float)
    for values in totals.values():
        for key,n in values.items():by_scope[key]+=n
    for (day,c,k,fleet),n in by_scope.items():
        ck=(day,c,k,fleet)
        if ck not in cap:reasons[day,c,k].add('Липсват съпоставими бройки за автопарка')
        else:
            date=dt.datetime.fromisoformat(day);duration=(utc(date+dt.timedelta(days=1))-utc(date)).total_seconds()/3600
            if n>cap[ck]*duration+1e-6:reasons[day,c,k].add('Блокираното време надвишава капацитета на автопарка')
    for (day,c,k,fleet),messages in conflicts.items():
        notices[day,c,k].update(messages)
        if 'Несъпоставим конфликт по автомобил' in messages:reasons[day,c,k].add('Несъпоставим конфликт по автомобил')
    def aggregate(values):
        out=defaultdict(float)
        for (day,c,k,fleet),n in values.items():out[day,c,k]+=n
        return [[*key,round(n,6)] for key,n in sorted(out.items())]
    return dict(physicalRentalIso=aggregate(totals['rental']),physicalMaintenanceIso=aggregate(totals['maintenance']),physicalPreparationIso=aggregate(totals['preparation']),
        physicalReasons=[[*k,sorted(v)] for k,v in sorted(reasons.items())],physicalNotices=[[*k,sorted(v)] for k,v in sorted(notices.items())],
        maintenanceCoverage=[start.date().isoformat(),(stop-dt.timedelta(days=1)).date().isoformat()])
