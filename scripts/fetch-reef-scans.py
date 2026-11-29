"""Dinacon 2025 original underwater scans from the publishers' MIT repository.
Preserve named scanner attribution and the repository license. No synthetic textures.
"""
import pathlib,json,subprocess,concurrent.futures
base=pathlib.Path('.asset-cache/dinacon');base.mkdir(parents=True,exist_ok=True)
items=['acropora_cytherea_anten','porites_lutea_anten','favia_komang','sponge_4_anten','pincushion_starfish_komang','lobophytum_komang']
catalogue=pathlib.Path('.asset-cache/dinacon-models.json')
rows=json.load(open(catalogue)) if catalogue.exists() else json.load(open('public/assets/v2/provenance/dinacon-scans.json'))['records']
licensePath=pathlib.Path('.asset-cache/dinacon-license.txt')
if not licensePath.exists():
 subprocess.run(['curl','-fLsS','https://raw.githubusercontent.com/Reobos/Dina3D/main/LICENSE','-o',str(licensePath)],check=True)
assert 'MIT License' in licensePath.read_text()
def fetch(n):
 row=next(x for x in rows if x['id']==n)
 for file,target in [(row['source'],base/(n+'.glb')),(row['poster'],base/(n+'.png'))]:
  if not target.exists():subprocess.run(['curl','-fLsS','--retry','2','--connect-timeout','15',file if file.startswith('https://') else 'https://scan3d.dinacon.org/'+file,'-o',str(target)],check=True)
 print(n,(base/(n+'.glb')).stat().st_size,flush=True)
 return row
with concurrent.futures.ThreadPoolExecutor(5)as ex:found=list(ex.map(fetch,items))
(base/'source-records.json').write_text(json.dumps(found,indent=2))
