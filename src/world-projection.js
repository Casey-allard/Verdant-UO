import { loadGuest } from './wasm.js';
import { WORLD_SIZE } from './map.js';
import { HW, HH } from './world-art.js';

const rows=WORLD_SIZE*WORLD_SIZE;
const coords=new Float32Array(rows*4);
for(let i=0;i<rows;i++){coords[i*4]=i%WORLD_SIZE;coords[i*4+1]=Math.floor(i/WORLD_SIZE);}
export let projectionBackend='scalar';
export let planeX=new Float32Array(rows), planeY=new Float32Array(rows);
function scalar(){for(let i=0;i<rows;i++){const x=coords[i*4],y=coords[i*4+1];planeX[i]=(x-y)*HW;planeY[i]=(x+y)*HH;}}
try {
  const guest=await loadGuest(new URL('../assets/world/verdant-simd.wasm',import.meta.url));
  // Use the upstream ABI's 512 KiB reserved arena and strict, unshared linear memory.
  const memory=new WebAssembly.Memory({initial:16,maximum:16});
  const kernel=new WebAssembly.Instance(guest,{env:{memory}}).exports;
  const matrix=524288, vector=matrix+coords.byteLength, outX=vector+16,outY=outX+rows*4;
  new Float32Array(memory.buffer,matrix,coords.length).set(coords);
  const axis=new Float32Array(memory.buffer,vector,4);
  axis.set([HW,-HW,0,0]);kernel.mul_mat_f32(matrix,vector,outX,4,rows);
  axis.set([HH,HH,0,0]);kernel.mul_mat_f32(matrix,vector,outY,4,rows);
  planeX=new Float32Array(memory.buffer,outX,rows);planeY=new Float32Array(memory.buffer,outY,rows);
  projectionBackend='VerdantUI SIMD128';
} catch(error) {console.warn('Using scalar isometric projection.',error);scalar();}
