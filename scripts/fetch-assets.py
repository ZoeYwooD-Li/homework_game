"""Re-fetch licensed model/audio sources. Node/npm, curl and ffmpeg are required.
The game ships with all outputs; this is optional maintenance tooling.
"""
import json,subprocess,concurrent.futures,pathlib,shutil
ROOT=pathlib.Path('public/assets');CACHE=pathlib.Path('.asset-cache')
def get(url,path):
 path=pathlib.Path(path);path.parent.mkdir(parents=True,exist_ok=True)
 if not path.exists():subprocess.run(['curl','-fLsS','--retry','2',url,'-o',str(path)],check=True)
 return path
def ph(name):
 p=get('https://api.polyhaven.com/files/'+name,CACHE/(name+'-files.json'));d=json.load(open(p))['gltf']['1k']['gltf'];base=(CACHE if name=='fir_tree_01' else ROOT/'models')/name
 jobs=[(d['url'],base/(name+'.gltf'))]+[(v['url'],base/k) for k,v in d['include'].items()]
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:list(pool.map(lambda a:get(*a),jobs))
 print('Downloaded',name,flush=True)
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(ph,['fir_tree_01','fern_02','rock_moss_set_01','rock_face_01','nettle_plant','shrub_sorrel_01']))
 base=CACHE/'fir_tree_01';d=json.load(open(base/'fir_tree_01.gltf'));d['scenes'][0]['nodes']=[0];json.dump(d,open(base/'first.gltf','w'))
 def optimize(src,dest,ratio,error,compression='false'):
  subprocess.run(['npx','--no-install','gltf-transform','optimize',str(src),str(dest),'--compress',compression,'--texture-size','1024','--simplify-ratio',str(ratio),'--simplify-error',str(error)],check=True)
 optimize(base/'first.gltf',ROOT/'models/fir.glb',.04,.001)
 optimize(base/'first.gltf',CACHE/'fir-near.glb',.25,.001)
 optimize(CACHE/'fir-near.glb',ROOT/'models/fir-near-packed.glb',.5,.0005,'meshopt')
 get('https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/BarramundiFish/glTF-Binary/BarramundiFish.glb',ROOT/'models/fish.glb')
 get('https://3d-api.si.edu/content/document/3d_package:debebbb8-f7ee-4a6d-941c-12ea01dec71a/resources/usnm_244-100k-2048_std.glb',ROOT/'models/coral.glb')
 get('https://cdn.freesound.org/previews/723/723913_2008500-hq.mp3',ROOT/'audio/forest.mp3')
 get('https://www.fisheries.noaa.gov/s3/2023-04/Meno-song-NOAA-PAGroup-13-humpback-clip.mp3',ROOT/'audio/humpback.mp3')
 if not (ROOT/'audio/ocean.mp3').exists():
  meta=get('https://freesound.org/people/KaleidacousticsAudio/sounds/630436/',CACHE/'hydrophone-source.html')
  import re
  url=re.findall(r'https://cdn.freesound.org[^"<> ]+hq.mp3',meta.read_text())[0];original=get(url,CACHE/'hydrophone-original.mp3')
  subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-ss','20','-i',str(original),'-t','90','-af','afade=t=in:st=0:d=0.8,afade=t=out:st=89.2:d=0.8','-ac','1','-ar','44100','-b:a','128k',str(ROOT/'audio/ocean.mp3')],check=True)
 get('https://svs.gsfc.nasa.gov/vis/a010000/a012500/a012564/frames/5400x2700_2x1_60p/world.topo.2004-07.png',CACHE/'nasa-earth.png')
 from PIL import Image
 Image.open(CACHE/'nasa-earth.png').convert('RGB').save(ROOT/'environments/earth.jpg',quality=90)
 print('Complete; regenerate credits after any changed asset.')
