import {Miniflare} from "miniflare";
import {build} from "esbuild";
import {chromium} from "playwright";
import {createHash,randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import http from "node:http";
import {resolve,extname} from "node:path";
const token=randomBytes(32).toString("base64url"),key=randomBytes(24).toString("base64url");
const hex=t=>createHash("sha256").update(t).digest("hex");
const pageToken="TEST_ONLY_PAGE_TOKEN_1234567890",pageId="11111111111";
const bundle=await build({entryPoints:["cloudflare/worker.mjs"],bundle:true,format:"esm",platform:"neutral",external:["node:*","cloudflare:*"],write:false,outfile:"worker.js"});
const stub=`
import worker,{ContentQuota,handler} from "./worker.mjs";
export {ContentQuota};
const pages=new Map(),page="11111111111",token="TEST_ONLY_PAGE_TOKEN_1234567890";
const res=(value,status=200)=>Response.json(value,{status});
let serial=0;
async function fakeGraph(url,opts){
 if(url.origin!=="https://graph.facebook.com"||!url.pathname.startsWith("/v27.0/"))throw Error("Unexpected destination");
 if(opts.headers.Authorization!=="Bearer "+token)return res({error:{code:190}},401);
 const path=url.pathname.slice("/v27.0/".length);
 if(path==="me")return res({id:page,name:"Synthetic Page",category:"Education"});
 if(path===page+"/feed"&&opts.method==="POST"){
  const b=JSON.parse(opts.body),id=page+"_"+String(20000000000+(++serial));
  if(!b.message||!Object.hasOwn(b,"published"))throw Error("invalid request");
  if(b.message==="permission fixture")return res({error:{code:200}},403);
  pages.set(id,{id,message:b.message,is_published:b.published,scheduled_publish_time:b.scheduled_publish_time,created_time:new Date().toISOString(),permalink_url:"https://www.facebook.com/"+id});
  if(b.message==="unknown fixture")throw Error("lost response");
  return res({id});
 }
 if(path===page+"/published_posts")return res({data:[...pages.values()].filter(p=>p.is_published).slice(-5)});
 if(path.endsWith("/insights"))return res({data:[{name:"post_media_view",values:[{value:123}]}]});
 if(pages.has(path)){if(url.searchParams.get("fields")?.includes("reactions"))return res({reactions:{summary:{total_count:5}},comments:{summary:{total_count:0}}});return res(pages.get(path))}
 return res({error:{code:100}},400);
}
export default {fetch(req,env){return handler(req,{...env,AI:{run:async()=>{throw Error("No AI call permitted in social tests")}}},fakeGraph)}};
`;
const mf=new Miniflare({modules:[{type:"ESModule",path:"test-entry.mjs",contents:stub},{type:"ESModule",path:"worker.mjs",contents:bundle.outputFiles[0].text}],main:"test-entry.mjs",compatibilityDate:"2026-08-06",compatibilityFlags:["nodejs_compat"],durableObjects:{QUOTA:{className:"ContentQuota",useSQLite:true}},bindings:{FREE_TIER_CONFIRMED:"1",AI_ENABLED:"1",SESSION_SECRET:randomBytes(32).toString("hex"),CLAIM_HASH:hex(token),CANARY_HASH:hex(token+"test"),CLAIM_EXPIRES:String(Date.now()+3600000)}});
const origin="https://content-os.test";let auth="";
async function call(path,method="GET",body,headers={}){
 const r=await mf.dispatchFetch(origin+path,{method,headers:{Origin:origin,"Content-Type":"application/json",...(auth?{Cookie:auth}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json(),cookie:r.headers.get("set-cookie")};
}
const payload=(ref,extra={})=>({brand:"scholars",pageId,postRef:ref,title:"Synthetic post",caption:"Fictional test text",link:"https://example.org/test",mode:"schedule",at:Date.now()+3600000,confirmed:true,...extra});
let browser,server;
try{
 assert.equal((await call("/api/social")).status,401);
 assert.equal((await call("/api/social/publish","POST",payload("x"))).status,401);
 let claim=await call("/api/claim","POST",{key,token});assert.equal(claim.status,200);auth=claim.cookie.split(";")[0];
 assert.equal((await call("/api/social/connect","POST",{brand:"scholars",token:pageToken,confirmed:true},{Origin:"https://wrong.test"})).status,403);
 assert.equal((await call("/api/social/connect","POST",{brand:"scholars",token:"WRONG_TOKEN_123456789012",confirmed:true})).status,422);
 let c=await call("/api/social/connect","POST",{brand:"scholars",token:pageToken,confirmed:true});assert.equal(c.status,200,JSON.stringify(c));assert.equal(c.body.account.pageName,"Synthetic Page");assert.equal(JSON.stringify(c.body).includes(pageToken),false);
 assert.equal((await call("/api/social/connect","POST",{brand:"imperio",token:pageToken,confirmed:true})).status,409);
 assert.equal((await call("/api/social/publish","POST",payload("no-confirm",{confirmed:false}))).status,400);
 assert.equal((await call("/api/social/publish","POST",payload("wrong-page",{pageId:"22222222222"}))).status,409);
 assert.equal((await call("/api/social/publish","POST",payload("wrong-time",{at:Date.now()+60000}))).status,400);
 const race=await Promise.all([call("/api/social/publish","POST",payload("race")),call("/api/social/publish","POST",payload("race"))]);
 assert.deepEqual(race.map(x=>x.status).sort(),[201,409]);let job=race.find(x=>x.status===201).body.job;assert.equal(job.state,"scheduled",JSON.stringify(job));assert.equal(job.issue,null);
 let refreshed=await call("/api/social/refresh","POST",{id:job.id});assert.equal(refreshed.body.job.state,"scheduled");
 let now=await call("/api/social/publish","POST",payload("immediate",{mode:"now",at:null}));assert.equal(now.status,201,JSON.stringify(now));assert.equal(now.body.job.state,"published");assert.ok(now.body.job.publishedAt);
 let rejected=await call("/api/social/publish","POST",payload("permissions",{caption:"permission fixture",mode:"now",at:null}));assert.equal(rejected.status,422);assert.equal(rejected.body.job.state,"rejected");assert.match(rejected.body.error,/permission/);
 let unknown=await call("/api/social/publish","POST",payload("unknown",{caption:"unknown fixture",mode:"now",at:null}));assert.equal(unknown.status,502);assert.equal(unknown.body.job.state,"uncertain");assert.equal((await call("/api/social/publish","POST",payload("unknown"))).status,409);
 let insights=await call("/api/social/analytics","POST",{brand:"scholars"});assert.equal(insights.status,200,JSON.stringify(insights));assert.ok(insights.body.snapshot.posts.some(p=>p.views===123&&p.uniqueViewers===null&&p.comments===0&&p.shares===null));
 const cached=await call("/api/social/analytics","POST",{brand:"scholars"});assert.equal(cached.body.cached,true);
 const ls=await call("/api/social");assert.ok(ls.body.jobs.length>=3);assert.equal(JSON.stringify(ls.body).includes(pageToken),false);assert.equal(JSON.stringify(ls.body).includes("token_box"),false);
 // Real 390px browser through local workerd/SQLite with synthetic provider.
 const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".mjs":"application/javascript; charset=utf-8",".woff2":"font/woff2",".txt":"text/plain"};
 server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,"http://"+req.headers.host);
  if(url.pathname.startsWith("/api/")){const r=await mf.dispatchFetch(url,{method:req.method,headers:req.headers,...(["GET","HEAD"].includes(req.method)?{}:{body:req,duplex:"half"})});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return}
  let name=url.pathname==="/"?"/index.html":url.pathname;if(!extname(name))name+=".html";
  const file=resolve("public","."+name);if(!file.startsWith(resolve("public")+"/")||!types[extname(file)])throw Error();
  res.writeHead(200,{"content-type":types[extname(file)]});res.end(await readFile(file));
 }catch{res.writeHead(404);res.end("Not found")}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://localhost:"+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await context.newPage();const problems=[];p.on("pageerror",e=>problems.push(e.message));p.on("dialog",d=>d.accept());
 await p.goto(base+"/");await p.locator(".topbar [data-action=new]").click();await p.locator("#post-title").fill("Synthetic distribution browser test");
 await p.locator("#post-template").selectOption("education");await p.locator("#post-notes").fill("Fictional verified facts for QA.");
 await p.locator('[data-editor-action="generate"]').click();await p.locator('[data-editor-action="approve"]').click();await p.locator("#editor").waitFor({state:"hidden"});
 await p.locator(".entry").filter({hasText:"Synthetic distribution browser test"}).first().click();
 await p.locator('[data-editor-action="social"]').click();await p.waitForURL("**/publishing?draft=*");
 await p.locator("#login-panel").waitFor({state:"visible"});await p.locator("#login-key").fill(key);await p.locator("#social-login button").click();
 await p.locator("#connection-title").filter({hasText:"Synthetic Page"}).waitFor();
 await p.waitForFunction(()=>document.querySelector("#post-select").value!=="");
 assert.match(await p.locator("#caption-preview").textContent(),/Synthetic distribution browser test/i);
 await p.locator("#mode").selectOption("now");await p.locator("#approve-send").check();await p.locator("#submit-publish").click();
 await p.locator(".publish-record").filter({hasText:"Synthetic distribution browser test"}).filter({hasText:"Published"}).waitFor();
 await p.locator("#connected-insights").filter({hasText:"123"}).waitFor();
 assert.equal(await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem("bright-content-os-v1"));return !!s.posts.find(p=>p.title==="Synthetic distribution browser test").posted.facebook?.at}),true);
 for(const width of [320,390,1024,1440]){await p.setViewportSize({width,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true)}
 assert.deepEqual(problems,[]);
 // Force cap; already used exactly five attempts.
 for(let i=0;i<5;i++){const r=await call("/api/social/publish","POST",payload("cap"+i));assert.equal(r.status,201,JSON.stringify(r))}
 assert.equal((await call("/api/social/publish","POST",payload("over-cap"))).status,429);
 assert.equal((await call("/api/social/disconnect","POST",{brand:"scholars",pageId,confirmed:true})).status,200);
 assert.equal((await call("/api/social/analytics","POST",{brand:"scholars"})).status,409);
 assert.equal((await call("/api/social")).body.accounts.length,0);
 console.log("PASS: native SQLite; protected Page connection, duplicate and cross-origin denial, native scheduled time readback, immediate confirmation, ambiguous-result no retry, real-field insights/null preservation/cache, 10-attempt cap, disconnect; 390px real browser approved draft → Facebook publishing → verified local publication record and insights, responsive widths 320/390/1024/1440");
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));await mf.dispose()}
