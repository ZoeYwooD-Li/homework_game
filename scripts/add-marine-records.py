import json,pathlib,subprocess
from PIL import Image
out=pathlib.Path('public/assets/species');rows=json.load(open(out/'observations.json'));seen={x['scientificName'] for x in rows}
u='https://api.gbif.org/v1/occurrence/search?decimalLatitude=-16.85,-16.15&decimalLongitude=145.55,146.25&hasCoordinate=true&limit=200&license=CC_BY_4_0&taxonKey=587'
j=json.loads(subprocess.check_output(['curl','-fLsS',u]));added=0;photos=0
for s in j['results']:
 name=s.get('species',s['scientificName'])
 if name in seen:continue
 if '/licenses/by/' not in s.get('license',''):continue
 seen.add(name);keys=['key','scientificName','vernacularName','decimalLatitude','decimalLongitude','eventDate','datasetName','datasetKey','license','references','media','basisOfRecord','locality','recordedBy','institutionCode','publishingOrgKey','kingdomKey','classKey','orderKey'];r={k:s[k] for k in keys if k in s};r['scientificName']=name;r['snapshotDate']='2026-11-29';r['region']='ocean';r['media']=[m for m in s.get('media',[]) if any(v in m.get('license','') for v in ['/licenses/by/','/publicdomain/zero/'])]
 if photos<14 and r['media']:
  p=out/(str(s['key'])+'.jpg');result=subprocess.run(['curl','-fLsS','--max-time','15',r['media'][0]['identifier'],'-o',str(p)])
  if result.returncode==0:
   try:
    im=Image.open(p).convert('RGB');im.thumbnail((1280,960));im.save(p,quality=87,optimize=True);r['localPhoto']='/assets/species/'+p.name;photos+=1
   except:p.unlink(missing_ok=True)
 rows.append(r);added+=1
json.dump(rows,open(out/'observations.json','w'),ensure_ascii=False,indent=2);print('Added',added,'licensed fish taxa;',photos,'photos;',len(rows),'records total')
