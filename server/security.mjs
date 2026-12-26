import { createHmac, timingSafeEqual, createHash, randomBytes } from "node:crypto";
export const MODEL="gemini-3.5-flash-lite";
export const COOKIE="content_os_session";
const NO_CACHE={"Cache-Control":"no-store","Content-Type":"application/json; charset=utf-8","X-Content-Type-Options":"nosniff"};
export function json(value,status=200,headers={}){return new Response(JSON.stringify(value),{status,headers:{...NO_CACHE,...headers}})}
export const sameOrigin=req=>req.headers.get("origin")===new URL(req.url).origin;
export function safeEqual(x,y){const a=createHash("sha256").update(String(x)).digest(),b=createHash("sha256").update(String(y)).digest();return timingSafeEqual(a,b)}
export function authConfigured(env){return typeof env.CONTENT_OS_OWNER_KEY==="string"&&env.CONTENT_OS_OWNER_KEY.length>=32&&typeof env.CONTENT_OS_SESSION_SECRET==="string"&&env.CONTENT_OS_SESSION_SECRET.length>=32}
export function runtimeEnabled(env){if(!authConfigured(env)||env.CONTENT_AI_ENABLED!=="1"||env.CONTENT_AI_FREE_TIER_CONFIRMED!=="1"||!env.GEMINI_API_KEY||!env.CONTENT_REDIS_REST_TOKEN)return false;try{const url=new URL(env.CONTENT_REDIS_REST_URL);return url.protocol==="https:"&&url.hostname.endsWith(".upstash.io")&&!url.username&&!url.password&&url.pathname==="/"&&!url.search&&!url.hash}catch{return false}}
const sig=(value,env)=>createHmac("sha256",env.CONTENT_OS_SESSION_SECRET).update(value+"."+createHash("sha256").update(env.CONTENT_OS_OWNER_KEY).digest("hex")).digest("base64url");
export function signSession(env,now=Date.now()){const value=Math.floor(now/1000+12*3600)+"."+randomBytes(16).toString("base64url");return value+"."+sig(value,env)}
export function validSession(req,env,now=Date.now()){
 if(!authConfigured(env))return false;
 const raw=req.headers.get("cookie")||"";const c=raw.split(/;\s*/).find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||"";
 if(c.length>180||!/^\d+\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/.test(c))return false;
 const [expires,nonce,mac]=c.split(".");let exp=Number(expires);if(!Number.isFinite(exp)||exp<=Math.floor(now/1000)||exp>Math.floor(now/1000)+12*3600)return false;return safeEqual(sig(expires+"."+nonce,env),mac)
}
export function cookie(token,age){return COOKIE+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age}
export async function readBody(req,max=12000){
 if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error("invalid_body");
 const len=Number(req.headers.get("content-length")||0);if(len>max)throw Error("too_large");let b=0,parts=[],reader=req.body?.getReader();if(!reader)throw Error("invalid_body");
 try{while(true){const {done,value}=await reader.read();if(done)break;b+=value.byteLength;if(b>max){await reader.cancel();throw Error("too_large")}parts.push(Buffer.from(value))}return JSON.parse(Buffer.concat(parts).toString("utf8"))}catch(e){throw Error(e.message==="too_large"?"too_large":"invalid_body")}finally{reader.releaseLock()}
}
export function dailyLimit(env){const v=Number(env.CONTENT_AI_DAILY_LIMIT||8);return Number.isInteger(v)&&v>=1&&v<=10?v:8}
const LUA="local n=tonumber(redis.call('GET',KEYS[1]) or '0'); if n>=tonumber(ARGV[1]) then return -1 end; n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],172800) end; return n";
export async function reserve(env,fetcher=fetch,now=new Date()){
 // Daily counter is shared across function instances, not in-memory. Reserve
 // before inference; every attempted request counts even if provider fails.
 const day=now.toISOString().slice(0,10),key="content-os:v2:ai:"+day;
 let r=await fetcher(env.CONTENT_REDIS_REST_URL,{method:"POST",headers:{"Authorization":"Bearer "+env.CONTENT_REDIS_REST_TOKEN,"Content-Type":"application/json"},body:JSON.stringify(["EVAL",LUA,"1",key,String(dailyLimit(env))]),signal:AbortSignal.timeout(5000),redirect:"error"});
 if(!r.ok)throw Error("quota_unavailable");let v=await r.json();if(v.error||!Number.isInteger(v.result)||v.result< -1||v.result===0||v.result>dailyLimit(env))throw Error("quota_unavailable");return v.result;
}
