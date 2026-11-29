import json,pathlib,subprocess,concurrent.futures
BASE=pathlib.Path('public/assets/v2');info=json.load(open(BASE/'model-info.json'))
JOBS=[]
for name in ['jacaranda_tree','tree_small_02','island_tree_02','quiver_tree_01']:
 for suffix,target,error in [('mid',24000 if name!='quiver_tree_01' else 16000,.01),('lod',3000,.04)]:JOBS.append((name,suffix,target,error))
def build(job):
 name,suffix,target,error=job;src=BASE/'models'/(name+'.glb');dest=BASE/'models'/(name+'-'+suffix+'.glb');ratio=min(1,target/info[name]['triangles'])
 subprocess.run(['npx','--no-install','gltf-transform','optimize',str(src),str(dest),'--compress','meshopt','--texture-size','1024','--simplify-ratio',str(ratio),'--simplify-error',str(error)],check=True,stdout=subprocess.DEVNULL)
 print('LOD',name,suffix,dest.stat().st_size,flush=True)
 return (name,suffix,target,ratio,dest)
with concurrent.futures.ThreadPoolExecutor(3) as ex:results=list(ex.map(build,JOBS))
p=BASE/'credits.json';j=json.load(open(p));ids={f'{name}-{suffix}' for name,suffix,*_ in results};j['assets']=[a for a in j['assets'] if a['id'] not in ids]
for name,suffix,target,ratio,dest in results:
 source=next(a for a in j['assets'] if a['id']==name);a={k:v for k,v in source.items() if k not in ['files','bytes','sha256']};a.update({'id':name+'-'+suffix,'name':name+' '+suffix.upper()+' LOD','path':str(dest.relative_to('public')),'modifications':source['modifications']+f' Additional existing geometry simplification to target {target} triangles for distance LOD (ratio {ratio}).'});j['assets'].append(a)
json.dump(j,open(p,'w'),ensure_ascii=False,indent=2)
