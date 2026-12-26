import http from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import session from "../api/session.mjs";
import ai from "../api/ai.mjs";
const root=resolve("public"),types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};
http.createServer(async(req,res)=>{
 try{const url=new URL(req.url,"http://"+req.headers.host);
 if(url.pathname==="/api/session"||url.pathname==="/api/ai"){
 const request=new Request(url,{method:req.method,headers:req.headers,...(["GET","HEAD"].includes(req.method)?{}:{body:req,duplex:"half"})});
 const response=await (url.pathname==="/api/session"?session:ai).fetch(request);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;}
 const f=resolve(root,"."+decodeURIComponent(url.pathname==="/"?"/index.html":url.pathname));
 if(!f.startsWith(root+"/")||!types[extname(f)]){res.writeHead(404);res.end();return}
 let bytes=await readFile(f);res.writeHead(200,{"Content-Type":types[extname(f)]});res.end(bytes)
 }catch{res.writeHead(404);res.end()}
}).listen(8080,"127.0.0.1",()=>console.log("Content OS at http://127.0.0.1:8080"));
