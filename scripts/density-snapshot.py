import pathlib,subprocess,concurrent.futures,json
root=pathlib.Path('public/assets/density');jobs=[]
for name,key in [('plants',6),('birds',212),('mammals',359),('marine',733)]:
 for z in range(3):
  for x in range(2**z):
   for y in range(2**z):
    p=root/name/str(z)/str(x)/(str(y)+'.png');p.parent.mkdir(exist_ok=True,parents=True)
    u=f'https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}@1x.png?srs=EPSG:3857&style=classic.point&bin=hex&hexPerTile=32&taxonKey={key}'
    jobs.append((u,p))
def get(a):
 u,p=a
 if not p.exists():subprocess.run(['curl','-fLsS','--retry','2',u,'-o',str(p)],check=True)
with concurrent.futures.ThreadPoolExecutor(6) as ex:list(ex.map(get,jobs))
json.dump({'source':'GBIF Maps API','url':'https://techdocs.gbif.org/en/openapi/v2/maps','date':'2026-11-29','zoomLevels':[0,1,2],'taxonKeys':{'plants':6,'birds':212,'mammals':359,'marine':733},'note':'Marine layer covers Cetacea only. Occurrence records, not population density.'},open(root/'provenance.json','w'),indent=2)
print('Downloaded',len(jobs),'real density tiles')
