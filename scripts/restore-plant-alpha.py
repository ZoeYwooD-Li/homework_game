"""Restore the publishers' original opacity masks omitted by their JPEG glTF exports."""
import pathlib,json,subprocess,concurrent.futures
root=pathlib.Path('public/assets/v2/textures');cache=pathlib.Path('.asset-cache/v2');ids=['fir_tree_01','fern_02','grass_bermuda_01','grass_medium_02','jacaranda_tree','tree_small_02','island_tree_02','nettle_plant','shrub_sorrel_01','shrub_02','wild_rooibos_bush']
def fetch(n):
 p=cache/(n+'-files.json')
 if not p.exists():p.write_bytes(subprocess.check_output(['curl','-fLsS','https://api.polyhaven.com/files/'+n]))
 j=json.load(open(p));keys=[k for k in j if 'alpha' in k.lower()]
 if not keys:return None
 key=next((k for k in keys if 'leaves' in k),keys[0]);asset=j[key]['1k'].get('png',j[key]['1k'].get('jpg'));out=root/(n+'-alpha.png')
 subprocess.run(['curl','-fLsS',asset['url'],'-o',str(out)],check=True)
 return {'id':n+'-opacity','name':n+' original opacity mask','source':'https://polyhaven.com/a/'+n,'sourceFile':asset['url'],'author':'Poly Haven original asset authors (see model credit)','license':'CC0-1.0','licenseUrl':'https://polyhaven.com/license','path':str(out.relative_to('public')),'modifications':'Original 1k publisher opacity texture, unmodified. Restores alpha missing in JPEG diffuse exports.','usage':'Correct leaf/grass silhouettes and transparency.'}
with concurrent.futures.ThreadPoolExecutor(5) as ex:rows=[x for x in ex.map(fetch,ids) if x]
json.dump(rows,open(root/'opacity-credits.json','w'),ensure_ascii=False,indent=2);print('Original masks',len(rows))
# Mature atlas-based grass clump instead of a sparse seedling; preserve original geometry.
p=cache/'grass_bermuda_01';j=json.load(open(p/'grass_bermuda_01.gltf'));j['scenes'][0]['nodes']=[3];json.dump(j,open(p/'mature.gltf','w'))
subprocess.run(['npx','--no-install','gltf-transform','optimize',str(p/'mature.gltf'),'public/assets/v2/models/grass_bermuda_01.glb','--compress','meshopt','--texture-size','1024','--simplify','false'],check=True)
