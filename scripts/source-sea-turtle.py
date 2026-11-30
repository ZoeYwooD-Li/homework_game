import pathlib,subprocess,json,concurrent.futures,urllib.parse,hashlib,shutil
cache=pathlib.Path('.asset-cache/fauna-turtle');cache.mkdir(parents=True,exist_ok=True)
base='https://raw.githubusercontent.com/Emwi-zzz/3dEngine/main/models/fish/sea_turtle/'
def get(item):
 url,p=item;p.parent.mkdir(parents=True,exist_ok=True)
 if not p.exists():subprocess.run(['curl','-fLsS','--max-time','90','--retry','3',url,'-o',str(p)],check=True)
 return p
get(('https://api.sketchfab.com/v3/models/23dcb315dea44f5082b020b04710bd31',cache/'publisher.json'))
publisher=json.load(open(cache/'publisher.json'));assert publisher['license']['slug']=='by';assert publisher['isDownloadable']
get((base+'license.txt',cache/'license.txt'));assert '23dcb315dea44f5082b020b04710bd31' in (cache/'license.txt').read_text()
get((base+'scene.gltf',cache/'scene.gltf'));j=json.load(open(cache/'scene.gltf'));uris={r['uri'] for r in j.get('images',[])+j.get('buffers',[])if 'uri'in r and not r['uri'].startswith('data:')}
with concurrent.futures.ThreadPoolExecutor(5)as ex:list(ex.map(get,[(base+urllib.parse.quote(u),cache/u)for u in uris]))
out=pathlib.Path('public/assets/v2/models/sea-turtle.glb');subprocess.run(['npx','--no-install','gltf-transform','optimize',str(cache/'scene.gltf'),str(out),'--compress','meshopt','--texture-size','1024','--simplify','false'],check=True,stdout=subprocess.DEVNULL)
p=pathlib.Path('public/assets/v2/provenance/fauna');shutil.copy(cache/'publisher.json',p/'sea-turtle-source.json');shutil.copy(cache/'license.txt',p/'sea-turtle-license.txt')
(p/'sea-turtle-import.json').write_text(json.dumps({'source':publisher['viewerUrl'],'mirror':base,'author':publisher['user']['displayName'],'license':'CC-BY-4.0','modifications':'Existing textured and rigged sea turtle; original swimming animation retained. Meshopt compression and original PBR textures resized to 1k. No AI geometry or texture generation.','sourceGltfSha256':hashlib.sha256((cache/'scene.gltf').read_bytes()).hexdigest()},indent=2))
print('Sea turtle ready',out.stat().st_size)
