import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  fileURLToPath
}
from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),port=Number(process.env.PORT??4173);
const types={
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'
};
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost'),p=decodeURIComponent(url.pathname);
    let file=path.resolve(root,'.'+(p==='/'?'/index.html':p));
    if(!file.startsWith(root+path.sep))throw Error();
    try{
      await fs.access(file);
    }
    catch{
      file=path.resolve(root,'public','.'+p);
      if(!file.startsWith(path.join(root,'public')+path.sep))throw Error();
    }
    res.setHeader('Content-Type',types[path.extname(file)]??'application/octet-stream');
    res.setHeader('Cache-Control','no-store');
    res.end(await fs.readFile(file));
  }
  catch{
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
