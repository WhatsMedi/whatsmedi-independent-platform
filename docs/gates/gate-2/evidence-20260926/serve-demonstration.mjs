import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const file=new URL('./provider-demonstration.html',import.meta.url);
createServer(async(req,res)=>{
 if(req.url!=='/'&&req.url!=='/provider-demonstration'){res.writeHead(404);res.end('Evidence preview only');return;}
 try{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(await readFile(file));}catch{res.writeHead(503);res.end('Evidence not generated yet');}
}).listen(3102,'127.0.0.1',()=>console.log('Local SQL evidence preview: http://127.0.0.1:3102'));
