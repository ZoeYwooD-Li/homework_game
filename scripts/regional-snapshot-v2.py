import json,pathlib,subprocess,concurrent.futures
regions=[('rainforest',10.43,-84),('savanna',-2.35,34.83),('alpine',46.58,7.95),('wetland',53.55,22.65),('desert',-24.72,15.3),('coast',36.52,-121.94)]
keys=['key','scientificName','speciesKey','species','kingdomKey','classKey','orderKey','decimalLatitude','decimalLongitude','eventDate','datasetName','datasetKey','license','media','basisOfRecord','recordedBy','references','country','locality']
def fetch(r):
 name,lat,lon=r;u=f'https://api.gbif.org/v1/occurrence/search?decimalLatitude={lat-.35},{lat+.35}&decimalLongitude={lon-.35},{lon+.35}&hasCoordinate=true&limit=80&license=CC_BY_4_0';raw=json.loads(subprocess.check_output(['curl','-fLsS','--max-time','30','--retry','1',u]));result=[]
 for s in raw['results']:
  if '/licenses/by/'not in s.get('license',''):continue
  t={k:s[k]for k in keys if k in s};t['scientificName']=s.get('species',s['scientificName']);t['media']=[m for m in t.get('media',[])if any(v in m.get('license','')for v in ['/licenses/by/','/publicdomain/zero/'])];t['regionId']=name;t['snapshotDate']='2026-11-29';result.append(t)
 return result
with concurrent.futures.ThreadPoolExecutor(3)as ex:rows=sum(ex.map(fetch,regions),[])
p=pathlib.Path('public/assets/species/regional-v2.json');p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Regional licensed records',len(rows))
