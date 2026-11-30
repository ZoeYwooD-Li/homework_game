"""Fetch original-author licensed models via a documented optimized-model mirror.
Review thumbnails before copying any model into the game. No AI-generated assets.
"""
import pathlib,json,subprocess,concurrent.futures
cache=pathlib.Path('.asset-cache/fauna-reviewed');cache.mkdir(parents=True,exist_ok=True)
ids={'butterfly':'97c552b03c3343e783670de61e6d179a','frog':'9c55de70f3c147d183cc9dbbc2798020','songbird':'e500235d62c9433691e0fa7c51c5a161','rabbit':'f8755595ef1b4774b168b5585acbe9c5'}
def get(url,p):
 if not p.exists():subprocess.run(['curl','-fLsS','--max-time','40','--retry','2',url,'-o',str(p)],check=True)
 return p
def fetch(item):
 name,uid=item
 m=json.load(open(get('https://assets.keeno.dev/asset/'+uid,cache/(name+'-mirror.json'))))
 source=json.load(open(get('https://api.sketchfab.com/v3/models/'+uid,cache/(name+'-source.json'))))
 assert source['license']['slug']=='by',(name,'License not verified')
 assert source.get('isDownloadable'),(name,'Publisher disabled downloads')
 assert not any(t['name'].lower() in ['ai-generated','generatedbyai','meshy','tripo'] for t in source.get('tags',[])),name
 get(m['thumb_url'],cache/(name+'.webp'));get(m['glb_url'],cache/(name+'.glb'))
 print(name,source['name'],source['user']['displayName'],'animations',source.get('animationCount'),flush=True)
 return {'id':name,'mirror':m,'source':source}
with concurrent.futures.ThreadPoolExecutor(4)as ex:rows=list(ex.map(fetch,ids.items()))
(cache/'sources.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
