"""Forecast capacity from the last complete daily snapshot; never fill historical gaps."""
import datetime as dt

def project_capacity(data):
    last=data['capacityCoverage'][1]
    actual=[r for r in data['capacityIso'] if r[0]<=last]
    snapshot=[r for r in actual if r[0]==last]
    end=dt.date.fromisoformat(data['rentalCoverage'][1])
    day=dt.date.fromisoformat(last)+dt.timedelta(days=1)
    forecast=[]
    while day<=end:
        forecast.extend([[day.isoformat(),*r[1:]] for r in snapshot])
        day+=dt.timedelta(days=1)
    data['capacityIso']=actual+forecast
    data['capacityForecast']={'sourceDate':last,'start':(dt.date.fromisoformat(last)+dt.timedelta(days=1)).isoformat(),'end':end.isoformat(),'method':'last_daily_snapshot'}
    return data

if __name__=='__main__':
    from pathlib import Path
    import json
    folder=Path(__file__).resolve().parent
    data=project_capacity(json.loads((folder/'data.json').read_text(encoding='utf-8')))
    text=json.dumps(data,ensure_ascii=False,separators=(',',':'))
    (folder/'data.json').write_text(text,encoding='utf-8')
    (folder/'data.js').write_text('window.FLEET_DATA='+text+';',encoding='utf-8')
    print(data['capacityForecast'])
