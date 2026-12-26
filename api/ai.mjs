import {runtimeEnabled,validSession,sameOrigin,json,readBody,reserve,dailyLimit,MODEL} from "../server/security.mjs";
import {normalizeInput,generate} from "../server/ai-provider.mjs";
export function createAIHandler(env=process.env,fetcher=fetch){
 return async function handler(req){
  if(req.method!=="POST")return json({error:"Method not allowed."},405);
  if(!sameOrigin(req))return json({error:"Forbidden origin."},403);
  if(!validSession(req,env))return json({error:"Unlock the AI drafting engine first.",code:"auth_required"},401);
  if(!runtimeEnabled(env))return json({error:"AI drafting is not enabled. Use local templates.",code:"not_configured"},503);
  let normalized;try{normalized=normalizeInput(await readBody(req,14000))}catch(e){return json({error:e.message==="missing_facts"?"Add the complete verified scholarship facts and source links before generation.":"Check the topic, selected channels and text length.",code:e.message},400)}
  let used;try{used=await reserve(env,fetcher)}catch{return json({error:"Usage protection is unavailable. No model was called.",code:"quota_unavailable"},503)}
  if(used===-1)return json({error:"Today's drafting limit has been reached. Use local templates or return tomorrow.",code:"daily_limit"},429);
  try{const drafts=await generate(env,normalized,fetcher);return json({drafts,model:MODEL,remaining:dailyLimit(env)-used,reviewRequired:true})}
  catch(e){const message={provider_quota:"Free provider quota reached. No automatic retry.",provider_access:"The configured free provider key cannot access this model.",provider_unavailable:"The model is temporarily unavailable. Try templates instead.",provider_rejected:"The model rejected the request.",invalid_output:"The model did not produce valid drafts. Your existing content is unchanged."}[e.message]||"Generation could not complete. Your existing content is unchanged.";return json({error:message,code:"generation_failed"},502)}
 }
}
export default {fetch:createAIHandler()};
