import {authConfigured,runtimeEnabled,sameOrigin,validSession,signSession,cookie,safeEqual,readBody,json,dailyLimit} from "../server/security.mjs";
export function createSessionHandler(env=process.env){
 return async function handler(req){
  if(req.method==="GET")return json({configured:authConfigured(env),enabled:runtimeEnabled(env),authenticated:validSession(req,env),model:"gemini-3.5-flash-lite",dailyLimit:dailyLimit(env)});
  if(!["POST","DELETE"].includes(req.method))return json({error:"Method not allowed."},405);
  if(!sameOrigin(req))return json({error:"Forbidden origin."},403);
  if(req.method==="DELETE")return json({authenticated:false},200,{"Set-Cookie":cookie("",0)});
  if(!authConfigured(env))return json({error:"Owner authentication has not been configured."},503);
  let body;try{body=await readBody(req,2000)}catch{return json({error:"Invalid request."},400)}
  if(typeof body?.key!=="string"||body.key.length>300||!safeEqual(body.key,env.CONTENT_OS_OWNER_KEY))return json({error:"Invalid owner key."},401);
  return json({authenticated:true,enabled:runtimeEnabled(env)},200,{"Set-Cookie":cookie(signSession(env),43200)})
 }
}
export default {fetch:createSessionHandler()};
