import datetime as d
from preparation import preparation_days as split
start=d.datetime(2026,10,1);stop=d.datetime(2027,1,1)
assert split(d.datetime(2026,10,1,10),3,start,stop)==[('2026-10-01',3)]
assert split(d.datetime(2026,10,1,23),3,start,stop)==[('2026-10-01',1),('2026-10-02',2)]
assert split(d.datetime(2026,9,30,23),3,start,stop)==[('2026-10-01',2)]
assert split(d.datetime(2026,12,31,23),3,start,stop)==[('2026-12-31',1)]
assert sum(h for _,h in split(d.datetime(2026,10,25,2),3,start,stop))==3
print('PASS: 3 elapsed hours; midnight; incoming/outgoing period boundary; DST.')

from preparation import merge_continuations
first=dict(a=d.datetime(2026,10,1,10),b=d.datetime(2026,10,5,10),origin='Sofia',dest='Sofia')
second=dict(a=first['b'],b=d.datetime(2026,10,8,10),origin='Sofia',dest='Sofia')
joined=merge_continuations([second,first])
assert len(joined)==1 and joined[0]['b']==second['b']
assert [portion for r in joined for portion in split(r['b'],3,start,stop)]==[('2026-10-08',3)]
assert first['b']==d.datetime(2026,10,5,10)
assert len(merge_continuations([first,dict(second,a=d.datetime(2026,10,5,11))]))==2
assert len(merge_continuations([first,dict(second,origin='Varna')]))==2
cross=merge_continuations([dict(first,a=d.datetime(2026,9,29),b=d.datetime(2026,9,30,23)),dict(second,a=d.datetime(2026,9,30,23))])
assert [portion for r in cross for portion in split(r['b'],3,start,stop)]==[('2026-10-08',3)]
print('PASS: preparation only after final return; gaps/city changes stay separate; period crossing.')
