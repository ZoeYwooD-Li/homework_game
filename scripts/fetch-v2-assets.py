"""A Living Earth 2.0 licensed asset acquisition. Requires curl, ffmpeg, node/npm.
All natural geometry/textures/audio come from credited existing sources.
"""
import json,subprocess,pathlib,concurrent.futures,hashlib,re,html,datetime
BASE=pathlib.Path('public/assets/v2');CACHE=pathlib.Path('.asset-cache/v2');DATE='2026-11-29'
MODELS=[
 ('jacaranda_tree',.12,'rainforest,savanna; broadleaf canopy, natural study, not site/species reconstruction'),
 ('grass_bermuda_01',.4,'savanna,forest,wetland,alpine; grass clump'),
 ('shrub_02',.65,'forest,rainforest,wetland; understory'),
 ('calathea_orbifolia_01',1,'rainforest; broad tropical understory leaves'),
 ('dead_tree_trunk',.6,'forest,rainforest,wetland; fallen wood'),
 ('rock_face_02',1,'alpine,ocean,coast; rock faces'),
 ('quiver_tree_01',.45,'desert; arid succulent tree'),
 ('crystalline_iceplant',1,'coast,desert; low coastal succulent groundcover'),
 ('namaqualand_rocks_01',.7,'desert,alpine,savanna; small scanned rocks'),
 ('wild_rooibos_bush',.7,'savanna,desert; dry shrub'),
 ('island_tree_02',.09,'coast,savanna,rainforest; broad wind-shaped coastal canopy'),
 ('tree_small_02',.09,'wetland,forest; small branching tree'),
 ('grass_medium_02',.10,'wetland,grassland; tall meadow grass clump, not a botanical reed model')]
def get(url,path):
 path=pathlib.Path(path);path.parent.mkdir(parents=True,exist_ok=True)
 if not path.exists():subprocess.run(['curl','-fLsS','--retry','3','--connect-timeout','20',url,'-o',str(path)],check=True)
 return path
def fetchmodel(item):
 name,ratio,usage=item;files=json.load(open(get('https://api.polyhaven.com/files/'+name,CACHE/(name+'-files.json'))));d=files['gltf']['1k']['gltf'];folder=CACHE/name
 jobs=[(d['url'],folder/(name+'.gltf'))]+[(v['url'],folder/k) for k,v in d['include'].items()]
 with concurrent.futures.ThreadPoolExecutor(5) as ex:list(ex.map(lambda p:get(*p),jobs))
 gltf=json.load(open(folder/(name+'.gltf')));roots=gltf['scenes'][gltf.get('scene',0)]['nodes'];preferred={'grass_bermuda_01':'grass_bermuda_01_seedling_d','grass_medium_02':'grass_medium_02_e'}
 gltf['scenes'][gltf.get('scene',0)]['nodes']=[next((i for i in roots if gltf['nodes'][i].get('name')==preferred.get(name)),roots[0])]
 print('SOURCE',name,'roots',[gltf['nodes'][i].get('name') for i in roots],'materials',[m.get('name') for m in gltf.get('materials',[])],flush=True)
 # Exclude pots if the source has a separate pot primitive; no replacement geometry.
 for mesh in gltf.get('meshes',[]):
  mesh['primitives']=[p for p in mesh['primitives'] if not re.search(r'pot|planter',gltf.get('materials',[{}])[p.get('material',0)].get('name',''),re.I)]
 json.dump(gltf,open(folder/'selected.gltf','w'))
 out=BASE/'models'/(name+'.glb');out.parent.mkdir(parents=True,exist_ok=True)
 if not out.exists():subprocess.run(['npx','--no-install','gltf-transform','optimize',str(folder/'selected.gltf'),str(out),'--compress','meshopt','--texture-size','1024','--simplify-ratio',str(ratio),'--simplify-error','.001'],check=True,stdout=subprocess.DEVNULL)
 print('MODEL',name,out.stat().st_size,flush=True)
 return {'id':name,'name':name,'author':', '.join(MODEL_META[name]['authors']),'source':'https://polyhaven.com/a/'+name,'license':'CC0-1.0','licenseUrl':'https://polyhaven.com/license','usage':usage,'path':str(out.relative_to('public')),'downloadDate':DATE,'modifications':f'Selected existing source variant {gltf["nodes"][gltf["scenes"][gltf.get("scene",0)]["nodes"][0]].get("name")}, geometry simplification ratio {ratio}, 1k textures, meshopt compression; separate pot primitives excluded when present. No generated replacement geometry.'}
if __name__=='__main__':
 MODEL_META=json.load(open(get('https://api.polyhaven.com/assets?t=models',CACHE/'models-metadata.json')))
 with concurrent.futures.ThreadPoolExecutor(3) as ex:models=list(ex.map(fetchmodel,MODELS))
 manifest={'date':DATE,'assets':models};p=BASE/'credits.json'
 if p.exists():
  old=json.load(open(p));manifest['assets']+= [a for a in old['assets'] if a['id'] not in {m['id'] for m in models}]
 for a in manifest['assets']:
  fs=[]
  for path in a.get('paths',[a.get('path')]):
   if path:
    f=pathlib.Path('public')/path;fs.append({'path':path,'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()})
  a['files']=fs
  if len(fs)==1:a['bytes']=fs[0]['bytes'];a['sha256']=fs[0]['sha256']
 json.dump(manifest,open(p,'w'),indent=2,ensure_ascii=False)
