"""Fill only confirmed Mapzen sea/no-bathy pixels with sampled NOAA ETOPO1 depths."""
import json,pathlib,math,subprocess
p=pathlib.Path('public/assets/v2/terrain/coast.json');j=json.load(open(p));origin=pathlib.Path('.asset-cache/v2-terrain/coast-original.json')
if not origin.exists():origin.write_text(json.dumps(j))
else:j=json.load(open(origin))
lat,lon=j['lat'],j['lon'];size=j['size'];coords=[]
for z in range(9):
 for x in range(9):coords.append(f'{lat-(z/8-.5)*size/111320},{lon+(x/8-.5)*size/(111320*math.cos(math.radians(lat)))}')
source='https://api.opentopodata.org/v1/etopo1?locations='+'|'.join(coords)+'&interpolation=bilinear';cache=pathlib.Path('.asset-cache/v2-terrain/coast-etopo.json')
if not cache.exists():cache.write_bytes(subprocess.check_output(['curl','-fLsS','--retry','2',source]))
d=json.load(open(cache));assert d['status']=='OK';values=[r['elevation'] for r in d['results']];assert all(v is not None for v in values);h=j['heights'];changed=0
# The original land mosaic encodes its connected western sea plateau at 1.219m
# (rather than at 0m). Infer that exact flat datum from the west edge, not noise.
from collections import Counter,deque
seaDatum=Counter(round(row[0],3) for row in h).most_common(1)[0][0]
queue=deque((z,0)for z in range(len(h))if abs(h[z][0]-seaDatum)<.06);sea=set(queue)
while queue:
 z,x=queue.popleft()
 for dz,dx in [(1,0),(-1,0),(0,1),(0,-1)]:
  zz,xx=z+dz,x+dx
  if 0<=zz<len(h)and 0<=xx<len(h[0])and (zz,xx)not in sea and abs(h[zz][xx]-seaDatum)<.06:sea.add((zz,xx));queue.append((zz,xx))

for z,row in enumerate(h):
 for x,v in enumerate(row):
  if v>0 and (z,x)not in sea:continue
  fx=x/(len(row)-1)*8;fz=z/(len(h)-1)*8;ix=min(7,int(fx));iz=min(7,int(fz));a,b=fx-ix,fz-iz;depth=(values[iz*9+ix]*(1-a)+values[iz*9+ix+1]*a)*(1-b)+(values[(iz+1)*9+ix]*(1-a)+values[(iz+1)*9+ix+1]*a)*b
  if depth<0:row[x]=round(min(v,depth),3);changed+=1
j['min']=min(map(min,h));j['max']=max(map(max,h));j['bathymetryFill']={'dataset':'NOAA ETOPO1','source':'https://www.opentopodata.org/datasets/etopo1/','license':'Public Domain (NOAA)','resolution':'1 arc-minute (roughly 1.8km); interpolation adds no detail','sampleLocations':coords,'sampleElevations':values,'changedPixels':changed,'rule':'Original negative pixels plus the connected western flat sea datum (~'+str(seaDatum)+'m) filled only where ETOPO1 is negative. Non-sea positive land elevations remain unchanged. Coastline follows a coarse mixed-source approximation.'};j['note']+=' Negative sea pixels filled with real coarse ETOPO1 depths. Not a reef survey.';p.write_text(json.dumps(j,separators=(',',':')));print('Coastal pixels filled:',changed,'minimum',j['min'])
