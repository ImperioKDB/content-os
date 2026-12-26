import {Miniflare} from "miniflare";
import {build} from "esbuild";
import {chromium} from "playwright";
import {createHash,randomBytes} from "node:crypto";
import {readFile} from "node:fs/promises";
import http from "node:http";
import assert from "node:assert/strict";
import {resolve,extname} from "node:path";
const token=randomBytes(32).toString("base64url"),key=randomBytes(24).toString("base64url"),newKey=randomBytes(24).toString("base64url");
const hex=t=>createHash("sha256").update(t).digest("hex");
const bundle=await build({entryPoints:["cloudflare/worker.mjs"],bundle:true,format:"esm",platform:"neutral",external:["node:*","cloudflare:*"],write:false,outfile:"worker.js"});
const mf=new Miniflare({modules:[{type:"ESModule",path:"test-entry.mjs",contents:`import worker,{ContentQuota} from "./worker.mjs"; export {ContentQuota}; export default {fetch(request,env){return worker.fetch(request,{...env, AI:{run:async(model,req)=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify(Object.fromEntries(req.response_format.json_schema.schema.required.map(c=>[c,"Synthetic tailored draft for "+c])))}}]})}})}}`},{type:"ESModule",path:"worker.mjs",contents:bundle.outputFiles[0].text}],main:"test-entry.mjs",compatibilityDate:"2026-08-06",compatibilityFlags:["nodejs_compat"],durableObjects:{QUOTA:{className:"ContentQuota",useSQLite:true}},bindings:{FREE_TIER_CONFIRMED:"1",AI_ENABLED:"1",SESSION_SECRET:randomBytes(32).toString("hex"),CLAIM_HASH:hex(token),CANARY_HASH:hex(token+"test"),CLAIM_EXPIRES:String(Date.now()+3600000)}});
const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".mjs":"application/javascript; charset=utf-8",".woff2":"font/woff2",".txt":"text/plain"};
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,"http://"+req.headers.host);
 if(url.pathname.startsWith("/api/")){
  const r=await mf.dispatchFetch(url,{method:req.method,headers:req.headers,...(["GET","HEAD"].includes(req.method)?{}:{body:req,duplex:"half"})});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return
 }
 const path=resolve("public","."+ (url.pathname==="/"?"/index.html":url.pathname));
 if(!path.startsWith(resolve("public")+"/")||!types[extname(path)])throw Error();
 res.writeHead(200,{"content-type":types[extname(path)]});res.end(await readFile(path));
 }catch{res.writeHead(404);res.end("Not found")}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://localhost:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});const page=await ctx.newPage();
const problems=[];page.on("pageerror",e=>problems.push(e.message));
try{
 await page.goto(base+"/claim.html#claim="+token);
 await page.locator("#claim-password").fill(key);await page.locator("#claim-confirm").fill(key);await page.locator("#claim-form button").click();
 await page.waitForURL("**/recovery.html");
 assert.equal(await page.locator("#submit-recovery").isDisabled(),true);
 await page.locator("#recovery-key").fill(key);await page.locator("#create-code").click();
 const code=await page.locator("#new-code").inputValue();assert.match(code,/^[A-Za-z0-9_-]{43}$/);
 assert.equal(await page.locator("#submit-recovery").isDisabled(),true);
 const downloadPromise=page.waitForEvent("download");await page.locator("#download-code").click();const downloaded=await downloadPromise;
 assert.equal(downloaded.suggestedFilename(),"Content-OS-recovery-code.txt");assert.ok((await readFile(await downloaded.path(),"utf8")).includes(code));
 await page.locator("#saved-code").check();await page.locator("#submit-recovery").click();
 await page.locator("#success-note").waitFor({state:"visible"});assert.match(await page.locator("#recovery-feedback").textContent(),/Recovery is active/);
 await page.locator("#success-note a").click();
 await page.locator(".topbar [data-action=new]").click();
 await page.locator("#post-title").fill("Synthetic daily workflow");
 await page.locator("#post-brand").selectOption("bright");
 await page.locator("#post-template").selectOption("founder");
 await page.locator("#post-notes").fill("An entirely fictional engineering test.");
 await page.locator('[data-editor-action="ai"]').click();await page.locator("#ai-confirm-form [type=submit]").click();
 await page.locator("#ai-feedback").filter({hasText:"AI drafts prepared"}).waitFor();
 assert.match(await page.locator('[name="caption-linkedin"]').inputValue(),/Synthetic tailored draft/);
 await page.locator('[data-editor-action="approve"]').click();await page.locator("#editor").waitFor({state:"hidden"});
 await page.reload();await page.locator(".entry").filter({hasText:"Synthetic daily workflow"}).first().click();
 assert.match(await page.locator('[name="caption-linkedin"]').inputValue(),/Synthetic tailored draft/);
 await page.locator('[data-editor-action="posted"][data-channel="linkedin"]').click();await page.locator("[data-confirm]").click();
 await page.locator('[data-editor-action="unpost"][data-channel="linkedin"]').waitFor();
 await page.locator("#linkedin-views").fill("12");await page.locator("#linkedin-engagements").fill("2");await page.locator('#post-form button[type=submit]').click();
 await page.locator(".mobile-settings").click();await page.locator("[data-action=ai-sign-out]").click();await page.locator("#toast").filter({hasText:"signed out"}).waitFor();
 const backupEvent=page.waitForEvent("download");await page.locator("[data-action=export]").click();const backup=await backupEvent;
 const saved=JSON.parse(await readFile(await backup.path(),"utf8"));assert.ok(saved.posts.some(p=>p.title==="Synthetic daily workflow"&&p.posted.linkedin.views===12));assert.equal(JSON.stringify(saved).includes(code),false);
 await page.locator('a[href="/recovery.html"]').click();await page.locator("#reset-mode").click();
 await page.locator("#old-code").fill(code);await page.locator("#recovery-key").fill(newKey);await page.locator("#confirm-key").fill(newKey);await page.locator("#create-code").click();
 const fresh=await page.locator("#new-code").inputValue();assert.notEqual(fresh,code);await page.locator("#saved-code").check();await page.locator("#submit-recovery").click();
 await page.locator("#success-note").waitFor({state:"visible"});assert.match(await page.locator("#recovery-feedback").textContent(),/reset and you are signed in/);
 await page.goto(base+"/recovery.html?mode=reset");
 assert.equal(await page.locator("#old-code").isVisible(),true);
 for(const width of [320,390,1024,1440]){
  await page.setViewportSize({width,height:844});
  await page.locator("#create-code").click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.reload();
 }
 await page.goto(base+"/");await page.locator(".entry").filter({hasText:"Synthetic daily workflow"}).first().click();assert.match(await page.locator('[name=caption-linkedin]').inputValue(),/Synthetic tailored draft/);
 assert.deepEqual(problems,[]);
 console.log("PASS: 390px phone setup → recovery code download → native mocked AI → approval → reload → publication metrics → backup → logout → reset → preserved drafts; recovery layouts 320/390/1024/1440px");
}finally{await browser.close();await new Promise(r=>server.close(r));await mf.dispose()}
