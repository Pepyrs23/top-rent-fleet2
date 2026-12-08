from pathlib import Path
import json
from zipfile import ZipFile,ZIP_DEFLATED
p=Path(__file__).resolve().parent
cfg=json.loads((p.parent/'Настройки/правила.json').read_text(encoding='utf-8-sig'))
(p/'alerts-config.js').write_text('window.FLEET_ALERT_CONFIG='+json.dumps(dict(cfg['occupancy_alerts'],warning=cfg['fleet_warning'],critical=cfg['fleet_critical']),ensure_ascii=False)+';',encoding='utf-8')
s=(p/'index.html').read_text(encoding='utf-8')
s=s.replace('<link rel="stylesheet" href="style.css">','<style>'+(p/'style.css').read_text(encoding='utf-8')+'</style>')
for name in ['data.js','app.js','occupancy.js','holiday-analysis.js','alerts-config.js','alerts.js','rolling-targets.js','sections.js','alerts-page.js']:
    s=s.replace('<script src="'+name+'"></script>','<script>'+(p/name).read_text(encoding='utf-8').replace('</script','<\\/script')+'</script>')
(p/'Преглед.html').write_text(s,encoding='utf-8')
with ZipFile(p/'Заетост-2025-2026-код.zip','w',ZIP_DEFLATED) as z:
    for name in ['index.html','alerts-page.js','test-check-periods.cjs','test-current-week.cjs','project_capacity.py','rolling-targets.js','test-rolling-targets.cjs','alerts.js','alerts-config.js','test-alerts.cjs','style.css','app.js','data.js','data.json','build.py','annual_build.py','sections.js','holiday-analysis.js','Обхват-източници.json','package.py','README.md','physical.py','physical_build.py','test-physical.py','preparation.py','test-preparation.py','Проверка-наеми-подготовка.csv','occupancy.js','test-occupancy.cjs','test-holidays.cjs','calculate-occupancy.cjs','Заетост-по-дни.csv','Заетост-по-седмици.csv','Преглед.html']:z.write(p/name,"Платформа заетост/"+name)
    z.write(p.parent/'Настройки/правила.json','Настройки/правила.json')
    z.write(p.parent/'Настройки/празници.json','Настройки/празници.json')
print('Standalone HTML and integration archive ready.')
