import pathlib,subprocess,json,concurrent.futures,hashlib,shutil
out=pathlib.Path('public/assets/v2/models');cache=pathlib.Path('.asset-cache/dinacon')
rows=json.load(open(cache/'source-records.json'));rows=[r for r in rows if r['id']!='coral_cliff']
def build(row):
 n=row['id'];p=cache/(n+'.glb')
 for suffix,ratio,resolution in [('reef',.055,2048),('reef-far',.008,512)]:
  dest=out/(n+'-'+suffix+'.glb')
  subprocess.run(['npx','--no-install','gltf-transform','optimize',str(p),str(dest),'--compress','meshopt','--texture-size',str(resolution),'--simplify-ratio',str(ratio),'--simplify-error','.008' if suffix=='reef' else '.03'],check=True,stdout=subprocess.DEVNULL)
 print('REEF',n,flush=True)
 return {**row,'source':row['source'] if row['source'].startswith('https://') else 'https://scan3d.dinacon.org/'+row['source'],'originalSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'license':'MIT','licenseUrl':'https://github.com/Reobos/Dina3D/blob/main/LICENSE','paths':['assets/v2/models/'+n+'-'+s+'.glb' for s in ['reef','reef-far']],'notes':'Original underwater photogrammetry from Les Village, Bali, Dinacon 2025. Names follow scanner catalogue, not a new taxonomic identification or Queensland survey. Source substrate retained and partly embedded in scene ground. Geometry simplified to near/far LOD; source photographic colours retained, no generated texture.'}
with concurrent.futures.ThreadPoolExecutor(3)as ex:records=list(ex.map(build,rows))
provenance=pathlib.Path('public/assets/v2/provenance');shutil.copy('.asset-cache/dinacon-license.txt',provenance/'dinacon-LICENSE.txt');(provenance/'dinacon-scans.json').write_text(json.dumps({'source':'https://github.com/Reobos/Dina3D','catalogue':'https://scan3d.dinacon.org/','licenseScope':'Repository root MIT license, no separate asset license stated by publisher. Original named scanners credited individually. License text redistributed unchanged.','records':records},ensure_ascii=False,indent=2))
