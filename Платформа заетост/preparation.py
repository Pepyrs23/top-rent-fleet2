import datetime as dt
from zoneinfo import ZoneInfo
ZONE=ZoneInfo('Europe/Sofia')
UTC=dt.timezone.utc
def preparation_days(end,hours,start,stop):
    """Actual elapsed hours, split on Sofia midnight; [start, stop)."""
    a=end.replace(tzinfo=ZONE).astimezone(UTC)
    b=a+dt.timedelta(hours=hours)
    day=max(start,a.astimezone(ZONE).replace(tzinfo=None,hour=0,minute=0,second=0,microsecond=0))
    out=[]
    while day<stop and day.replace(tzinfo=ZONE).astimezone(UTC)<b:
        following=day+dt.timedelta(days=1)
        left=max(a,day.replace(tzinfo=ZONE).astimezone(UTC))
        right=min(b,following.replace(tzinfo=ZONE).astimezone(UTC))
        h=max(0,(right-left).total_seconds()/3600)
        if h:out.append((day.strftime('%Y-%m-%d'),h))
        day=following
    return out


def merge_continuations(items):
    """Within one reservation/vehicle/origin/class group, join adjacent returns."""
    merged=[]
    for item in sorted(items,key=lambda x:x['a']):
        if merged and item['a']==merged[-1]['b'] and merged[-1]['dest']==item['origin']:
            merged[-1]['b']=item['b']
            merged[-1]['dest']=item['dest']
        else:
            merged.append(dict(item))
    return merged
