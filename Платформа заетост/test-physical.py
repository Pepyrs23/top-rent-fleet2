import datetime as dt
from physical import account,utc,resolve_imports,vehicle_id
from physical_build import build_physical

def t(h):return utc(dt.datetime(2026,10,1,h))
def interval(a,b,kind,city='Sofia'):
    return dict(a=t(a),b=t(b),kind=kind,scope=(city,'EDAR_2','fleet'))
totals,flags=account({'v':[interval(8,10,'rental'),interval(10,13,'preparation'),interval(11,15,'maintenance'),interval(12,16,'rental')]})
assert sum(totals['rental'].values())==6
assert sum(totals['maintenance'].values())==1
assert sum(totals['preparation'].values())==1
assert sum(sum(x.values()) for x in totals.values())==8
assert flags
totals,flags=account({'v':[interval(8,12,'rental'),interval(10,14,'rental','Varna')]})
assert sum(totals['rental'].values())==6
assert any('Несъпоставим конфликт по автомобил' in messages for messages in flags.values())
k=('hash','vehicle','Sofia','EDAR_2')
r=dict(a=dt.datetime(2026,10,1,8),b=dt.datetime(2026,10,1,10),origin='Sofia',dest='Sofia')
good,bad,count=resolve_imports({k:[r,dict(r)]})
assert count==1 and not bad and len(good[k])==1
good,bad,count=resolve_imports({k:[r,dict(r,b=dt.datetime(2026,10,1,11))]})
assert not good and len(bad)==2
good,bad,count=resolve_imports({k:[r,dict(r,a=r['b'],b=dt.datetime(2026,10,1,11))]})
assert len(good[k])==2 and not bad
good,bad,count=resolve_imports({k:[r,dict(r,a=dt.datetime(2026,10,5,8),b=dt.datetime(2026,10,5,10))]})
assert len(good[k])==2 and not bad, 'Separate non-overlapping segments must survive repeated IDs'
assert vehicle_id('EDAR_2 Model СА0000АА')==vehicle_id('CA0000AA')
assert vehicle_id('not assigned') is None
# Physical class, fleet capacity, priority, inactive status, and uncertain identity.
r.update(vehicle='CA0000AA',actual='EDAR_2',cls='EDAR_1')
m=dict(a=dt.datetime(2026,10,1,11),b=dt.datetime(2026,10,1,15),vehicle='CA0000AA',cls='EDAR_2',city='Sofia',fleet='fleet',status='активни')
cap=[('2026-10-01','Sofia','EDAR_2','fleet',1)]
result=build_physical([r],[],[m],cap,3,dt.datetime(2026,10,1),dt.datetime(2026,10,2))
assert sum(x[3] for x in result['physicalRentalIso'])==2
assert sum(x[3] for x in result['physicalMaintenanceIso'])==4
assert sum(x[3] for x in result['physicalPreparationIso'])==1
assert not result['physicalReasons']
assert result['physicalNotices']
assert all(x[2]=='EDAR_2' for x in result['physicalRentalIso'])
bad=build_physical([r],[],[],cap,3,dt.datetime(2026,10,1),dt.datetime(2026,10,2))
assert bad['physicalReasons']
inactive=build_physical([r],[],[dict(m,status='продадени')],cap,3,dt.datetime(2026,10,1),dt.datetime(2026,10,2))
assert not inactive['physicalMaintenanceIso'] and inactive['physicalReasons']
print('PASS: interval union, priority, cross-city conflicts, duplicate/version quarantine, actual class, fleet and status validation.')

# DST: physical union across the 25-hour day has exactly 25 elapsed hours.
a=utc(dt.datetime(2026,10,25));b=utc(dt.datetime(2026,10,26))
z=dict(a=a,b=b,kind='maintenance',scope=('Sofia','EDAR_2','fleet'))
out,_=account({'v':[z,dict(z)]})
assert sum(out['maintenance'].values())==25
print('PASS: overlapping maintenance and 25-hour DST day.')

# One-way fleet transfer happens at pickup; all rental hours follow destination.
oneway=build_physical([dict(r,dest='Varna')],[],[dict(m,city='Varna')],[('2026-10-01','Varna','EDAR_2','fleet',1)],3,dt.datetime(2026,10,1),dt.datetime(2026,10,2))
assert oneway['physicalRentalIso']==[['2026-10-01','Varna','EDAR_2',2.0]]
assert all(x[1]=='Varna' for x in oneway['physicalPreparationIso'])
assert not oneway['physicalReasons']
print('PASS: one-way rental and preparation match destination fleet capacity.')
