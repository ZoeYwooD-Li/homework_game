"""A Living Earth 2: licensed, coordinate-backed GBIF Life View sample.

No synthesized coordinates or population estimates. Requires curl and Pillow.
Queries are stratified by category and GBIF continent, plus a polar latitude band.
Output is an intentionally bounded display sample, not an exhaustive inventory.
"""
from __future__ import annotations
import collections, concurrent.futures, datetime, hashlib, json, math, pathlib, subprocess, urllib.parse

OUT=pathlib.Path('public/assets/life');CACHE=pathlib.Path('.asset-cache/life');OUT.mkdir(parents=True,exist_ok=True);CACHE.mkdir(parents=True,exist_ok=True)
DATE='2026-11-29'
# Keys verified using /v1/species/{key}; exact match checked for species/genera.
# Reptilia 358 is a pro-parte synonym, so explicitly query the accepted reptile classes.
MARINE=[5220086,8324617,2440447,2440735,2420694,2385390,5212068,5209124,2374013,8084280]
GROUPS={
 'plants':[6], 'birds':[212], 'mammals':[359], 'amphibians':[131],
 'reptiles':[11592253,11418114,11493978], 'insects':[216],
 'marine':MARINE, 'benthic':[714,2239914],
}
REEF_DATASET='38f06820-08c5-42b2-94f6-47cc3e83a54a'
CONTINENTS=['ASIA','EUROPE','AFRICA','NORTH_AMERICA','SOUTH_AMERICA','OCEANIA','ANTARCTICA']
LICENSES={'http://creativecommons.org/licenses/by/4.0/legalcode','https://creativecommons.org/licenses/by/4.0/legalcode','http://creativecommons.org/licenses/by/4.0/','https://creativecommons.org/licenses/by/4.0/','http://creativecommons.org/publicdomain/zero/1.0/legalcode','https://creativecommons.org/publicdomain/zero/1.0/legalcode','http://creativecommons.org/publicdomain/zero/1.0/','https://creativecommons.org/publicdomain/zero/1.0/'}

def request_json(url):
 p=CACHE/(hashlib.sha256(url.encode()).hexdigest()+'.json')
 if not p.exists():
  result=subprocess.run(['curl','-fLsS','--max-time','40','--retry','2','--retry-delay','1',url],capture_output=True)
  if result.returncode:raise RuntimeError(result.stderr.decode()[-200:])
  value=json.loads(result.stdout);p.write_bytes(result.stdout)
 return json.loads(p.read_text())

def query(group,continent=None,polar=False,offset=0):
 params=[('hasCoordinate','true'),('hasGeospatialIssue','false'),('occurrenceStatus','PRESENT'),('license','CC_BY_4_0'),('license','CC0_1_0'),('eventDate','2010-01-01,'+DATE),('limit','100'),('offset',str(offset))]
 params += [('taxonKey',str(k)) for k in GROUPS[group]]
 if continent:params.append(('continent',continent))
 if polar:params.append(('decimalLatitude','66.5,90'))
 url='https://api.gbif.org/v1/occurrence/search?'+urllib.parse.urlencode(params)
 try:
  d=request_json(url);return group,continent or 'ARCTIC',url,d.get('results',[]),{'url':url,'category':group,'stratum':continent or 'ARCTIC','apiMatchingRecordCount':d.get('count'),'fetchedRows':len(d.get('results',[]))}
 except Exception as e:return group,continent or 'ARCTIC',url,[],{'url':url,'category':group,'stratum':continent or 'ARCTIC','error':str(e)}

def query_reef(continent):
 params=[('hasCoordinate','true'),('hasGeospatialIssue','false'),('occurrenceStatus','PRESENT'),('license','CC_BY_4_0'),('eventDate','2010-01-01,'+DATE),('limit','100'),('continent',continent),('datasetKey',REEF_DATASET)]
 url='https://api.gbif.org/v1/occurrence/search?'+urllib.parse.urlencode(params)
 try:
  d=request_json(url);return 'marine',continent,url,d.get('results',[]),{'url':url,'category':'marine','stratum':continent,'datasetKey':REEF_DATASET,'apiMatchingRecordCount':d.get('count'),'fetchedRows':len(d.get('results',[]))}
 except Exception as e:return 'marine',continent,url,[],{'url':url,'category':'marine','stratum':continent,'datasetKey':REEF_DATASET,'error':str(e)}

def clean(raw,group):
 lat=raw.get('decimalLatitude');lon=raw.get('decimalLongitude');sk=raw.get('speciesKey')
 if not isinstance(lat,(float,int)) or not isinstance(lon,(float,int)) or not -90<=lat<=90 or not -180<=lon<=180:return
 if (lat,lon)==(0,0) or not sk or not raw.get('species') or raw.get('license') not in LICENSES:return
 if raw.get('coordinateUncertaintyInMeters',0)>25000:return
 categories={group}
 if raw.get('kingdomKey')==6:categories.add('plants')
 class_map={212:'birds',359:'mammals',131:'amphibians',216:'insects',11592253:'reptiles',11418114:'reptiles',11493978:'reptiles'}
 if raw.get('classKey') in class_map:categories.add(class_map[raw['classKey']])
 if sk in MARINE:categories.add('marine')
 if raw.get('orderKey')==714:categories.add('benthic')
 media=[{k:m[k] for k in ['identifier','creator','rightsHolder','license','references','type'] if k in m} for m in raw.get('media',[]) if ('/licenses/by/' in m.get('license','') or '/publicdomain/zero/' in m.get('license','')) and m.get('type')=='StillImage' and str(m.get('identifier','')).startswith(('http://','https://'))]
 keep=['key','speciesKey','taxonKey','acceptedTaxonKey','kingdomKey','phylumKey','classKey','orderKey','familyKey','genusKey','kingdom','phylum','class','order','family','genus','continent','country','countryCode','eventDate','datasetKey','datasetName','recordedBy','license','references','basisOfRecord','locality','waterBody','coordinateUncertaintyInMeters','publishingOrgKey']
 item={k:raw[k] for k in keep if k in raw}
 item.update(id='gbif:'+str(raw['key']),source='GBIF',scientificName=raw['species'],verbatimScientificName=raw.get('scientificName'),decimalLatitude=lat,decimalLongitude=lon,category=group,categories=sorted(categories),marine=('marine'in categories or 'benthic'in categories),media=media,sourceUrl='https://www.gbif.org/occurrence/'+str(raw['key']))
 return item

def main():
 jobs=[(g,c,False,0) for g in GROUPS for c in CONTINENTS]+[(g,None,True,0) for g in GROUPS]
 queries=[];records={}
 with concurrent.futures.ThreadPoolExecutor(5) as pool:
  results=list(pool.map(lambda args:query(*args),jobs))+list(pool.map(query_reef,CONTINENTS[:-1]))
  for group,continent,url,raw,meta in results:
   queries.append(meta)
   for r in raw:
    item=clean(r,group)
    if not item:continue
    if not item.get('continent') and continent in CONTINENTS:
     item['continent']=continent;item['continentSource']='GBIF continent query filter'
    if item['id'] in records:
     old=records[item['id']];old['categories']=sorted(set(old['categories']+item['categories']));old['marine']=old['marine']or item['marine']
     if group in ['marine','benthic']:old['category']=group
    else:records[item['id']]=item
   print(group,continent,len(raw),'->',len(records),flush=True)
 # Only use existing local photos when the exact occurrence ID agrees.
 old_photos={int(r['key']):r for r in json.load(open('public/assets/species/observations.json')) if r.get('localPhoto')}
 photo_budget={g:set() for g in GROUPS};photo_jobs=[]
 for item in records.values():
  if item['key'] in old_photos:
   item['localPhoto']=old_photos[item['key']]['localPhoto'];item['media']=old_photos[item['key']]['media'];continue
  if item['media'] and len(photo_budget[item['category']])<4 and item['speciesKey'] not in photo_budget[item['category']]:
   photo_budget[item['category']].add(item['speciesKey']);photo_jobs.append(item)
 def photo(item):
  try:
   from PIL import Image
   media=item['media'][0];p=OUT/'photos'/(str(item['key'])+'.jpg');p.parent.mkdir(exist_ok=True)
   if not p.exists():subprocess.run(['curl','-fLsS','--max-time','25',media['identifier'],'-o',str(p)],check=True,capture_output=True)
   im=Image.open(p).convert('RGB');im.thumbnail((1024,768));im.save(p,quality=86,optimize=True);item['localPhoto']='/assets/life/photos/'+p.name
   return {'path':item['localPhoto'],'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'occurrenceKey':item['key'],'speciesKey':item['speciesKey'],'scientificName':item['scientificName'],'source':media['identifier'],'author':media.get('creator')or media.get('rightsHolder')or item.get('recordedBy'),'license':media['license'],'sourceUrl':item['sourceUrl'],'modifications':'Resized within 1024×768 and JPEG recompressed; no generated imagery.'}
  except Exception:return None
 with concurrent.futures.ThreadPoolExecutor(5) as pool:photos=[p for p in pool.map(photo,photo_jobs) if p]
 items=sorted(records.values(),key=lambda r:(r['category'],r['continent']if'continent'in r else'',r['key']))
 (OUT/'observations.json').write_text(json.dumps(items,ensure_ascii=False,separators=(',',':')))
 category_counts={g:{'observations':sum(g in r['categories'] for r in items),'species':len({r['speciesKey']for r in items if g in r['categories']})}for g in GROUPS}
 metadata={'version':2,'snapshotDate':DATE,'provider':'GBIF','source':'https://www.gbif.org/','apiDocumentation':'https://techdocs.gbif.org/en/openapi/v1/occurrence','terms':'https://www.gbif.org/terms','licensePolicy':'Only CC0 1.0 and CC BY 4.0 occurrence records; media license checked independently, only CC0/CC BY downloaded.','sampling':'Bounded, non-random, continent/category-stratified display sample, up to 100 API rows per stratum, observed between 2010 and 2026-11-29. Not an exhaustive species inventory, sampling effort correction, population count or population density. Arctic stratum is latitude ≥66.5°. Species are counted by GBIF speciesKey, not by occurrence count.','coordinatePolicy':'Coordinates are original GBIF occurrence coordinates. No invented or jittered positions. Exclude unknown/non-species classification, flagged geospatial issues, Null Island, and reported coordinate uncertainty over 25km. An occurrence is evidence of a recorded observation, not a currently present individual.','marinePolicy':'Marine layer contains a verified set of marine whale/dolphin/fish species and CC BY Global Reef Life Survey marine reef-fish observations; benthic layer covers Scleractinia and Xestospongia. This is a deliberately limited coverage, not all marine biodiversity. Some mammal records also belong to the marine filter; counts can overlap.','taxonomyPolicy':'Amphibia key 131, Aves 212, Mammalia 359, Insecta 216 and Plantae 6 checked by exact key endpoint. Reptilia 358 is a pro-parte synonym: reptile queries use accepted Squamata 11592253, Testudines 11418114 and Crocodylia 11493978 instead. Scleractinia 714, Xestospongia 2239914.','taxonKeys':GROUPS,'observationCount':len(items),'speciesCount':len({r['speciesKey']for r in items}),'categories':category_counts,'continents':dict(collections.Counter(r.get('continent','UNSPECIFIED')for r in items)),'queries':queries,'photos':photos,'specialDatasets':[{'key':REEF_DATASET,'title':'Reef Life Survey: Global reef fish dataset','source':'https://www.gbif.org/dataset/'+REEF_DATASET,'license':'http://creativecommons.org/licenses/by/4.0/legalcode','scope':'Marine fish observed by trained divers on shallow rocky and coral reefs worldwide; source individual counts/abundance are not used as display record count or population estimate.'}]}
 # Remove obsolete image selections when regenerating from cached source records.
 referenced={pathlib.Path(p['path']).name for p in photos}
 for p in (OUT/'photos').glob('*.jpg'):
  if p.name not in referenced:p.unlink()
 (OUT/'provenance.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2))
 print(json.dumps({k:metadata[k]for k in ['observationCount','speciesCount','categories','continents']},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
