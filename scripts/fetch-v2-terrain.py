"""Fetch geographically registered, real DEM crops for Living Earth 2.0.
Requires Python 3, Pillow and curl. No synthetic relief is introduced.
"""
from __future__ import annotations
import concurrent.futures,datetime,hashlib,json,math,pathlib,re,subprocess,time
from PIL import Image

ROOT=pathlib.Path('public/assets/v2/terrain')
CACHE=pathlib.Path('.asset-cache/v2-terrain')
R=6378137.0
REGIONS={'forest':(52.72,23.86),'ocean':(-16.5,145.9),'rainforest':(10.43,-84.0),'savanna':(-2.35,34.83),'alpine':(46.58,7.95),'wetland':(53.55,22.65),'desert':(-24.72,15.3),'coast':(36.52,-121.94)}
DATE=datetime.datetime.now(datetime.timezone.utc).date().isoformat()
ROOT.mkdir(parents=True,exist_ok=True);CACHE.mkdir(parents=True,exist_ok=True)
ATTRIBUTION='https://github.com/tilezen/joerd/blob/master/docs/attribution.md'

def download(url,path):
 path=pathlib.Path(path);path.parent.mkdir(parents=True,exist_ok=True)
 if not path.exists():
  tmp=path.with_suffix(path.suffix+'.part')
  subprocess.run(['curl','-fLsS','--retry','3','--retry-delay','1','--max-time','45',url,'-o',str(tmp)],check=True)
  tmp.rename(path)
 return path

def location(lat,lon,x,z):
 # Equirectangular tangent approximation: at 40 km extent distortion is small.
 return lat-math.degrees(z/R),lon+math.degrees(x/(R*math.cos(math.radians(lat))))

def pixel(lat,lon,zoom):
 s=2**zoom*256
 return (lon+180)/360*s-.5,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*s-.5

def save(name,data):
 data['date']=DATE;data['min']=min(map(min,data['heights']));data['max']=max(map(max,data['heights']))
 path=ROOT/(name+'.json');path.write_text(json.dumps(data,separators=(',',':')))
 print(name,round(data['min'],2),round(data['max'],2),f'{path.stat().st_size/1024:.0f} KiB',flush=True)
 return path

def terrarium(name,lat,lon,size,n,zoom):
 coords=[];needed=set()
 for j in range(n):
  row=[]
  for i in range(n):
   la,lo=location(lat,lon,(i/(n-1)-.5)*size,(j/(n-1)-.5)*size);px,py=pixel(la,lo,zoom);ix,iy=math.floor(px),math.floor(py)
   row.append((ix,iy,px-ix,py-iy))
   for yy in [iy,iy+1]:
    for xx in [ix,ix+1]:needed.add((xx//256,yy//256))
  coords.append(row)
 def fetch_tile(t):
  x,y=t;url=f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{x}/{y}.png'
  p=download(url,CACHE/f'terrarium/{zoom}/{x}/{y}.png')
  headers=p.with_suffix('.headers')
  if not headers.exists():
   headers.write_bytes(subprocess.check_output(['curl','-fLsSI','--retry','2','--max-time','30',url]))
  im=Image.open(p).convert('RGB');assert im.size==(256,256)
  return t,im
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:tiles=dict(ex.map(fetch_tile,sorted(needed)))
 def height(x,y):
  im=tiles[(x//256,y//256)];r,g,b=im.getpixel((x%256,y%256));return r*256+g+b/256-32768
 heights=[]
 for row in coords:
  output=[]
  for x,y,a,b in row:
   h=(height(x,y)*(1-a)+height(x+1,y)*a)*(1-b)+(height(x,y+1)*(1-a)+height(x+1,y+1)*a)*b
   assert math.isfinite(h) and -12000<h<10000
   output.append(round(h,3))
  heights.append(output)
 urls=[f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{x}/{y}.png' for x,y in sorted(needed)]
 native=math.cos(math.radians(lat))*2*math.pi*R/(2**zoom*256)
 imagery=set()
 for x,y in sorted(needed):
  headers=(CACHE/f'terrarium/{zoom}/{x}/{y}.headers').read_text()
  for found in re.findall(r'^x-amz-meta-x-imagery-sources:\s*(.+)$',headers,re.I|re.M):imagery.update(v.strip() for v in found.strip().split(','))
 if name.startswith('alpine') or name.startswith('forest') or name.startswith('wetland'):
  dataset='Mapzen / Tilezen elevation mosaic; Europe: EU-DEM (Copernicus); global USGS SRTM/GMTED2010 where applicable'
 elif name.startswith('coast'):
  dataset='Mapzen / Tilezen elevation mosaic; USGS 3DEP/NED and SRTM/GMTED2010; NOAA ETOPO1 where available'
 else:dataset='Mapzen / Tilezen elevation mosaic; USGS/NASA SRTM and GMTED2010'
 return save(name,{'id':name,'lat':lat,'lon':lon,'size':size,'heights':heights,'source':'https://registry.opendata.aws/terrain-tiles/','sourceURLs':urls,'sourceImagerySources':sorted(imagery),'sourceDataset':dataset,'sourceResolution':{'tileZoom':zoom,'tilePixelMetres':round(native,2),'underlying':'Spatially variable source resolution, approximately 25–90 m land DEM; tile resampling adds no measurement precision.','gridSpacingMetres':size/(n-1)},'license':'Source-specific open terrain data licenses; USGS/NOAA public domain and Copernicus/EU-DEM attribution terms; retain attribution file.','licenseURL':ATTRIBUTION,'author':'Mapzen / Linux Foundation, USGS, NASA/NGA, European Union Copernicus and original contributors','coordinateSystem':'WGS84 local tangent approximation; x east, z south, metres; height metres relative sea level','note':'Real DEM crop. Adjacent source tiles sampled continuously; no edge clamping, artificial noise, or terrain amplification. Sea pixels in the land mosaic may be 0/no bathymetric detail; coastal data is not a reef survey.','missingSamples':0})

def interpolate(raw,n):
 m=len(raw);out=[]
 for j in range(n):
  row=[];gz=j/(n-1)*(m-1);iz=min(m-2,int(gz));b=gz-iz
  for i in range(n):
   gx=i/(n-1)*(m-1);ix=min(m-2,int(gx));a=gx-ix
   row.append(round((raw[iz][ix]*(1-a)+raw[iz][ix+1]*a)*(1-b)+(raw[iz+1][ix]*(1-a)+raw[iz+1][ix+1]*a)*b,3))
  out.append(row)
 return out

def ocean(name,lat,lon,size,n):
 # API is limited to 100 positions/request. 9×9 sparse samples are explicit.
 m=9;locations=[]
 for j in range(m):
  for i in range(m):
   la,lo=location(lat,lon,(i/(m-1)-.5)*size,(j/(m-1)-.5)*size);locations.append((round(la,7),round(lo,7)))
 url='https://api.opentopodata.org/v1/etopo1?locations='+'|'.join(f'{la},{lo}' for la,lo in locations)+'&interpolation=bilinear'
 p=download(url,CACHE/(name+'-etopo1.json'));data=json.loads(p.read_text());assert data.get('status')=='OK'
 values=[r['elevation'] for r in data['results']];assert len(values)==m*m and all(v is not None and math.isfinite(v) for v in values)
 raw=[values[j*m:(j+1)*m] for j in range(m)]
 return save(name,{'id':name,'lat':lat,'lon':lon,'size':size,'heights':interpolate(raw,n),'source':'https://api.opentopodata.org/v1/etopo1','sourceURLs':[url],'sourceDataset':'NOAA ETOPO1, ice-surface variant, DOI:10.7289/V5C8276M','sourceResolution':{'nativeArcMinutes':1,'approximateNativeMetres':1800,'apiSamplingGrid':m,'apiSamplingSpacingMetres':size/(m-1),'gridSpacingMetres':size/(n-1)},'license':'Public Domain (NOAA ETOPO1 US federal work)','licenseURL':'https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ngdc.mgg.dem:316','author':'NOAA National Geophysical Data Center; Open Topo Data API hosting','sampleLocations':[list(c) for c in locations],'sampleElevations':values,'coordinateSystem':'WGS84 local tangent approximation; x east, z south, metres; height metres relative sea level','note':'Real ETOPO1 bathymetry from 81 API samples. Coarse global depth, not a reef survey; 129/257-grid interpolation does not add measured canyon or reef detail.','missingSamples':0})

def main():
 files=[]
 for name,(lat,lon) in REGIONS.items():
  if name=='ocean':
   files.append(ocean(name,lat,lon,4096,129));time.sleep(1.2);files.append(ocean(name+'-horizon',lat,lon,40000,129));continue
  files.append(terrarium(name,lat,lon,4096,257,13))
  files.append(terrarium(name+'-horizon',lat,lon,40000,129,10 if name=='alpine' else 9))
 attribution=download('https://raw.githubusercontent.com/tilezen/joerd/master/docs/attribution.md',ROOT/'TERRAIN_ATTRIBUTION.md')
 entries=[]
 for p in files:
  d=json.loads(p.read_text());entries.append({'name':d['id']+' real DEM','author':d['author'],'source':d['source'],'sourceURLs':d['sourceURLs'],'license':d['license'],'licenseURL':d['licenseURL'],'usage':'local 4.096 km terrain' if not d['id'].endswith('-horizon') else '40 km distant geographic terrain','downloadDate':DATE,'modifications':'Geographic crop; bilinear resampling to runtime grid; rounded to 0.001 m for compact storage, without increasing original measurement precision.','path':'terrain/'+p.name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'bytes':p.stat().st_size,'min':d['min'],'max':d['max']})
 (ROOT/'provenance.json').write_text(json.dumps({'version':1,'date':DATE,'orientation':'x east, z south; first height row is northern edge','attributionFile':'TERRAIN_ATTRIBUTION.md','entries':entries},ensure_ascii=False,indent=2))
 print('Finished',len(files),'grids',sum(p.stat().st_size for p in files)/1024/1024,'MiB',flush=True)
if __name__=='__main__':main()
