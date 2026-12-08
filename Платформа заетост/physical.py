"""Vehicle interval accounting. No raw identities leave this module."""
import datetime as dt
import re
import hashlib
from collections import defaultdict, Counter
from zoneinfo import ZoneInfo

ZONE=ZoneInfo('Europe/Sofia')
UTC=dt.timezone.utc
PRIORITY={'rental':0,'maintenance':1,'preparation':2}

def vehicle_id(value):
    text=str(value or '').upper().translate(str.maketrans('АВЕКМНОРСТУХ','ABEKMHOPCTYX'))
    matches=re.findall(r'(?<![A-Z0-9])([A-Z]{1,2}\s*\d{4}\s*[A-Z]{2})(?![A-Z0-9])',text)
    if len(matches)!=1:return None
    return hashlib.sha256(re.sub(r'\s','',matches[0]).encode()).hexdigest()

def resolve_imports(groups):
    """Exact operational duplicates collapse; ambiguous versions are quarantined."""
    by_id=defaultdict(list); duplicates=0
    for key,items in groups.items():
        for r in items:by_id[key[0]].append((key,r))
    good=defaultdict(list);bad=[]
    for entries in by_id.values():
        unique={}
        for key,r in entries:
            signature=(key,tuple(sorted(r.items())))
            if signature in unique:duplicates+=1
            unique[signature]=(key,r)
        items=sorted(unique.values(),key=lambda x:x[1]['a'])
        # Repeated numbers can represent legitimate separate segments. Quarantine
        # only contradictory overlapping intervals, not gaps or different years.
        valid=all(r['a']>=pr['b'] for (_,pr),(_,r) in zip(items,items[1:]))
        if valid:
            for key,r in items:good[key].append(r)
        else:bad.extend(items)
    return good,bad,duplicates

def utc(t):return t.replace(tzinfo=ZONE).astimezone(UTC)

def portions(a,b):
    while a<b:
        local=a.astimezone(ZONE)
        following=dt.datetime.combine(local.date()+dt.timedelta(days=1),dt.time(),ZONE).astimezone(UTC)
        end=min(b,following)
        yield local.date().isoformat(),(end-a).total_seconds()/3600
        a=end

def account(intervals):
    """Sweep once per vehicle, including overlaps across city/class/fleet."""
    totals={kind:defaultdict(float) for kind in PRIORITY};flags=defaultdict(set)
    for vehicle,items in intervals.items():
        points=defaultdict(list)
        for i,r in enumerate(items):points[r['a']].append((True,i));points[r['b']].append((False,i))
        active=set();previous=None
        for t,changes in sorted(points.items()):
            if previous is not None and t>previous and active:
                live=[items[i] for i in active];chosen=min(live,key=lambda r:(PRIORITY[r['kind']],r['scope']))
                scopes={r['scope'] for r in live}
                for day,h in portions(previous,t):
                    totals[chosen['kind']][(day,*chosen['scope'])]+=h
                    if len(live)>1:
                        kinds=Counter(r['kind'] for r in live)
                        reason='Застъпване: '+', '.join(sorted(kinds))
                        for scope in scopes:flags[(day,*scope)].add(reason)
                        if len(scopes)>1 or kinds['rental']>1:
                            for scope in scopes:flags[(day,*scope)].add('Несъпоставим конфликт по автомобил')
            for adding,i in changes:
                if adding:active.add(i)
                else:active.discard(i)
            previous=t
    return totals,flags
