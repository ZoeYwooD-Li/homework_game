import json,subprocess,pathlib,math
from PIL import Image
out=pathlib.Path('public/assets/environments');out.mkdir(exist_ok=True)
for n,asset in [('ground','forest_ground_04'),('sand','aerial_beach_01')]:
 d=json.loads(subprocess.check_output(['curl','-fLsS','https://api.polyhaven.com/files/'+asset]))
 for kind,key in [('color','Diffuse'),('normal','nor_gl'),('arm','arm')]:
  v=d[key]['1k']['jpg'];subprocess.run(['curl','-fLsS',v['url'],'-o',str(out/(n+'-'+kind+'.jpg'))],check=True)
# Mapzen Terrarium DEM, public AWS elevation tiles. Crop a real 180 m area.
lat,lon,z=52.72,23.86,14
s=2**z;fx=(lon+180)/360*s;fy=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*s;x,y=int(fx),int(fy)
p='/tmp/earth-dem.png';subprocess.run(['curl','-fLsS',f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png','-o',p],check=True)
im=Image.open(p).convert('RGB');spacing=math.cos(math.radians(lat))*2*math.pi*6378137/s/256
cx,cy=(fx-x)*256,(fy-y)*256
h=[]
for j in range(65):
 row=[]
 for i in range(65):
  px=max(0,min(255,round(cx+(i/64-.5)*180/spacing)));py=max(0,min(255,round(cy+(j/64-.5)*180/spacing)));r,g,b=im.getpixel((px,py));row.append(r*256+g+b/256-32768)
 h.append(row)
json.dump({'lat':lat,'lon':lon,'size':180,'heights':h,'source':f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png','note':'Mapzen elevation; coarse source DEM, no metre-level accuracy claim'},open(out/'forest-dem.json','w'))
print('Terrain',min(map(min,h)),max(map(max,h)))
