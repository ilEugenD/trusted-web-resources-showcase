import JSZip from '../vendor/jszip.js';
import {
  assetPath
}
from './validate.js';
const MAX_FILE=32*1024*1024,MAX_TOTAL=64*1024*1024;
const bad=()=>{
  throw new Error('Повреждённый или неподдерживаемый ZIP');
};
function crc32(bytes){
  let crc=-1;
  for(const b of bytes){
    crc^=b;
    for(let i=0;
    i<8;
    i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^-1)>>>0;
}
export async function readZip(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let end=-1;
  for(let p=bytes.length-22;
  p>=Math.max(0,bytes.length-65557);
  p--)if(v.getUint32(p,true)===0x06054b50&&p+22+v.getUint16(p+20,true)===bytes.length){
    end=p;
    break;
  }
  if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))bad();
  const count=v.getUint16(end+10,true),size=v.getUint32(end+12,true),offset=v.getUint32(end+16,true);
  if(!count||count>1000||count!==v.getUint16(end+8,true)||offset+size!==end)bad();
  const expected=new Map();
  let p=offset,total=0;
  for(let i=0;
  i<count;
  i++){
    if(p+46>end||v.getUint32(p,true)!==0x02014b50)bad();
    const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),compressed=v.getUint32(p+20,true),uncompressed=v.getUint32(p+24,true),length=v.getUint16(p+28,true),extra=v.getUint16(p+30,true),comment=v.getUint16(p+32,true),local=v.getUint32(p+42,true);
    if(flags&1||![0,8].includes(method)||p+46+length+extra+comment>end||uncompressed>MAX_FILE||(total+=uncompressed)>MAX_TOTAL||local+30>offset)bad();
    const name=new TextDecoder('utf-8',{
      fatal:true
    }).decode(bytes.subarray(p+46,p+46+length));
    if(expected.has(name)||name.includes('..')||name.includes('\\')||name.startsWith('/')||(!name.endsWith('/')&&name!=='manifest.json'&&!assetPath(name)))bad();
    if(v.getUint32(local,true)!==0x04034b50||v.getUint16(local+8,true)!==method)bad();
    const localLength=v.getUint16(local+26,true),localExtra=v.getUint16(local+28,true);
    if(local+30+localLength+localExtra+compressed>offset)bad();
    if(new TextDecoder('utf-8',{
      fatal:true
    }).decode(bytes.subarray(local+30,local+30+localLength))!==name)bad();
    expected.set(name,{
      size:uncompressed,crc
    });
    p+=46+length+extra+comment;
  }
  if(p!==end||!expected.has('manifest.json'))bad();
  const zip=await JSZip.loadAsync(bytes,{
    createFolders:false
  });
  const result=new Map();
  for(const [name,meta] of expected){
    if(name.endsWith('/'))continue;
    const file=zip.file(name);
    if(!file)bad();
    const data=await new Promise((resolve,reject)=>{
      let length=0,chunks=[];
      const stream=file.internalStream('uint8array');
      stream.on('data',chunk=>{
        length+=chunk.length;
        if(length>meta.size||length>MAX_FILE){
          stream.pause();
          reject(new Error('Превышен размер ZIP'));
          return;
        }
        chunks.push(chunk);
      }).on('error',reject).on('end',()=>{
        if(length!==meta.size){
          reject(new Error('Неверный размер ZIP'));
          return;
        }
        const data=new Uint8Array(length);
        let i=0;
        for(const c of chunks){
          data.set(c,i);
          i+=c.length;
        }
        resolve(data);
      }).resume();
    });
    if(crc32(data)!==meta.crc)bad();
    result.set(name,data);
  }
  return result;
}
