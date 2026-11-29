"""Complementary verified real field recordings, photographic PBR and HDRI for v2."""
import pathlib,json,subprocess,concurrent.futures,re,hashlib,shutil,html
BASE=pathlib.Path('public/assets/v2');CACHE=pathlib.Path('.asset-cache/v2');DATE='2026-11-29'
def get(url,p):
 p=pathlib.Path(p);p.parent.mkdir(exist_ok=True,parents=True)
 if not p.exists():
  args=['curl','-fLsS','--retry','3','--connect-timeout','20']
  if p.name.endswith('-original.mp3'):args+=['--range','0-4194303']
  subprocess.run(args+[url,'-o',str(p)],check=True)
 return p
assets=[]
TEXTURES=[('grass_ground','savanna,wetland,forest; meadow ground'),('brown_mud_03','wetland; mud bank'),('coast_sand_03','desert,coast; sand'),('rocky_terrain_02','alpine; rocky ground'),('snow_03','alpine; snow'),('withered_grass','savanna; dry meadow ground')]
def texture(item):
 name,usage=item;d=json.load(open(get('https://api.polyhaven.com/files/'+name,CACHE/(name+'-files.json'))));files=[]
 for label,key in [('color','Diffuse'),('normal','nor_gl'),('arm','arm')]:
  path=BASE/'textures'/(name+'-'+label+'.jpg');get(d[key]['1k']['jpg']['url'],path);files.append(str(path.relative_to('public')))
 meta=json.load(open(CACHE/'textures-metadata.json'))[name]
 return {'id':name,'name':name,'author':', '.join(meta['authors']),'source':'https://polyhaven.com/a/'+name,'license':'CC0-1.0','licenseUrl':'https://polyhaven.com/license','usage':usage,'paths':files,'downloadDate':DATE,'modifications':'Original 1k PBR diffuse, OpenGL normal and packed AO/roughness/metallic maps. No AI texture generation.'}
SOUNDS=[
 ('rainforest','felix.blume',408650,'Tinamu Tao singing in the Amazonian Rainforest','Tefé, Amazonas, Brazil; 3°39′10″S 64°57′31″W','rainforest; real bird, crickets, light thunder',0,90),
 ('rain','INNORECORDS',457447,'Rain Sound and Rainforest.mp3','Original page does not specify exact location','rainforest,forest,wetland; real post-rain drops on ferns',10,90),
 ('savanna','flumpytripod',845415,'Dry Grasses in Wind','Southern Ohio, United States','savanna,grassland; dry grass wind; representative recording, not Tanzanian site recording',0,35),
 ('alpine','kyles',454092,'mountain wind heavy strong gusts Swiss Alps.flac','Swiss Alps, Switzerland','alpine; real mountain wind',10,90),
 ('wetland','bmacphail',569543,'Many Frogs at Night in Marsh.wav','Vancouver, Canada','wetland; real marsh frogs at sundown; not Polish site recording',0,60),
 ('desert','Benbojangles',457159,'Desert binaural Wind.WAV','La Oliva, Fuerteventura, Canary Islands, Spain','desert; real wind and sand; not Namib site recording',30,90),
 ('coast','felix.blume',500171,'Sea waves on the beach, some seagulls in background','Caleta Portales, Valparaíso, Chile','coast; real waves and distant seabirds; not Monterey site recording',10,90),
 ('stream','caquet',486299,'water flows creek','Rigi Klösterli, Schwyz, Switzerland','alpine,forest,wetland; real flowing creek',5,80),
 ('rainforest-night','sethlind',332722,'Costa Rica cloud forest at night.wav','Monteverde, Costa Rica; December 2015','rainforest; real regional cloud-forest night insects and birds',0,90),
 ('savanna-night','AugustSandberg',202876,'African savanna 2.wav','Masai Mara National Park, Siana, Narok, Kenya','savanna; real African night wildlife and crickets; regional habitat recording, not Serengeti original site',0,90)]
def sound(item):
 name,user,key,title,location,usage,start,duration=item;source=f'https://freesound.org/people/{user}/sounds/{key}/';page=get(source,CACHE/(str(key)+'-source.html')).read_text();
 if 'creativecommons.org/publicdomain/zero/1.0' not in page:raise ValueError('CC0 not verified '+source)
 urls=re.findall(r'https://cdn.freesound.org[^"<> ]+hq.mp3',page)
 if not urls:raise ValueError('No public HQ preview '+source)
 url=html.unescape(urls[0]);original=get(url,CACHE/(name+'-original.mp3'));out=BASE/'audio'/(name+'.mp3');out.parent.mkdir(parents=True,exist_ok=True)
 if not out.exists():subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-ss',str(start),'-i',str(original),'-t',str(duration),'-af',f'afade=t=in:st=0:d=0.8,afade=t=out:st={duration-.8}:d=0.8','-ac','1','-ar','44100','-b:a','128k',str(out)],check=True)
 print('AUDIO',name,flush=True)
 return {'id':name+'-audio','name':title,'author':user,'source':source,'license':'CC0-1.0','licenseUrl':'https://creativecommons.org/publicdomain/zero/1.0/','usage':usage,'recordingLocation':location,'path':str(out.relative_to('public')),'downloadDate':DATE,'originalFile':url,'modifications':f'Excerpt of author public HQ MP3, start {start}s, up to {duration}s, original speed, mono 44.1kHz/128kbps, 0.8s edge fades; no generated or synthetic animal audio.'}
if __name__=='__main__':
 get('https://api.polyhaven.com/assets?t=textures',CACHE/'textures-metadata.json')
 with concurrent.futures.ThreadPoolExecutor(4) as ex:assets+=list(ex.map(texture,TEXTURES))
 with concurrent.futures.ThreadPoolExecutor(4) as ex:assets+=list(ex.map(sound,SOUNDS))
 name='forest_slope';d=json.load(open(get('https://api.polyhaven.com/files/'+name,CACHE/(name+'-files.json'))));hdri=d['hdri']['1k']['hdr'];out=BASE/'environments/nature.hdr';get(hdri['url'],out)
 meta=json.load(open(get('https://api.polyhaven.com/assets?t=hdris',CACHE/'hdris-metadata.json')))[name]
 assets.append({'id':'forest-hdri','name':name,'author':', '.join(meta['authors']),'source':'https://polyhaven.com/a/'+name,'license':'CC0-1.0','licenseUrl':'https://polyhaven.com/license','usage':'Natural photographic environment lighting/reflection via PMREM; visual sky may be rendered separately','path':str(out.relative_to('public')),'downloadDate':DATE,'modifications':'Original 1k HDR photographic environment; no generated image.'})
 p=BASE/'credits.json';old=json.load(open(p)) if p.exists() else {'date':DATE,'assets':[]};old['assets']=[a for a in old['assets'] if a['id'] not in {a['id'] for a in assets}]+assets
 for a in old['assets']:
  files=[]
  for path in a.get('paths',[a.get('path')]):
   if not path:continue
   f=pathlib.Path('public')/path;files.append({'path':path,'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()})
  a['files']=files
 json.dump(old,open(p,'w'),indent=2,ensure_ascii=False)
 print('Media ready',len(assets))
