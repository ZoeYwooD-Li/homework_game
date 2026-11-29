import json,math,subprocess
lat,lon=-16.5,145.9;coords=[]
for z in range(9):
 for x in range(9):coords.append(f'{lat-(z/8-.5)*180/111320},{lon+(x/8-.5)*180/(111320*math.cos(math.radians(lat)))}')
u='https://api.opentopodata.org/v1/etopo1?locations='+'|'.join(coords)+'&interpolation=bilinear'
d=json.loads(subprocess.check_output(['curl','-fLsS',u]));assert d['status']=='OK';raw=[r['elevation'] for r in d['results']];assert all(v is not None for v in raw)
h=[]
for z in range(65):
 row=[]
 for x in range(65):
  gx,gz=x/8,z/8;ix,iz=min(7,int(gx)),min(7,int(gz));a,b=gx-ix,gz-iz
  row.append((raw[iz*9+ix]*(1-a)+raw[iz*9+ix+1]*a)*(1-b)+(raw[(iz+1)*9+ix]*(1-a)+raw[(iz+1)*9+ix+1]*a)*b)
 h.append(row)
json.dump({'lat':lat,'lon':lon,'size':180,'heights':h,'source':'https://api.opentopodata.org/v1/etopo1','dataset':'NOAA ETOPO1 (1 arc-minute), sampled through Open Topo Data; NOAA public domain','sampleLocations':coords,'sampleElevations':raw,'note':'Coarse global bathymetry, not local reef survey. Resampling adds no physical detail.'},open('public/assets/environments/ocean-dem.json','w'),indent=2)
print('Bathymetry',min(raw),max(raw))
