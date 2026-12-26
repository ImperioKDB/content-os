import { createCipheriv, createDecipheriv, createHmac, randomBytes, createHash } from "node:crypto";
import { json, readBody, safeEqual } from "./security.mjs";

// Meta Pages API v27, checked against official Posts and Insights references.
// No ad endpoints, personal profile posting, WhatsApp automation or browser scraping.
const GRAPH="https://graph.facebook.com/v27.0";
const brands=new Set(["scholars","imperio","bright"]);
const facebookId=x=>typeof x==="string"&&/^\d{1,30}$/.test(x);
const postId=x=>typeof x==="string"&&/^\d{1,30}(_\d{1,30})?$/.test(x);
const localId=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const safeText=(x,n)=>typeof x==="string"&&x.trim()&&new TextEncoder().encode(x).byteLength<=n;
const timestamp=x=>{const numeric=typeof x==="number"||(typeof x==="string"&&/^\d{10,13}$/.test(x));let ms=numeric?Number(x)*(Number(x)<1e12?1000:1):Date.parse(x);return Number.isFinite(ms)&&ms>946684800000&&ms<4102444800000?new Date(ms).toISOString():null};
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const error=(message,status,code)=>json({error:message,code},status);
const pageUrl=x=>{try{const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&/(^|\.)facebook\.com$/i.test(u.hostname)?u.href:null}catch{return null}};
const linkUrl=x=>{try{const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&u.hostname.includes(".")&&!/^\d+(\.\d+){3}$/.test(u.hostname)&&!u.hostname.endsWith(".local")?u.href:null}catch{return null}};
const secretKey=env=>createHmac("sha256",env.SESSION_SECRET).update("content-os-social-encryption-v1").digest();
const aad=(brand,page)=>Buffer.from("facebook:"+brand+":"+page);
function seal(token,brand,page,env){
 const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",secretKey(env),iv);
 c.setAAD(aad(brand,page));const ct=Buffer.concat([c.update(token,"utf8"),c.final()]);
 return [iv,c.getAuthTag(),ct].map(b=>b.toString("base64url")).join(".");
}
function unseal(box,brand,page,env){
 const [iv,tag,ct]=box.split(".").map(x=>Buffer.from(x,"base64url")),d=createDecipheriv("aes-256-gcm",secretKey(env),iv);
 d.setAAD(aad(brand,page));d.setAuthTag(tag);return Buffer.concat([d.update(ct),d.final()]).toString("utf8");
}
class GraphError extends Error{
 constructor(status,code,uncertain=false){super("Meta request unavailable");this.status=status;this.code=code;this.uncertain=uncertain;}
}
async function graph(fetcher,token,path,params={},method="GET"){
 // All paths are assembled from numeric IDs or a fixed literal "me".
 if(!/^(me|\d{1,30}(_\d{1,30})?)(\/(feed|published_posts|insights))?$/.test(path))throw Error("Invalid Graph path");
 const url=new URL(GRAPH+"/"+path),headers={Authorization:"Bearer "+token,Accept:"application/json"};
 let opts={method,headers,signal:AbortSignal.timeout(10000),redirect:"error"};
 if(method==="GET")for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));
 else{headers["Content-Type"]="application/json";opts.body=JSON.stringify(params)}
 let r,data;try{r=await fetcher(url,opts);const raw=await r.text();if(raw.length>200000)throw Error("oversized");data=JSON.parse(raw);}catch{throw new GraphError(502,null,true);}
 if(!r.ok||data.error){const code=Number(data.error?.code)||null;throw new GraphError(r.status,code,r.status>=500||!code);}
 if(!data||typeof data!=="object"||Array.isArray(data))throw new GraphError(502,null,true);
 return data;
}
const graphMessage=e=>e.code===190?"Meta access expired or was revoked. Reconnect the Page.":e.code===200||e.code===10?"Meta denied the required permission. Check your app/Page permissions.":"Meta could not confirm the request.";
const publicAccount=row=>row?{brand:row.brand,pageId:row.page_id,pageName:row.page_name,connectedAt:row.connected_at,access:"Page token validated; posting permissions not guaranteed until first authorized request"}:null;
const publicJob=row=>row?{id:row.id,brand:row.brand,postRef:row.post_ref,pageId:row.page_id,pageName:row.page_name,title:row.title,mode:row.mode,scheduledAt:row.scheduled_at,requestedAt:row.requested_at,state:row.state==="sending"&&Date.now()-row.requested_at>30000?"uncertain":row.state,providerId:row.provider_id,checkedAt:row.checked_at,permalink:row.permalink,issue:row.issue,captionHash:row.caption_hash,publishedAt:row.published_at}:null;
const validOwner=(a,b)=>a?.hash&&b?.hash&&safeEqual(a.hash,b.hash)&&safeEqual(a.recovery,b.recovery);
export class SocialStore{
 constructor(ctx,current){this.ctx=ctx;this.sql=ctx.storage.sql;this.current=current}
 init(){
  this.sql.exec("CREATE TABLE IF NOT EXISTS social_account (brand TEXT PRIMARY KEY, page_id TEXT NOT NULL UNIQUE, page_name TEXT NOT NULL, token_box TEXT NOT NULL, revision TEXT NOT NULL, connected_at INTEGER NOT NULL)");
  this.sql.exec("CREATE TABLE IF NOT EXISTS social_job (id TEXT PRIMARY KEY, brand TEXT NOT NULL, post_ref TEXT NOT NULL, page_id TEXT NOT NULL, page_name TEXT NOT NULL, title TEXT NOT NULL, mode TEXT NOT NULL, scheduled_at INTEGER, requested_at INTEGER NOT NULL, state TEXT NOT NULL, provider_id TEXT, checked_at INTEGER, permalink TEXT, issue TEXT, request_hash TEXT NOT NULL, caption_hash TEXT NOT NULL, published_at TEXT)");
  this.sql.exec("CREATE INDEX IF NOT EXISTS social_job_requested ON social_job(requested_at)");
  this.sql.exec("CREATE TABLE IF NOT EXISTS social_analytics (brand TEXT PRIMARY KEY, page_id TEXT NOT NULL, revision TEXT NOT NULL, refreshed_at INTEGER NOT NULL, snapshot TEXT NOT NULL)");
 }
 allowed(owner){return !!validOwner(this.current(),owner)}
 account(brand){return this.sql.exec("SELECT * FROM social_account WHERE brand=?",brand).toArray()[0]||null}
 job(id){return this.sql.exec("SELECT * FROM social_job WHERE id=?",id).toArray()[0]||null}
 list(owner){if(!this.allowed(owner))return null;return {accounts:this.sql.exec("SELECT brand,page_id,page_name,connected_at FROM social_account ORDER BY brand").toArray().map(publicAccount),jobs:this.sql.exec("SELECT * FROM social_job ORDER BY requested_at DESC LIMIT 100").toArray().map(publicJob)}}
 save(owner,brand,page,name,box,rev){
  return this.ctx.storage.transactionSync(()=>{
   if(!this.allowed(owner))return {status:401};const other=this.sql.exec("SELECT brand FROM social_account WHERE page_id=? AND brand<>?",page,brand).toArray()[0];
   if(other)return {status:409};
   this.sql.exec("INSERT INTO social_account VALUES(?,?,?,?,?,?) ON CONFLICT(brand) DO UPDATE SET page_id=excluded.page_id,page_name=excluded.page_name,token_box=excluded.token_box,revision=excluded.revision,connected_at=excluded.connected_at",brand,page,name,box,rev,Date.now());
   this.sql.exec("DELETE FROM social_analytics WHERE brand=?",brand);
   return {status:200,account:publicAccount(this.account(brand))};
  })
 }
 disconnect(owner,brand,expectedPage){
  return this.ctx.storage.transactionSync(()=>{
   if(!this.allowed(owner))return 401;const current=this.account(brand);if(!current||current.page_id!==expectedPage)return 409;
   if(this.sql.exec("SELECT 1 FROM social_job WHERE brand=? AND state='sending' AND requested_at>? LIMIT 1",brand,Date.now()-30000).toArray().length)return 409;
   this.sql.exec("DELETE FROM social_account WHERE brand=?",brand);this.sql.exec("DELETE FROM social_analytics WHERE brand=?",brand);return 200;
  })
 }
 reserve(owner,j){
  return this.ctx.storage.transactionSync(()=>{
   if(!this.allowed(owner))return {status:401};const existing=this.job(j.id);if(existing)return {status:409,job:publicJob(existing)};
   const a=this.account(j.brand);if(!a||a.page_id!==j.page)return {status:409};
   const start=Date.now()-Date.now()%86400000;const n=this.sql.exec("SELECT COUNT(*) AS n FROM social_job WHERE requested_at>=?",start).one().n;
   if(n>=10)return {status:429};
   this.sql.exec("INSERT INTO social_job(id,brand,post_ref,page_id,page_name,title,mode,scheduled_at,requested_at,state,request_hash,caption_hash) VALUES(?,?,?,?,?,?,?,?,?,'sending',?,?)",j.id,j.brand,j.postRef,a.page_id,a.page_name,j.title,j.mode,j.at,Date.now(),j.hash,j.captionHash);
   return {status:200,account:a};
  })
 }
 finish(id,state,providerId,issue){
  this.sql.exec("UPDATE social_job SET state=?,provider_id=?,issue=?,checked_at=? WHERE id=? AND state='sending'",state,providerId,issue,Date.now(),id);return publicJob(this.job(id));
 }
 readJob(owner,id){if(!this.allowed(owner))return null;const j=this.job(id);if(!j)return null;const a=this.account(j.brand);return {job:j,account:a?.page_id===j.page_id?a:null}}
 updateJob(owner,id,state,url,issue,publishedAt){
  if(!this.allowed(owner))return null;
  this.sql.exec("UPDATE social_job SET state=?,permalink=COALESCE(?,permalink),issue=?,checked_at=?,published_at=COALESCE(?,published_at) WHERE id=? AND provider_id IS NOT NULL",state,url,issue,Date.now(),publishedAt,id);return publicJob(this.job(id));
 }
 readAccount(owner,brand){if(!this.allowed(owner))return null;const a=this.account(brand);if(!a)return null;const cache=this.sql.exec("SELECT * FROM social_analytics WHERE brand=? AND revision=?",brand,a.revision).toArray()[0]||null;return {account:a,cache};}
 cache(owner,brand,revision,snapshot){
  return this.ctx.storage.transactionSync(()=>{if(!this.allowed(owner))return false;const a=this.account(brand);if(!a||a.revision!==revision)return false;this.sql.exec("INSERT INTO social_analytics VALUES(?,?,?,?,?) ON CONFLICT(brand) DO UPDATE SET page_id=excluded.page_id,revision=excluded.revision,refreshed_at=excluded.refreshed_at,snapshot=excluded.snapshot",brand,a.page_id,a.revision,Date.now(),JSON.stringify(snapshot));return true})
 }
}
function normalizePublish(b,now=Date.now()){
 if(!b||b.confirmed!==true||!brands.has(b.brand)||!localId(b.postRef)||!facebookId(b.pageId)||!safeText(b.title,960)||!safeText(b.caption,8192)||!["now","schedule"].includes(b.mode))throw Error("Check content, destination and confirmation.");
 const link=b.link?linkUrl(b.link):null;if(b.link&&!link)throw Error("Link must be a public HTTPS URL.");
 let at=null;
 if(b.mode==="schedule"){at=Number(b.at);if(!Number.isSafeInteger(at)||at<now+11*60000||at>now+29*86400000)throw Error("Choose a time 11 minutes to 29 days ahead (WAT).");at=Math.floor(at/1000)*1000}
 const caption=b.caption.trim(),title=b.title.trim(),hash=createHash("sha256").update(JSON.stringify({caption,link,at,brand:b.brand,page:b.pageId,mode:b.mode})).digest("hex");
 return {id:b.brand+":"+b.postRef,brand:b.brand,postRef:b.postRef,page:b.pageId,title,caption,link,mode:b.mode,at,hash,captionHash:createHash("sha256").update(caption).digest("hex")};
}
async function readPublished(fetcher,token,id){
 const p=await graph(fetcher,token,id,{fields:"id,is_published,scheduled_publish_time,permalink_url,created_time"});
 if(p.id!==id||typeof p.is_published!=="boolean")return {state:"accepted",url:null,issue:"Meta returned an ID but did not confirm publish status."};
 return {state:p.is_published?"published":"scheduled",url:pageUrl(p.permalink_url),issue:null,scheduledAt:timestamp(p.scheduled_publish_time),publishedAt:p.is_published?timestamp(p.created_time):null};
}
const metric=(r,name)=>{const m=r?.data?.find(x=>x.name===name);return count(m?.values?.at(-1)?.value)};
async function pageAnalytics(fetcher,token,a){
 const r=await graph(fetcher,token,a.page_id+"/published_posts",{fields:"id,message,created_time,permalink_url",limit:5});
 const posts=(r.data||[]).filter(p=>postId(p.id)&&(!p.id.includes("_")||p.id.startsWith(a.page_id+"_"))).slice(0,5);
 const entries=await Promise.all(posts.map(async p=>{
  let views=null,unique=null,likes=null,comments=null,shares=null,metricIssue=null;
  try{const g=await graph(fetcher,token,p.id+"/insights",{metric:"post_media_view,post_total_media_view_unique"});views=metric(g,"post_media_view");unique=metric(g,"post_total_media_view_unique")}catch{metricIssue="Views unavailable; check read_insights permission."}
  try{const g=await graph(fetcher,token,p.id,{fields:"reactions.limit(0).summary(true),comments.limit(0).summary(true),shares"});likes=count(g.reactions?.summary?.total_count);comments=count(g.comments?.summary?.total_count);shares=count(g.shares?.count)}catch{metricIssue=metricIssue||"Engagement metrics unavailable."}
  return {id:p.id,headline:typeof p.message==="string"?p.message.slice(0,160):"Facebook post",createdAt:timestamp(p.created_time),url:pageUrl(p.permalink_url),views,uniqueViewers:unique,reactions:likes,comments,shares,metricIssue};
 }));
 return {pageId:a.page_id,pageName:a.page_name,checkedAt:Date.now(),posts:entries,source:"Meta Graph API",scope:"Latest five published posts; views and unique viewers are lifetime metrics. Unavailable is not zero."};
}
export async function handleSocial(req,env,db,owner,fetcher=fetch){
 const path=new URL(req.url).pathname;
 if(path==="/api/social"&&req.method==="GET"){
  const result=await db.socialList(owner);return result?json(result):error("Sign in again.",401,"auth_required");
 }
 if(req.method!=="POST")return error("Method not allowed.",405,"method");
 let b;try{b=await readBody(req,18000)}catch{return error("Invalid request.",400,"invalid_input")}
 if(!b||typeof b!=="object"||Array.isArray(b))return error("Invalid input.",400,"invalid_input");
 if(path==="/api/social/connect"){
  if(!brands.has(b.brand)||typeof b.token!=="string"||b.token.length<20||b.token.length>4096||!/^[A-Za-z0-9._|:-]+$/.test(b.token)||b.confirmed!==true)return error("Select a brand, enter a Meta Page token and confirm.",400,"invalid_input");
  let me;try{me=await graph(fetcher,b.token,"me",{fields:"id,name,category"});}catch(e){return error(graphMessage(e),422,"meta_connection")}
  if(!facebookId(me.id)||!safeText(me.name,500)||typeof me.category!=="string"||!me.category.trim())return error("This is not a Facebook Page token. Use a Page access token, not a personal profile token.",422,"page_required");
  const stored=await db.socialSave(owner,b.brand,me.id,me.name,seal(b.token,b.brand,me.id,env),randomBytes(16).toString("hex"));
  if(stored.status!==200)return error(stored.status===401?"Session changed. Sign in again.":"This Page is already assigned to another brand.",stored.status,"connection_conflict");
  return json({account:stored.account});
 }
 if(path==="/api/social/disconnect"){
  if(!brands.has(b.brand)||!facebookId(b.pageId)||b.confirmed!==true)return error("Confirm the Page to disconnect.",400,"invalid_input");
  const status=await db.socialDisconnect(owner,b.brand,b.pageId);return status===200?json({disconnected:true}):error("Connection changed or a publication is in flight.",status,"connection_conflict");
 }
 if(path==="/api/social/publish"){
  let j;try{j=normalizePublish(b)}catch(e){return error(e.message,400,"invalid_input")}
  const reserved=await db.socialReserve(owner,j);
  if(reserved.status!==200)return json({error:reserved.job?"This draft already has a publication record. Check history; no duplicate was sent.":reserved.status===429?"Today's ten protected publishing attempts were used.":"Connection or session changed.",code:"not_reserved",job:reserved.job||null},reserved.status);
  const a=reserved.account;let token;
  try{token=unseal(a.token_box,a.brand,a.page_id,env)}catch{const job=await db.socialFinish(j.id,"rejected",null,"Connection could not be decrypted. Reconnect.");return json({error:"Reconnect your Page.",job},422)}
  let result;
  try{result=await graph(fetcher,token,a.page_id+"/feed",{message:j.caption,...(j.link?{link:j.link}:{}),published:j.mode==="now",...(j.at?{scheduled_publish_time:Math.floor(j.at/1000)}:{})},"POST");}
  catch(e){const job=await db.socialFinish(j.id,e.uncertain?"uncertain":"rejected",null,graphMessage(e)+" Check Meta Business Suite before any manual retry.");return json({error:job.issue,job},e.uncertain?502:422)}
  if(!postId(result.id)||(result.id.includes("_")&&!result.id.startsWith(a.page_id+"_"))){const job=await db.socialFinish(j.id,"uncertain",null,"Meta did not return a usable post ID. Do not resend until you check Business Suite.");return json({error:job.issue,job},502)}
  let job=await db.socialFinish(j.id,"accepted",result.id,"Awaiting Meta status readback.");
  try{
   const status=await readPublished(fetcher,token,result.id);
   let issue=status.issue;
   if(j.at&&status.state==="scheduled"&&(!status.scheduledAt||Math.abs(Date.parse(status.scheduledAt)-j.at)>60000))issue="Meta did not confirm the exact scheduled time. Verify it in Business Suite.";
   job=await db.socialUpdateJob(owner,j.id,status.state,status.url,issue,status.publishedAt||null)||job;
  }catch{}
  return json({job},201);
 }
 if(path==="/api/social/refresh"){
  if(typeof b.id!=="string"||b.id.length>120)return error("Invalid record.",400,"invalid_input");
  const record=await db.socialReadJob(owner,b.id);
  if(!record?.job?.provider_id||!record.account)return error("No provider ID or matching Page connection. Check Business Suite.",409,"no_record");
  const token=unseal(record.account.token_box,record.account.brand,record.account.page_id,env);
  try{const s=await readPublished(fetcher,token,record.job.provider_id);const issue=record.job.scheduled_at&&s.state==="scheduled"&&(!s.scheduledAt||Math.abs(Date.parse(s.scheduledAt)-record.job.scheduled_at)>60000)?"Verify exact time in Business Suite.":s.issue;const job=await db.socialUpdateJob(owner,b.id,s.state,s.url,issue,s.publishedAt||null);return job?json({job}):error("Session changed.",401,"auth_required")}catch(e){return error(graphMessage(e)+" Existing record is unchanged.",422,"meta_read")}
 }
 if(path==="/api/social/analytics"){
  if(!brands.has(b.brand))return error("Select a brand.",400,"invalid_input");
  const record=await db.socialReadAccount(owner,b.brand);if(!record)return error("Connect a Facebook Page first.",409,"no_connection");
  const {account:a,cache}=record;
  // 15-minute cache across tabs and reloads, no background polling or artificial zeroes.
  if(cache&&Date.now()-cache.refreshed_at<900000)return json({snapshot:JSON.parse(cache.snapshot),cached:true});
  try{
   const snapshot=await pageAnalytics(fetcher,unseal(a.token_box,a.brand,a.page_id,env),a);
   if(!await db.socialCache(owner,b.brand,a.revision,snapshot))return error("Connection changed. Retry.",409,"connection_conflict");
   return json({snapshot,cached:false});
  }catch(e){if(cache)return json({snapshot:JSON.parse(cache.snapshot),cached:true,stale:true,warning:graphMessage(e)});return error(graphMessage(e),422,"meta_read")}
 }
 return error("Not found.",404,"not_found");
}
export {normalizePublish,graph,pageAnalytics};
