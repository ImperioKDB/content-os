import {BRANDS,validateState,checkReady,lagosDate} from "./model.mjs";
const $=s=>document.querySelector(s),KEY="bright-content-os-v1";
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const formatDate=x=>{try{return new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"}).format(new Date(x))+" WAT"}catch{return "—"}};
const num=x=>Number.isSafeInteger(x)?x.toLocaleString():"—";
const labels={accepted:"Accepted by Meta",scheduled:"Scheduled on Facebook",published:"Published",sending:"Submitting",uncertain:"Needs review — do not resend",rejected:"Rejected — check Meta before retrying"};
const safeFacebookUrl=x=>{try{const u=new URL(x);return u.protocol==="https:"&&/(^|\.)facebook\.com$/i.test(u.hostname)&&!u.username&&!u.password?u.href:""}catch{return ""}};
let accounts=[],jobs=[],busy=false,brand="scholars",local=null,draft=new URLSearchParams(location.search).get("draft")||"",refreshing=false;
function notice(message){$("#notice").textContent=message;$("#notice").hidden=false}
function clearNotice(){$("#notice").hidden=true;$("#notice").textContent=""}
async function api(path,body,ms=30000){
 const r=await fetch("/api/"+path,{method:body===undefined?"GET":"POST",credentials:"same-origin",cache:"no-store",...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),signal:AbortSignal.timeout(ms)});
 const d=await r.json();if(!r.ok){const e=Error(d.error||"Request failed.");e.status=r.status;e.result=d;throw e}return d;
}
function state(){try{return validateState(JSON.parse(localStorage.getItem(KEY)||"null"))}catch{return null}}
function account(){return accounts.find(x=>x.brand===brand)}
function selected(){return local?.posts.find(p=>p.id===$("#post-select").value&&p.brand===brand)}
function eligible(p){return p.brand===brand&&p.approved&&p.channels.includes("facebook")&&typeof p.captions.facebook==="string"&&p.captions.facebook.trim()&&!p.posted.facebook?.at&&!checkReady(p)&&!jobs.some(j=>j.brand===brand&&j.postRef===p.id)}
function setBusy(value){busy=value;$("#connect-form button").disabled=value;$("#disconnect").disabled=value;$("#reload-history").disabled=value;$("#social-brand").disabled=value;updateSubmit()}
function renderAccount(){
 const a=account();$("#connection-title").textContent=a?a.pageName:"Connect a Facebook Page";$("#connection-status").textContent=a?"Page connected":"Not connected";
 $("#connection-info").textContent=a?"Connected to Facebook Page "+a.pageName+". Page access was validated; publishing and insights still depend on Meta permissions. Reconnect here if authorization expires.":"Connect a Page you manage. The Page token is encrypted on your server; it never goes to browser storage, backups or AI.";
 $("#connect-form button").textContent=a?"Replace Page connection":"Validate & connect Page";$("#disconnect").hidden=!a;
}
function renderDrafts(preferred=""){
 local=state();const posts=(local?.posts||[]).filter(eligible),sel=$("#post-select"),wanted=preferred||sel.value;
 sel.innerHTML='<option value="">'+(posts.length?"Select an approved Facebook draft":"No eligible saved drafts")+'</option>'+posts.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.title)+'</option>').join("");
 if(posts.some(p=>p.id===wanted))sel.value=wanted;
 updatePreview();
}
function updatePreview(){
 const p=selected();$("#post-preview").hidden=!p;$("#caption-preview").textContent=p?.captions.facebook||"";$("#link-preview").textContent=p?.link?"Website link: "+p.link:"";
 if(p?.date)$("#publish-date").value=p.date;else $("#publish-date").value=lagosDate();
 $("#publish-time").value=p?.time||"12:00";$("#approve-send").checked=false;updateMode();
}
function updateMode(){const mode=$("#mode").value;$("#scheduled-fields").hidden=mode==="now";$("#publish-date").required=mode==="schedule";$("#publish-time").required=mode==="schedule";$("#submit-publish").textContent=mode==="now"?"Publish now on Facebook":"Schedule on Facebook";updateSubmit()}
function updateSubmit(){$("#submit-publish").disabled=busy||!account()||!selected()||!$("#approve-send").checked}
function renderHistory(){
 const records=jobs.filter(j=>j.brand===brand);
 $("#social-history").innerHTML=records.length?records.map(j=>{
  const link=safeFacebookUrl(j.permalink);
  return '<article class="publish-record"><div class="spread"><strong>'+esc(j.title)+'</strong><span class="pill">'+esc(labels[j.state]||j.state)+'</span></div><p>'+esc(j.pageName)+' · '+esc(j.mode==="now"?"Immediate publish":formatDate(j.scheduledAt))+'</p>'+(j.issue?'<p class="hint">'+esc(j.issue)+'</p>':"")+(j.checkedAt?'<small>Checked '+esc(formatDate(j.checkedAt))+'</small>':"")+'<div class="row">'+(link?'<a href="'+esc(link)+'" rel="noopener noreferrer" target="_blank">View on Facebook ↗</a>':"")+'</div></article>';
 }).join(""):'<div class="empty"><h3>No submissions yet</h3><p>Only posts you explicitly approve and submit appear here.</p></div>';
}
async function syncConfirmed(){
 // Preserve manually logged data; only mark the exact saved caption Meta confirmed.
 const current=state();if(!current)return;
 const changedIds=new Set();
 for(const j of jobs.filter(x=>x.state==="published"&&x.publishedAt&&x.captionHash)){
  const p=current.posts.find(x=>x.id===j.postRef&&x.brand===j.brand&&x.channels.includes("facebook"));
  if(!p||p.posted.facebook?.at||!p.approved)continue;
  const bytes=new TextEncoder().encode(p.captions.facebook.trim());
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(x=>x.toString(16).padStart(2,"0")).join("");
  if(hash!==j.captionHash)continue;
  p.posted.facebook={at:j.publishedAt,url:safeFacebookUrl(j.permalink),views:0,engagements:0,signups:0};p.updatedAt=new Date().toISOString();changedIds.add(p.id);
 }
 if(changedIds.size){
  // Avoid replacing a workspace changed in another tab while hashing.
  let before;try{before=localStorage.getItem(KEY)}catch{return}const original=state();if(!original)return;
  for(const p of current.posts.filter(x=>changedIds.has(x.id))){const live=original.posts.find(x=>x.id===p.id);if(p.posted.facebook?.at&&live&&!live.posted.facebook?.at&&live.captions.facebook===p.captions.facebook&&live.approved)live.posted.facebook=p.posted.facebook;}
  if(localStorage.getItem(KEY)===before)try{localStorage.setItem(KEY,JSON.stringify(original))}catch{notice("Facebook confirmed publication; local storage could not be updated. History is still available.")}
 }
}
async function refreshHistory(check=false){
 const data=await api("social");accounts=data.accounts;jobs=data.jobs;
 if(check){
  const targets=jobs.filter(j=>j.brand===brand&&j.providerId&&["accepted","scheduled"].includes(j.state)).slice(0,5);
  const results=await Promise.allSettled(targets.map(job=>api("social/refresh",{id:job.id},15000)));for(const r of results)if(r.status==="fulfilled"){const updated=r.value.job;jobs=jobs.map(j=>j.id===updated.id?updated:j)}else notice(r.reason.message)
 }
 await syncConfirmed();renderAccount();renderDrafts(draft);draft="";renderHistory();
}
async function analytics(){
 if(refreshing)return;if(!account()){$("#connected-insights").innerHTML='<p class="hint">Connect the selected brand’s Facebook Page first.</p>';return}
 refreshing=true;const currentBrand=brand;$("#refresh-analytics").disabled=true;$("#connected-insights").textContent="Reading Facebook insights…";
 try{
  const d=await api("social/analytics",{brand:currentBrand},30000);if(brand!==currentBrand)return;
  const s=d.snapshot,posts=s.posts||[];
  $("#connected-insights").innerHTML='<div class="notice">Source: Meta Graph API · '+esc(formatDate(s.checkedAt))+(d.stale?" · stale (last successful read)":d.cached?" · cached":"")+(d.warning?" · "+esc(d.warning):"")+'</div><p class="hint">'+esc(s.scope)+'</p>'+posts.map(p=>{
   const link=safeFacebookUrl(p.url);return '<article class="publish-record"><strong>'+esc(p.headline)+'</strong><small>'+esc(formatDate(p.createdAt))+'</small><div class="connected-metrics">'+[["Views",p.views],["Unique viewers",p.uniqueViewers],["Reactions",p.reactions],["Comments",p.comments],["Shares",p.shares]].map(([l,v])=>'<div><span>'+l+'</span><b>'+num(v)+'</b></div>').join("")+'</div>'+(p.metricIssue?'<p class="hint">'+esc(p.metricIssue)+'</p>':"")+(link?'<a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">Open post ↗</a>':"")+'</article>'
  }).join("")+(!posts.length?'<p>No published posts returned.</p>':"");
 }catch(e){if(brand===currentBrand)$("#connected-insights").textContent=e.message}
 finally{refreshing=false;$("#refresh-analytics").disabled=false;if(brand!==currentBrand)analytics()}
}
async function initialize(){
 try{const status=await api("session");
  if(!status.configured){notice("Use your one-time Content OS setup link first.");return}
  if(!status.authenticated){$("#login-panel").hidden=false;return}
  $("#login-panel").hidden=true;$("#social-workspace").hidden=false;
  local=state();const chosen=local?.posts.find(p=>p.id===draft);if(chosen)brand=chosen.brand;
  $("#social-brand").innerHTML=BRANDS.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+'</option>').join("");$("#social-brand").value=brand;
  await refreshHistory();analytics();refreshHistory(true).catch(e=>notice(e.message));
 }catch(e){notice(e.message)}
}
$("#social-login").onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector("button"),key=$("#login-key").value;btn.disabled=true;clearNotice();try{await api("session",{key});$("#login-key").value="";await initialize()}catch(e){notice(e.message)}finally{btn.disabled=false}};
$("#social-brand").onchange=()=>{brand=$("#social-brand").value;clearNotice();$("#connect-form").reset();renderAccount();renderDrafts();renderHistory();analytics()};
$("#post-select").onchange=updatePreview;$("#mode").onchange=()=>{$("#approve-send").checked=false;updateMode()};$("#approve-send").onchange=updateSubmit;
for(const id of ["#publish-date","#publish-time"])$(id).onchange=()=>{$("#approve-send").checked=false;updateSubmit()};
$("#connect-form").onsubmit=async e=>{e.preventDefault();if(busy)return;let token=$("#page-token").value.trim();if(!token)return;setBusy(true);clearNotice();try{const d=await api("social/connect",{brand,token,confirmed:true});notice("Validated Facebook Page: "+d.account.pageName+". Verify the name before publishing.");await refreshHistory();analytics()}catch(e){notice(e.message)}finally{token="";e.target.reset();setBusy(false)}};
$("#disconnect").onclick=async()=>{const a=account();if(busy||!a||!confirm("Disconnect "+a.pageName+"? Its posts already scheduled in Meta will still publish. Cancel them separately in Business Suite if needed."))return;setBusy(true);try{await api("social/disconnect",{brand,pageId:a.pageId,confirmed:true});await refreshHistory();analytics();notice("Page disconnected. Native scheduled posts are unchanged.")}catch(e){notice(e.message)}finally{setBusy(false)}};
$("#schedule-form").onsubmit=async e=>{
 e.preventDefault();if(busy)return;const a=account(),p=selected(),fresh=state()?.posts.find(x=>x.id===p?.id);
 if(!a||!p||!fresh||!eligible(fresh)||fresh.captions.facebook!==p.captions.facebook||fresh.link!==p.link||!$("#approve-send").checked){notice("Draft or connection changed. Select the approved draft again.");renderDrafts();return}
 const mode=$("#mode").value,at=mode==="schedule"?Date.parse($("#publish-date").value+"T"+$("#publish-time").value+":00+01:00"):null;
 if(mode==="schedule"&&(!Number.isFinite(at)||at<Date.now()+11*60000||at>Date.now()+29*86400000)){notice("Choose a time 11 minutes to 29 days ahead (WAT).");return}
 if(!confirm((mode==="now"?"Publish now":"Schedule for "+formatDate(at))+" on "+a.pageName+"? This sends your approved caption directly to Facebook."))return;
 setBusy(true);clearNotice();
 try{const d=await api("social/publish",{brand,pageId:a.pageId,postRef:p.id,title:p.title,caption:p.captions.facebook,link:p.link||"",mode,at,confirmed:true},35000);
  notice(labels[d.job.state]||"Meta accepted the request. Check the history.");await refreshHistory();analytics()
 }catch(e){notice(e.status?e.message:"Result could not be confirmed. Do not resubmit until you check Meta Business Suite.");try{await refreshHistory()}catch{}}
 finally{$("#approve-send").checked=false;setBusy(false)}
};
$("#reload-history").onclick=async()=>{if(busy)return;setBusy(true);try{await refreshHistory(true)}catch(e){notice(e.message)}finally{setBusy(false)}};
$("#refresh-analytics").onclick=analytics;
initialize();
