import json,pathlib,hashlib,shutil
ROOT=pathlib.Path('public/assets');assets=[];date='2026-11-29'
def add(name,author,url,license,usage,paths,notes='',license_url=''):
 files=[]
 for path in paths:
  p=ROOT/path
  for f in ([p] if p.is_file() else sorted(p.rglob('*'))):
   if f.is_file():files.append({'path':str(f.relative_to(ROOT)),'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()})
 assets.append({'name':name,'author':author,'source':url,'license':license,'licenseUrl':license_url,'usage':usage,'downloadDate':date,'notes':notes,'files':files})
def metadata(kind):
 import subprocess
 p=pathlib.Path('.asset-cache/metadata')/(kind+'.json');p.parent.mkdir(parents=True,exist_ok=True)
 if not p.exists():p.write_bytes(subprocess.check_output(['curl','-fLsS','https://api.polyhaven.com/assets?t='+kind]))
 return json.loads(p.read_text())
models=metadata('models');textures=metadata('textures')
for name,usage,paths,notes in [
 ('fir_tree_01','森林树木',['models/fir.glb','models/fir-near-packed.glb'],'使用 A 变体；网格简化，近远 LOD；近处 Meshopt 压缩；实例摆放与轻微风动。'),
 ('fern_02','森林蕨类',['models/fern_02'],''),('rock_moss_set_01','森林和海底岩石',['models/rock_moss_set_01'],'水下使用为艺术组织，不宣称是当地岩石扫描。'),
 ('rock_face_01','海底岩石地表',['models/rock_face_01'],'旋转、缩放后组成岩石地表，非原址地貌。'),
 ('nettle_plant','森林林下植物',['models/nettle_plant'],''),('shrub_sorrel_01','森林地表植物',['models/shrub_sorrel_01'],'')]:
 v=models[name];add(name,', '.join(v['authors']),'https://polyhaven.com/a/'+name,'CC0-1.0',usage,paths,notes,'https://polyhaven.com/license')
for name,usage,prefix in [('forest_ground_04','森林地面 PBR','ground'),('aerial_beach_01','海底地面 PBR','sand')]:
 add(name,', '.join(textures[name]['authors']),'https://polyhaven.com/a/'+name,'CC0-1.0',usage,[f'environments/{prefix}-{k}.jpg' for k in ['color','normal','arm']],'1k 原始 PBR 材质。','https://polyhaven.com/license')
add('Barramundi Fish','Microsoft','https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/BarramundiFish','CC0-1.0','海底鱼群',['models/fish.glb'],'原模型保留；缩放、复制、按轨迹游动，不代表自然种群或实测行为。','https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/BarramundiFish/README.md')
add('Madrepora spicifera · USNM 244','Smithsonian Institution, National Museum of Natural History','https://3d-api.si.edu/voyager/3d_package:debebbb8-f7ee-4a6d-941c-12ea01dec71a','CC0-1.0','海底珊瑚骨骼标本扫描',['models/coral.glb','models/coral-provenance.json'],'Low-resolution 100k mesh；标本底座下沉、尺度调整及实例摆放。原始 CC0 元数据随 coral-provenance.json 保存。','https://www.si.edu/openaccess/faq')
add('Forest birds — ambient seamless loop','Magnesus','https://freesound.org/people/Magnesus/sounds/723913/','CC0-1.0','森林群落声景',['audio/forest.mp3'],'波兰森林冬季录音，采用作者公开 HQ MP3；不声称当前季节现场录音，也不逐种识别录音中的鸟。','https://creativecommons.org/publicdomain/zero/1.0/')
add('Underwater crackling sounds_Hydrophone.wav','KaleidacousticsAudio','https://freesound.org/people/KaleidacousticsAudio/sounds/630436/','CC0-1.0','海底环境声景',['audio/ocean.mp3'],'真实水听器录音，地点克罗地亚 Hvar 海湾。使用作者 HQ MP3 20–110 秒；原速单声道 44.1kHz / 128kbps 转码，两端各 0.8 秒淡化。作者称爆裂声可能来自枪虾，未经独立鉴定，不把它当作确定物种声音。不是昆士兰同期实录。','https://creativecommons.org/publicdomain/zero/1.0/')
add('Humpback whale song · Meno_song_NOAA_PAGroup_13','NOAA Passive Acoustics Group','https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals','Public Domain (US federal work)','海底个体鲸声',['audio/humpback.mp3'],'官方原始 MP3：https://www.fisheries.noaa.gov/s3/2023-04/Meno-song-NOAA-PAGroup-13-humpback-clip.mp3 。保持原片段，不合成、不变速。原页未指定采录地点，不标为昆士兰当地录音。无 NOAA 背书含义。','https://www.omao.noaa.gov/image-licensing-usage-info')
add('Blue Marble Next Generation · July 2004','NASA Earth Observatory / Reto Stöckli et al.','https://svs.gsfc.nasa.gov/vis/a010000/a012500/a012564/frames/5400x2700_2x1_60p/world.topo.2004-07.png','Public Domain (NASA)','本地全球地球影像',['environments/earth.jpg'],'原始 NASA 5400×2700 PNG 转 JPEG。不是实时卫星图，也不是全球米级影像。','https://www.nasa.gov/nasa-brand-center/images-and-media/')
add('Mapzen Terrarium DEM · forest crop','Mapzen / source elevation data contributors','https://registry.opendata.aws/terrain-tiles/','CC-BY-4.0 (Mapzen terrain tiles; underlying sources vary)','森林地表高程',['environments/forest-dem.json'],'52.72N,23.86E 附近 180m；保留原始瓦片 URL。重采样仅便于渲染，不增加测量分辨率。','https://github.com/tilezen/joerd/blob/master/docs/attribution.md')
add('ETOPO1 bathymetry samples','NOAA National Geophysical Data Center; API hosted by Open Topo Data','https://www.opentopodata.org/datasets/etopo1/','Public Domain (NOAA ETOPO1)','海底粗分辨率水深',['environments/ocean-dem.json'],'ETOPO1 1 arc-minute 数据；81 个采样值均为 −27m；插值不增加细节。原始高程、采样坐标、来源随文件保存。 DOI:10.7289/V5C8276M','https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ngdc.mgg.dem:316')
add('GBIF occurrence density tiles · offline snapshot','GBIF Secretariat and contributing publishers','https://techdocs.gbif.org/en/openapi/v2/maps','GBIF maps API / data user agreement','全球观测记录密度图降级',['density'],'2026-11-29 下载的真实瓦片 z0–2，共84张；taxonKey 6,212,359,733。海洋层为鲸豚。记录分布不是实际种群数量／密度。','https://www.gbif.org/terms')
records=json.load(open(ROOT/'species/observations.json'));photo_credits=[]
add('GBIF occurrence records · local snapshot','Original record publishers and observers, via GBIF','https://www.gbif.org/','Per record: CC0-1.0 or CC-BY-4.0','断网时物种观察',['species/observations.json'],str(len(records))+' 个分类单元快照。每条保留 key、datasetKey、datasetName、recordedBy、license、原始观测与媒体信息；需按各原记录许可使用。','https://www.gbif.org/terms')
for r in records:
 if not r.get('localPhoto'):continue
 m=r['media'][0];path=r['localPhoto'].replace('/assets/','');license='CC0-1.0' if '/publicdomain/zero/' in m.get('license','') else 'CC-BY-4.0'
 author=m.get('creator') or r.get('recordedBy') or 'See original occurrence observer'
 add(r['scientificName']+' · GBIF '+str(r['key']),author,m['identifier'],license,'物种观察照片',[path],f"观测与原始署名：https://www.gbif.org/occurrence/{r['key']} 。仅尺寸压缩至1280×960以内，无生成、内容替换。",m.get('license',''))
 photo_credits.append((r,author,license))
json.dump({'version':1,'date':date,'assets':assets,'onlineServices':[{'name':'Esri World Imagery','url':'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer','license':'Esri service terms; online use with provider attribution, not CC0, no tiles redistributed','terms':'https://www.esri.com/en-us/legal/terms/full-master-agreement'},{'name':'Cesium World Terrain / ion','url':'https://cesium.com/ion/','license':'Cesium ion account service terms; token authorization required; provider credits retained'},{'name':'Open-Meteo geocoding / GeoNames','url':'https://open-meteo.com/en/docs/geocoding-api','license':'CC-BY-4.0 / GeoNames attribution'}]},open(ROOT/'credits.json','w'),ensure_ascii=False,indent=2)
lines=['# 素材、声音与数据来源','',f'核验与下载日期：{date}。以下素材用于本项目自然探索习作；模型实例数不代表自然种群。逐文件 SHA-256、来源、修改与许可见 [credits.json](public/assets/credits.json)。','', '## 模型与材质','', '| 素材 | 作者 | 许可 | 使用 |','| --- | --- | --- | --- |']
for a in assets[:10]:lines.append(f"| [{a['name']}]({a['source']}) | {a['author']} | [{a['license']}]({a['licenseUrl']}) | {a['usage']} |")
lines+=['','## 录音','']
for a in assets[10:13]:lines += [f"### {a['name']}",'',f"作者：{a['author']} · [{a['license']}]({a['licenseUrl']}) · [原始来源]({a['source']})",'',a['notes'],'']
lines+=['## 地理数据与全球影像','']
for a in assets[13:17]:lines += [f"- [{a['name']}]({a['source']}) — {a['author']}；{a['license']}。{a['notes']}"]
lines+=['','在线影像：Esri World Imagery，保留 MapServer 返回的来源署名及 Cesium 显示的 Data attribution，遵循 [Esri 服务条款](https://www.esri.com/en-us/legal/terms/full-master-agreement)，不将在线影像瓦片打包再分发。地形：Cesium World Terrain，使用用户环境变量中的 ion 授权，遵循 [Cesium ion 条款](https://cesium.com/legal/terms-of-service/)。','', '地名搜索：Open-Meteo Geocoding / GeoNames，数据遵循 [CC BY 4.0](https://open-meteo.com/en/docs/geocoding-api)。','', '## 物种记录与照片','',f'本地保存 {len(records)} 条不同分类单元的 GBIF 观测记录。只纳入 CC0 / CC BY 记录；每条许可和原始数据集保存在 `public/assets/species/observations.json`。全球图层是观测记录分布，不是自然种群数量或实际种群密度。','', '| 本地照片 | 作者／观测者 | 许可 | 原始记录 |','| --- | --- | --- | --- |']
for r,author,license in photo_credits:lines.append(f"| {r['scientificName']} | {str(author).replace('|','/')} | {license} | [GBIF {r['key']}](https://www.gbif.org/occurrence/{r['key']}) |")
lines+=['','照片仅调整尺寸和 JPEG 质量。没有把 CC BY-NC、版权不明、未授权下载或 AI 生成的照片收入本地资产。在线照片也只展示明确 CC0 / CC BY 的媒体，并链接原始记录；照片署名随物种资料展示。','', '## 开源依赖与参考','', 'Three.js、React、React DOM 使用 MIT；CesiumJS 使用 Apache-2.0；Lucide 使用 ISC；Meshopt 使用 MIT。随分发保留的许可位于 `public/licenses/`。其他构建依赖见 package-lock.json。','', '[Abyssal Garden](https://github.com/Noniv/abyssal-garden) 使用 MIT；本项目仅研究其水下空间和光照组织，没有复制源码、几何资产或合成声音。','', '地形、水面、光束、粒子和近似焦散属于渲染与场景组织；自然植物、动物、岩石、照片、PBR 纹理与所有动物声音均来自以上真实素材来源，没有调用 AI 素材生成。']
text='\n'.join(lines)+'\n';pathlib.Path('ASSET_CREDITS.md').write_text(text);pathlib.Path('public/ASSET_CREDITS.md').write_text(text)
print('Credits:',len(assets),'assets,',len(photo_credits),'photos;',sum(len(a['files']) for a in assets),'files')

import html
h=html.escape
sections=[]
for title,chunk,anchor in [('模型与材质',assets[:10],'models'),('录音',assets[10:13],'recordings'),('地球与生态数据',assets[13:18],'data'),('照片',assets[18:],'photos')]:
 parts=[f'<section id="{anchor}"><h2>{h(title)}</h2>']
 for a in chunk:
  parts.append(f'<article><h3><a href="{h(a["source"])}">{h(a["name"])}</a></h3><p>{h(str(a["author"]))} · <a href="{h(a["licenseUrl"] or a["source"])}">{h(a["license"])}</a></p><p class="note">{h(a["notes"])}</p></article>')
 parts.append('</section>');sections.append(''.join(parts))
page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>素材与录音来源 · A Living Earth</title><style>body{background:#101d1c;color:#d4dfd1;font:14px/1.9 system-ui,sans-serif;max-width:760px;margin:60px auto;padding:0 24px}h1{font:30px/1.5 Georgia,serif}h2{font-size:20px;margin:60px 0 24px}h3{font-size:14px;font-weight:500;margin:0}p{margin:7px 0}.note{font-size:12px;color:#8ea896}a{color:#c0d4ae;text-underline-offset:4px}article{padding:20px 0;border-bottom:1px solid #bdd1b519}nav{display:flex;gap:25px;margin:30px 0;font-size:13px}section{scroll-margin-top:30px}small{color:#8ea896}</style><h1>素材与录音来源</h1><small>2026-11-29 · A Living Earth</small><p>精选场景以真实素材搭建，非原址逐树、逐礁重建。观测记录不代表实际种群数量。</p><nav><a href="#models">模型</a><a href="#recordings">录音</a><a href="#data">数据</a><a href="#photos">照片</a></nav>'+''.join(sections)+'<p>在线影像：Esri World Imagery，保留服务署名，遵守 Esri 服务条款；地形：Cesium World Terrain / ion；地名：Open-Meteo / GeoNames。</p><p><a href="/assets/credits.json">完整逐文件清单与校验值</a> · <a href="/ASSET_CREDITS.md">版权清单 Markdown</a></p></html>'
pathlib.Path('public/credits.html').write_text(page)
