import {Miniflare} from "miniflare";
import {build} from "esbuild";
import {createHash,randomBytes} from "node:crypto";
import assert from "node:assert/strict";
const token=randomBytes(32).toString("base64url"),test=randomBytes(32).toString("base64url"),key=randomBytes(24).toString("base64url");
const hex=t=>createHash("sha256").update(t).digest("hex");
const bundle=await build({entryPoints:["cloudflare/worker.mjs"],bundle:true,format:"esm",platform:"neutral",external:["node:*","cloudflare:*"],write:false,outfile:"worker.js"});
const script=bundle.outputFiles[0].text;
const mf=new Miniflare({modules:[{type:"ESModule",path:"test-entry.mjs",contents:`import worker,{ContentQuota} from "./worker.mjs"; export {ContentQuota}; export default {fetch(request,env){return worker.fetch(request,{...env, AI:{run:async(model,req)=>{if(!req.response_format.json_schema.strict||req.store||req.tools||req.max_completion_tokens!==1400||req.chat_template_kwargs.enable_thinking)throw Error("unsafe");return {choices:[{finish_reason:"stop",message:{content:JSON.stringify(Object.fromEntries(req.response_format.json_schema.schema.required.map(c=>[c,"A helpful draft tailored to "+c])) )}}]}}}})}}`},{type:"ESModule",path:"worker.mjs",contents:script}],main:"test-entry.mjs",compatibilityDate:"2026-08-06",compatibilityFlags:["nodejs_compat"],durableObjects:{QUOTA:{className:"ContentQuota",useSQLite:true}},bindings:{FREE_TIER_CONFIRMED:"1",AI_ENABLED:"1",SESSION_SECRET:randomBytes(32).toString("hex"),CLAIM_HASH:hex(token),CANARY_HASH:hex(test),CLAIM_EXPIRES:String(Date.now()+3600000)}});
const origin="https://content-os.test";let auth="";
async function call(path,method="GET",body,headers={}){
 const r=await mf.dispatchFetch(origin+path,{method,headers:{"Origin":origin,"Content-Type":"application/json",...(auth?{Cookie:auth}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,body:await r.json(),cookie:r.headers.get("set-cookie")};
}
try{
 let r=await call("/api/session");assert.equal(r.body.setupRequired,true);
 assert.equal((await call("/api/ai","POST",{})).status,401);
 assert.equal((await call("/api/claim","POST",{token:"wrong",key})).status,403);
 assert.equal((await call("/api/canary","POST",{case:1})).status,404);
 r=await call("/api/canary","POST",{case:1},{"x-content-os-canary":test});assert.equal(r.status,200,JSON.stringify(r));assert.deepEqual(Object.keys(r.body.drafts),["linkedin","instagram"]);
 r=await call("/api/canary","POST",{case:2},{"x-content-os-canary":test});assert.equal(r.status,200,JSON.stringify(r));assert.ok(r.body.drafts.whatsapp.includes("?ref="));assert.ok(r.body.drafts.nacos.includes("utm_source=nacos_opportunities_hub"));assert.equal(r.body.remaining,6);
 assert.equal((await call("/api/canary","POST",{case:2},{"x-content-os-canary":test})).status,409);
 assert.equal((await call("/api/claim","POST",{token,key},{"Origin":"https://wrong.test"})).status,403);
 let race=await Promise.all([call("/api/claim","POST",{token,key}),call("/api/claim","POST",{token,key})]);assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
 auth=race.find(x=>x.status===200).cookie.split(";")[0];
 assert.equal((await call("/api/session")).body.authenticated,true);
 assert.equal((await call("/api/session","POST",{key:"this is a wrong password!"})).status,401);
 let input={title:"Testing a new design",brand:"bright",template:"founder",notes:"Fictional draft",channels:["linkedin"]};
 assert.equal((await call("/api/ai","POST",input,{"Origin":"https://wrong.test"})).status,403);
 let results=await Promise.all(Array.from({length:10},()=>call("/api/ai","POST",input)));
 assert.equal(results.filter(x=>x.status===200).length,6,JSON.stringify(results.map(x=>x.status)));assert.equal(results.filter(x=>x.status===429).length,4);
 assert.equal((await call("/api/session","DELETE")).status,200);auth="";
 assert.equal((await call("/api/ai","POST",input)).status,401);
 r=await call("/api/session","POST",{key});assert.equal(r.status,200);
 console.log("PASS: native Durable Object, claim race, session validation, canary replay, referral isolation, concurrent hard quota, logout");
}finally{await mf.dispose()}
