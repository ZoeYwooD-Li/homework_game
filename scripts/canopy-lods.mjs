// Coverage-preserving distance LOD of the credited Poly Haven source.
// Ordinary simplification erases disconnected needles. Keep whole, spatially
// distributed source components and widen their thin axis only for pixel coverage.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune,compactPrimitive,weld,simplifyPrimitive,meshopt} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
for (const [suffix,keep,widen] of [['canopy',.065,4],['canopy-far',.003,9]]) {
 const d=await io.read('.asset-cache/fir_tree_01/first.gltf');await d.transform(prune());
 for(const m of d.getRoot().listMeshes()) for(const p of m.listPrimitives()) {
  if(!p.getMaterial()?.getName().includes('twig')) {simplifyPrimitive(p,{simplifier:MeshoptSimplifier,ratio:.045,error:.01});continue;}
  const pos=p.getAttribute('POSITION'),a=pos.getArray(),indices=p.getIndices().getArray(),parent=new Int32Array(pos.getCount());for(let i=0;i<parent.length;i++)parent[i]=i;
  function find(n){while(parent[n]!==n){parent[n]=parent[parent[n]];n=parent[n]}return n}
  for(let i=0;i<indices.length;i+=3){parent[find(indices[i+1])]=find(indices[i]);parent[find(indices[i+2])]=find(indices[i]);}
  const counts=new Map();for(let i=0;i<indices.length;i+=3){const root=find(indices[i]);counts.set(root,(counts.get(root)||0)+1)}
  const chosen=new Set();for(const [root,count] of counts){const hash=(Math.imul(root+71,2654435761)>>>0)/4294967296;if(count<=8 ? hash<keep : hash<(suffix === 'canopy' ? .035 : .004)) chosen.add(root);}
  // Every retained needle is original geometry, not a new canopy mesh.
  const verts=new Map();const selected=[];for(let i=0;i<indices.length;i+=3){const k=find(indices[i]);if(!chosen.has(k))continue;for(let c=0;c<3;c++){const v=indices[i+c];selected.push(v);let set=verts.get(k);if(!set){set=new Set();verts.set(k,set)}set.add(v)}}
  for(const [root,vs]of verts){if(counts.get(root)>8)continue;const list=[...vs],center=[0,0,0];for(const v of list)for(let c=0;c<3;c++)center[c]+=a[v*3+c]/list.length;let length=0,axis=[1,0,0];for(const v of list){const dir=[a[v*3]-center[0],a[v*3+1]-center[1],a[v*3+2]-center[2]];const l=Math.hypot(...dir);if(l>length){length=l;axis=dir.map(n=>n/l)}}for(const v of list){const dir=[a[v*3]-center[0],a[v*3+1]-center[1],a[v*3+2]-center[2]],dot=dir.reduce((s,n,c)=>s+n*axis[c],0);for(let c=0;c<3;c++)a[v*3+c]=center[c]+axis[c]*dot+(dir[c]-axis[c]*dot)*widen;}}
  p.getIndices().setArray(new Uint32Array(selected));compactPrimitive(p);console.log(suffix,'needles retained',chosen.size,'triangles',selected.length/3);
 }
 await d.transform(weld(),prune(),meshopt({encoder:MeshoptEncoder,level:'high'}));await io.write('public/assets/models/fir-'+suffix+'.glb',d);
}
