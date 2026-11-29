import json,subprocess,pathlib,concurrent.futures
out=pathlib.Path('public/assets/species');out.mkdir(exist_ok=True)
def process(region,lat,lon):
 url=f'https://api.gbif.org/v1/occurrence/search?decimalLatitude={lat-.35},{lat+.35}&decimalLongitude={lon-.35},{lon+.35}&hasCoordinate=true&limit=200&license=CC0_1_0&license=CC_BY_4_0'
 raw=subprocess.check_output(['curl','-fLsS',url]);d=json.loads(raw);items=[];seen=set()
 for s in d.get('results',[]):
  if s.get('license') not in ['http://creativecommons.org/licenses/by/4.0/legalcode','http://creativecommons.org/publicdomain/zero/1.0/legalcode','http://creativecommons.org/licenses/by/4.0/','http://creativecommons.org/publicdomain/zero/1.0/']:continue
  name=s.get('species',s['scientificName'])
  if name in seen:continue
  seen.add(name);keys=['key','scientificName','vernacularName','decimalLatitude','decimalLongitude','eventDate','datasetName','datasetKey','license','references','media','basisOfRecord','locality','recordedBy','institutionCode','publishingOrgKey','kingdomKey','classKey','orderKey'];item={k:s[k] for k in keys if k in s};item['scientificName']=name;item['snapshotDate']='2026-11-29';item['region']=region
  allowed=[m for m in s.get('media',[]) if any(t in m.get('license','') for t in ['/licenses/by/','/publicdomain/zero/'])];item['media']=allowed
  if allowed and len(items)<15:
   dest=out/(str(s['key'])+'.jpg');result=None if dest.exists() else subprocess.run(['curl','-fLsS','--max-time','15',allowed[0]['identifier'],'-o',str(dest)])
   if result is None or result.returncode==0:item['localPhoto']='/assets/species/'+dest.name
  items.append(item)
 return items
with concurrent.futures.ThreadPoolExecutor(2) as ex:
 results=list(ex.map(lambda args:process(*args),[('forest',52.72,23.86),('ocean',-16.5,145.9)]))
items=sum(results,[]);json.dump(items,open(out/'observations.json','w'),ensure_ascii=False,indent=2);print('Licensed snapshot',len(items),'photos',sum('localPhoto'in x for x in items))
