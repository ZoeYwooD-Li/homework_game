"""Merge original and expansion credits; verify every redistributed natural asset."""
import json,pathlib,hashlib,html,copy
root=pathlib.Path('public/assets');backup=pathlib.Path('.asset-cache/v1-credits.json')
if not backup.exists():backup.write_text((root/'credits.json').read_text())
base=json.loads(backup.read_text());assets=copy.deepcopy(base['assets'])
def files(paths):
 out=[]
 for path in paths:
  path=str(path).replace('public/','').lstrip('/')
  if path.startswith('assets/'):path=path[7:]
  p=root/path
  if not p.is_file():raise FileNotFoundError(p)
  out.append({'path':path,'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
 return out
def add(name,author,source,license,paths,notes='',licenseUrl=''):
 assets.append({'name':name,'author':author,'source':source,'license':license,'licenseUrl':licenseUrl,'downloadDate':'2026-11-29','notes':notes,'usage':'A Living Earth 2.0','files':files(paths)})
new=json.load(open(root/'v2/credits.json'))
for a in new['assets']:
 paths=a.get('paths') or ([a['path']] if a.get('path') else [f['path'] for f in a.get('files',[])])
 note=a.get('modifications','')
 if a['id']=='grass_bermuda_01':note='Selected publisher mature variant grass_bermuda_01_medium_a; original geometry retained, meshopt compression, 1k PBR; original opacity restored separately.'
 add(a.get('name',a['id']),a['author'],a['source'],a['license'],paths,note+(' Recording location: '+a['recordingLocation'] if a.get('recordingLocation') else ''),a.get('licenseUrl',''))
for id,file in [('blue-whale','whale-license'),('fish-school','fish-school-license'),('scarlet-macaw','macaw-license')]:
 m=json.load(open(root/'v2/provenance'/f'{file}.json'));assert m['license']['slug']=='by'
 add(m['name'],m['user']['displayName'],m['viewerUrl'],'CC-BY-4.0',[f'v2/models/{id}.glb',f'v2/provenance/{file}.json'],'Existing licensed model; original skeleton and animation preserved, normalized to scene scale. Motion/instances are illustrative, not observed individuals.',m['license']['url'])
coral=json.load(open(root/'v2/provenance/branching-coral.json'));assert coral['asset']['usage']['access']=='CC0'
add('Acropora cervicornis · Smithsonian specimen scan','Smithsonian Institution / National Museum of Natural History',coral['asset']['content'],'CC0-1.0',['v2/models/branching-coral.glb','v2/provenance/branching-coral.json'],'Existing skeletal specimen scan, scaled and partially buried for display; not a claim of living Caribbean species in Queensland. Scene assets express visual habitat, not measured taxonomy.','https://www.si.edu/openaccess/faq')
for n in ['fir-mid','fir-distant','fir-silhouette']:
 add('Fir tree distance LOD · '+n,'Rob Tuytel, Rico Cilliers','https://polyhaven.com/a/fir_tree_01','CC0-1.0',['models/'+n+'.glb'],'Existing tree geometry simplified/quantized with glTF Transform and Meshopt; no replacement/generated plant geometry.','https://polyhaven.com/license')
for n in ['coral-mid','coral-lod']:
 add('Madrepora spicifera distance LOD · '+n,'Smithsonian Institution / NMNH','https://3d-api.si.edu/voyager/3d_package:debebbb8-f7ee-4a6d-941c-12ea01dec71a','CC0-1.0',['models/'+n+'.glb'],'Simplification of the original credited scan.','https://www.si.edu/openaccess/faq')
for n in ['fir-canopy','fir-canopy-far']:
 add('Coverage-preserving fir LOD · '+n,'Rob Tuytel, Rico Cilliers','https://polyhaven.com/a/fir_tree_01','CC0-1.0',['models/'+n+'.glb'],'Whole disconnected original needle components sampled spatially; thin axes widened for distance pixel coverage. This is a derived LOD of existing geometry, not generated tree geometry. Original photographic PBR retained.','https://polyhaven.com/license')
for n in ['tree_small_02-canopy','tree_small_02-canopy-far']:
 add('Coverage-preserving broadleaf LOD · '+n,'Rico Cilliers','https://polyhaven.com/a/tree_small_02','CC0-1.0',['v2/models/'+n+'.glb'],'Whole original leaf clusters sampled rather than deleting foliage through global simplification. Leaf cluster size adjusted for distance pixel coverage; original trunk and photographic textures retained. Scene height is an artistic canopy scale, not site botanical measurement.','https://polyhaven.com/license')
for n in ['coral-reef','coral-reef-far']:
 add('Madrepora scanned reef LOD · '+n,'Smithsonian Institution / NMNH','https://3d-api.si.edu/voyager/3d_package:debebbb8-f7ee-4a6d-941c-12ea01dec71a','CC0-1.0',['models/'+n+'.glb'],'Existing scanned specimen simplified for near/far reef patches; source textures retained. Skeletal specimen, not a living colony survey.','https://www.si.edu/openaccess/faq')
for n in ['branching-coral-mid','branching-coral-far']:
 add('Acropora scanned reef LOD · '+n,'Smithsonian Institution / NMNH','https://3d-api.si.edu/voyager/3d_package:31d1de41-2c76-46bd-8484-afb32e969431','CC0-1.0',['v2/models/'+n+'.glb'],'Original skeletal scan simplified for LOD; no generated geometry or colour.','https://www.si.edu/openaccess/faq')
dinacon=json.load(open(root/'v2/provenance/dinacon-scans.json'))
for r in dinacon['records']:
 add('Dinacon 2025 underwater scan · '+r['title'],r['author']+'; repository copyright Kyle Chisholm',r['source'],'MIT',r['paths'],r['notes']+' Publisher repository root MIT applies without separately stated asset terms; original notice retained in dinacon-LICENSE.txt. Original file SHA-256: '+r['originalSha256'],r['licenseUrl'])
add('Dina3D repository license and scan catalogue','Kyle Chisholm / named Dinacon 2025 scanners','https://github.com/Reobos/Dina3D','MIT',['v2/provenance/dinacon-LICENSE.txt','v2/provenance/dinacon-scans.json'],'Original MIT notice preserved verbatim; per-scan source and named author in provenance.','https://github.com/Reobos/Dina3D/blob/main/LICENSE')
faunaRoot=root/'v2/provenance/fauna'
fauna=json.load(open(faunaRoot/'manifest.json'))
for animal in fauna['records']:
 name=animal['id'];publisher=animal['source'];mirror=animal['mirror'];assert publisher['license']['slug']=='by'
 add('Wildlife model · '+publisher['name'],publisher['user']['displayName']+'; web optimization by paprika3D',publisher['viewerUrl'],'CC-BY-4.0',[animal['file'],'v2/provenance/fauna/'+name+'-source.json','v2/provenance/fauna/'+name+'-mirror.json'],'Existing artist model and original textures, morph/skeletal clips retained when provided. Normalized to approximate natural scale. Static models remain grounded; no synthesized animal sound. Source-verified CC BY, mirrored file: '+mirror['glb_url']+' Attribution: '+mirror['attribution'],publisher['license']['url'])
turtle=json.load(open(faunaRoot/'sea-turtle-source.json'));assert turtle['license']['slug']=='by'
add('Sea Turtle · original swimming animation',turtle['user']['displayName'],turtle['viewerUrl'],'CC-BY-4.0',['v2/models/sea-turtle.glb','v2/provenance/fauna/sea-turtle-source.json','v2/provenance/fauna/sea-turtle-license.txt','v2/provenance/fauna/sea-turtle-import.json'],'Existing sculpted, textured and rigged model by Eloi. Original 120-frame swimming cycle retained; original PBR source textures reduced to 1k and geometry packed with Meshopt. Mirror source license preserved. Body and swimming model do not imply a local recorded individual.','https://creativecommons.org/licenses/by/4.0/')
models=json.load(open('.asset-cache/metadata/models.json'))
for a in json.load(open(root/'v2/textures/opacity-credits.json')):
 id=a['id'].replace('-opacity','');add(a['name'],', '.join(models.get(id,{}).get('authors',{}))or a['author'],a['source'],a['license'],[a['path']],a['modifications']+' Original download: '+a['sourceFile'],a['licenseUrl'])
sky=json.load(open(root/'v2/environments/sky-provenance.json'))
add('Kloppenheim 06 PureSky · 2k HDRI',', '.join(sky['asset']['authors']),sky['source'],'CC0-1.0',['v2/environments/sky.hdr','v2/environments/sky-provenance.json'],'Original real photographic HDRI. PMREM lighting, photographic sky and slow atmospheric rotation; brightness changes with visual day/night.','https://polyhaven.com/license')
terrainManifest=json.load(open(root/'v2/terrain/provenance.json'))
for t in terrainManifest['entries']:
 path='v2/'+t['path'];note=t.get('modifications','')
 if path.endswith('/coast.json') and 'Connected western sea-datum plateau' not in note:note+=' Connected western sea-datum plateau (~1.219m in Mapzen) filled with actual NOAA ETOPO1 negative depths. Land outside that connected plateau preserved. Coarse mixed-source coastline, not a local bathymetric survey.'
 add(t['name'],t['author'],t['source'],t['license'],[path],note,t.get('licenseURL',''))
 t['sha256']=files([path])[0]['sha256'];t['bytes']=files([path])[0]['bytes']
 if path.endswith('/coast.json'):
  actual=json.load(open(root/path));t['min']=actual['min'];t['max']=actual['max'];t['modifications']=note;t['additionalSource']='NOAA ETOPO1 / Open Topo Data; see coast.json bathymetryFill'
(root/'v2/terrain/provenance.json').write_text(json.dumps(terrainManifest,ensure_ascii=False,indent=2))
life=json.load(open(root/'life/provenance.json'))
add('GBIF Life View stratified observation snapshot','Original observers and dataset publishers via GBIF',life['source'],'Per record: CC0-1.0 / CC-BY-4.0',['life/observations.json','life/provenance.json'],f"{life['observationCount']} actual coordinate records, {life['speciesCount']} unique species keys. Stratified exhibition sample, not global totals, abundance or population density. All queries, taxonomy and marine-survey provenance preserved.",'https://www.gbif.org/terms')
for p in life['photos']:add(p['scientificName']+' · GBIF '+str(p['occurrenceKey']),p['author'],p['sourceUrl'],p['license'],[p['path']],p['modifications']+' Original photograph: '+p['source'],p['license'])
add('GBIF regional offline expansion cache','Original observers and dataset publishers via GBIF','https://techdocs.gbif.org/en/openapi/v1/occurrence','Per record: CC-BY-4.0',['species/regional-v2.json'],'Unmodified record identifiers, coordinates, scientific names, dataset/source and media licenses. May overlap global snapshot; not a population census.','https://www.gbif.org/terms')
# Metadata carries already-listed authors/licenses; a missing natural asset is an error.
covered={f['path']for a in assets for f in a['files']};remaining=[]
for p in root.rglob('*'):
 if not p.is_file():continue
 rel=str(p.relative_to(root))
 if rel=='credits.json'or rel in covered:continue
 if p.suffix.lower()not in ['.json','.md','.txt']:raise RuntimeError('Uncredited natural asset: '+rel)
 remaining.append(rel)
if remaining:add('Source manifests and model specifications','A Living Earth maintainers; original source authors credited above','https://www.gbif.org/terms','Metadata; source-specific terms retained',remaining,'Attribution/provenance records and source model measurements, not newly generated natural assets.')
for a in assets:a['files']=files([f['path']for f in a['files']])
result={**base,'version':'2.0.0','date':'2026-11-29','assets':assets};(root/'credits.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
lines=['# A Living Earth 2.0 · 素材与数据来源','', '新增素材均来自真实摄影、现成模型、原始野外录音和公开观测数据。模型摆放与动画为生态视觉表达，不是当地逐物种科学复原；观测坐标来自原始记录，没有随机填充。海洋模型是独立视觉素材，NOAA 座头鲸录音没有绑定为蓝鲸模型的叫声。','', '机器可读逐文件清单、原始 URL、作者、许可、修改记录与 SHA-256：[public/assets/credits.json](public/assets/credits.json)。','',f"Life View：{life['observationCount']} 条真实观测、{life['speciesCount']} 个唯一 speciesKey；分层样本，不是全球全量或种群数量。",'']
for a in assets:
 lines += [f"## {a['name']}",'',f"{a['author']} · [{a['license']}]({a.get('licenseUrl')or a['source']}) · [原始来源]({a['source']})",'',a.get('notes',''),'', '文件：'+', '.join(f['path']for f in a['files']),'']
lines+=['## 在线服务','', 'Esri World Imagery 遵循 Esri 服务条款，保留动态署名；未打包在线 Esri 影像瓦片。Cesium World Terrain 使用用户 ion 授权并保留署名。Open-Meteo / GeoNames 地名服务使用 CC BY 4.0。NASA Blue Marble 为本地低分辨率备份。','', '基础开源依赖 Three.js、React、React DOM、Meshopt（MIT），CesiumJS（Apache-2.0）、Lucide（ISC），许可证随 public/licenses/ 分发。Abyssal Garden 仅作视觉研究，未复制其程序生物或合成声音。']
text='\n'.join(lines)+'\n';pathlib.Path('ASSET_CREDITS.md').write_text(text);pathlib.Path('public/ASSET_CREDITS.md').write_text(text)
h=html.escape
sections=[]
for title,anchor,rows in [('录音','recordings',[a for a in assets if any(f['path'].endswith(('.mp3','.wav'))for f in a['files'])]),('模型、材质与数据','sources',[a for a in assets if not any(f['path'].endswith(('.mp3','.wav'))for f in a['files'])])]:
 part=[f'<section id="{anchor}"><h2>{title}</h2>']
 for a in rows:part.append(f'<article><h3><a href="{h(a["source"])}">{h(a["name"])}</a></h3><p>{h(str(a["author"]))} · <a href="{h(a.get("licenseUrl")or a["source"])}">{h(a["license"])}</a></p><p class="note">{h(a.get("notes",""))}</p></article>')
 part.append('</section>');sections.append(''.join(part))
page='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport"content="width=device-width,initial-scale=1"><title>素材与录音来源 · A Living Earth 2.0</title><style>body{background:#101d1c;color:#d4dfd1;font:14px/1.9 system-ui,sans-serif;max-width:780px;margin:60px auto;padding:0 24px}h1{font:30px Georgia,serif}h2{font-size:21px;margin:50px 0 20px}h3{font-size:14px;font-weight:500;margin:0}p{margin:8px 0}.note{font-size:12px;color:#8ea896}a{color:#c0d4ae;text-underline-offset:4px}article{padding:20px 0;border-bottom:1px solid #bdd1b519}nav{display:flex;gap:25px;margin:30px 0}section{scroll-margin-top:25px}small{color:#8ea896}</style><h1>素材与录音来源</h1><small>A Living Earth 2.0 · 2026-11-29</small><p>真实地形与自然素材组成的可探索场景，非原址逐物种科学复原。生命分布采用真实观测坐标，不代表种群数量。异地野外录音保留采录地，动物模型与录音不作个体对应。</p><nav><a href="#recordings">录音</a><a href="#sources">模型与数据</a><a href="/assets/credits.json">完整清单</a></nav>'''+''.join(sections)+'<p><a href="/ASSET_CREDITS.md">版权清单 Markdown</a></p></html>'
pathlib.Path('public/credits.html').write_text(page)
print('2.0 credits:',len(assets),'entries;',len({f['path']for a in assets for f in a['files']}),'unique files')
