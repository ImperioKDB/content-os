export const CHANNELS = {
  whatsapp: {label:"WhatsApp Community",short:"WhatsApp",icon:"WA"},
  nacos: {label:"NACOS Hub",short:"NACOS",icon:"NH"},
  instagram: {label:"Instagram",short:"Instagram",icon:"IG"},
  facebook: {label:"Facebook",short:"Facebook",icon:"FB"},
  linkedin: {label:"LinkedIn",short:"LinkedIn",icon:"IN"},
  tiktok: {label:"TikTok",short:"TikTok",icon:"TT"},
  youtube: {label:"YouTube Shorts",short:"Shorts",icon:"YT"},
  x: {label:"X",short:"X",icon:"X"}
};
export const BRANDS=[
  {id:"scholars",name:"Scholars",initials:"S",color:"#8DD6F1",tone:"Helpful, precise and optimistic. Clear everyday English for Nigerian students. Verify every claim and deadline. Never imply guaranteed funding.",cta:"Discover verified opportunities on https://www.scholars.com.ng",pillars:"Verified scholarships, application tips, student stories, resource guides",channels:["whatsapp","nacos","instagram","facebook"]},
  {id:"imperio",name:"Imperio Labs",initials:"I",color:"#D2F87D",tone:"Confident, practical and concise. Show real work and tangible outcomes. No fabricated clients or metrics.",cta:"Let's talk about your website or digital product.",pillars:"Project showcases, business website advice, behind the scenes, client outcomes",channels:["linkedin","instagram","facebook"]},
  {id:"bright",name:"Bright",initials:"B",color:"#E9BDFF",tone:"Reflective, ambitious and honest. First-person founder voice. Share lessons, failures and genuine milestones.",cta:"Follow my journey building technology that helps people.",pillars:"Founder journey, software engineering, lessons, fellowship progress",channels:["linkedin","x","instagram"]}
];
export const TEMPLATES={
  scholarship:{label:"Scholarship / opportunity alert",hint:"Verified eligibility, benefits, deadline, official source and live Scholars link."},
  education:{label:"Educational post",hint:"One useful lesson, 2–3 actionable tips, and a clear takeaway."},
  founder:{label:"Founder update",hint:"What happened, what you learned, what comes next."},
  project:{label:"Project showcase",hint:"Problem, what you built, confirmed evidence, and next step."},
  video:{label:"Faceless video / short",hint:"Hook, narration beats, visual cue ideas, and closing message."},
  custom:{label:"Custom post",hint:"Enter the information you want to communicate."}
};
export const STATUS_LABELS={idea:"Idea",draft:"Draft",approved:"Ready",scheduled:"Planned",published:"Posted"};
export const DEFAULT_GOAL=5;
export const clone=v=>JSON.parse(JSON.stringify(v));
export const uid=()=>globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
export function lagosDate(base=new Date()){
 let p=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Lagos",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(base);
 let o=Object.fromEntries(p.map(x=>[x.type,x.value]));return o.year+"-"+o.month+"-"+o.day;
}
export function addDays(date,offset){const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)}
export function weekStart(date){let d=new Date(date+"T12:00:00Z").getUTCDay();return addDays(date,-((d+6)%7))}
export function dateLabel(date,opts={weekday:"short",month:"short",day:"numeric"}){return new Intl.DateTimeFormat("en-GB",{...opts,timeZone:"UTC"}).format(new Date(date+"T12:00:00Z"))}
export function safeUrl(v){try{const u=new URL(v);return ["http:","https:"].includes(u.protocol)?u.href:""}catch{return ""}}
export function sourceLink(url,channel){
 const safe=safeUrl(url); if(!safe)return "";const u=new URL(safe);
 if(!["scholars.com.ng","www.scholars.com.ng"].includes(u.hostname))return u.href;
 // Source-isolated tracking: only verified listing URLs; no duplicate content.
 if(channel==="nacos"){u.searchParams.delete("ref");u.searchParams.set("utm_source","nacos_opportunities_hub");u.searchParams.set("utm_medium","whatsapp");u.searchParams.set("utm_campaign","nacos-hub-2026-12");}
 else if(channel==="whatsapp"){for(const k of ["utm_source","utm_medium","utm_campaign"])u.searchParams.delete(k);u.searchParams.set("ref","839d7530-28a6-44a9-bc8f-67e1eee02ad9");}
 else{u.searchParams.delete("ref");u.searchParams.set("utm_source",channel);u.searchParams.set("utm_medium","social");u.searchParams.set("utm_campaign","content-os");}
 return u.href
}
function clean(s){return String(s??"").trim()}
function bullets(s){return clean(s).split(/\r?\n/).map(x=>x.replace(/^\s*[-•]\s*/,"").trim()).filter(Boolean).map(x=>"• "+x).join("\n")}
export function buildCaption(post,brand,channel){
 const title=clean(post.title),notes=clean(post.notes),link=sourceLink(post.link,channel);
 const cta=brand.cta?clean(brand.cta):"";
 if(post.template==="scholarship"){
   // No invented facts: all award information comes directly from the user.
   const fields=post.details||{};
   if(channel==="whatsapp"||channel==="nacos"){
     let s="✅ *OPPORTUNITY ALERT: "+title.toUpperCase()+"*\n\n*CATEGORY:*\n⏺️ "+(clean(fields.category)||"Not specified")+
       "\n\n🌍 *ELIGIBILITY:*\n"+(bullets(fields.eligibility)||"To verify")+
       "\n\n🏆 *BENEFITS:*\n"+(bullets(fields.benefits)||"To verify")+
       "\n\n📅 *DEADLINE:*\n"+(clean(fields.deadline)||"Not specified")+
       "\n\n*APPLY HERE:*\n"+(link||"Add verified Scholars link")+
       "\n\n🔊 Share with eligible students.";
     if(channel==="whatsapp")s+="\n\n*Join our scholarship community* 👇\nhttps://chat.whatsapp.com/G2MEKNzsV0O7kXqDQ0sws7";
     else s+="\n\nSign up on Scholars to check your eligibility and get reminders.";
     return s;
   }
   let s=title+"\n\n"+[clean(fields.category),clean(fields.benefits),clean(fields.eligibility),fields.deadline?"Deadline: "+fields.deadline:""].filter(Boolean).join("\n\n");
   if(link)s+="\n\nDetails: "+link;return s;
 }
 if(post.template==="video"&&(channel==="tiktok"||channel==="youtube"||channel==="instagram")){
   return ["HOOK: "+title,"VOICEOVER NOTES:\n"+(notes||"Write the main message."),"VISUAL PLAN:\n• Open on the problem or context.\n• Show the key action or proof.\n• End with a clear takeaway.",link||cta].filter(Boolean).join("\n\n");
 }
 if(channel==="whatsapp"||channel==="nacos")return ["*"+title+"*",notes,link||cta].filter(Boolean).join("\n\n");
 if(channel==="instagram")return [title,notes,"Save this for later.",link||cta].filter(Boolean).join("\n\n");
 if(channel==="linkedin")return [title,notes,link||cta].filter(Boolean).join("\n\n");
 if(channel==="tiktok"||channel==="youtube")return ["Hook: "+title,notes,link||cta].filter(Boolean).join("\n\n");
 return [title,notes,link||cta].filter(Boolean).join("\n\n");
}
export function aiPrompt(post,brand){
 const targets=post.channels.map(x=>CHANNELS[x]?.label).filter(Boolean).join(", ");
 const verified=post.template==="scholarship"?JSON.stringify(post.details||{},null,2):"";
 return ["Create original platform-specific content for "+brand.name+".","Voice: "+brand.tone,"Content pillars: "+brand.pillars,"Topic: "+post.title,"Format: "+TEMPLATES[post.template]?.label,"My verified notes:\n"+(post.notes||"(no notes supplied)"),verified?"Scholarship facts supplied by me:\n"+verified:"",post.link?"Reference URL: "+post.link:"","Target platforms: "+targets,"CTA: "+brand.cta,"Return a separate draft for each platform. No fabricated facts, invented achievements, testimonials, award details or deadlines. If information is missing, mark it for verification. For scholarship WhatsApp drafts use uppercase title, category, eligibility, benefits, deadline and live Scholars link; generate separate NACOS and personal community referral versions. For short-form video, add a 20–35 second narration and a shot list. For carousels, supply concise slide copy. Keep posts natural and useful rather than salesy. Do not publish anything."].filter(Boolean).join("\n\n")
}
export function makePost(data={}){
 const brand=BRANDS.find(x=>x.id===data.brand)||BRANDS[0];
 return {id:uid(),title:"",brand:brand.id,template:"custom",notes:"",link:"",official:"",details:{category:"",eligibility:"",benefits:"",deadline:""},channels:[...brand.channels],captions:{},approved:false,posted:{},date:"",time:"09:00",media:"",updatedAt:new Date().toISOString(),...data};
}
export function status(post,now=lagosDate()){
 if(post.channels.length&&post.channels.every(x=>post.posted[x]?.at))return "published";
 if(post.approved&&post.date)return "scheduled";
 if(post.approved)return "approved";
 if(Object.keys(post.captions).some(x=>clean(post.captions[x])))return "draft";
 return "idea"
}
export function seed(now=lagosDate()){
 const next=addDays(now,1);
 return {version:1,brands:clone(BRANDS),goal:DEFAULT_GOAL,posts:[
   makePost({title:"Three scholarship mistakes students keep making",brand:"scholars",template:"education",notes:"Idea starter: Explain how to check eligibility, prepare documents early, and set a reminder. Confirm examples before publishing.",channels:["whatsapp","instagram","facebook"],date:next}),
   makePost({title:"What building Scholars taught me this week",brand:"bright",template:"founder",notes:"Idea starter: Share a genuine lesson about reliability and student feedback. Add your own experience and evidence.",channels:["linkedin","instagram"],date:addDays(now,2)}),
   makePost({title:"A better website starts with a better customer journey",brand:"imperio",template:"education",notes:"Idea starter: Explain clear offers, mobile-first UX and an easy enquiry flow.",channels:["linkedin","facebook"],date:addDays(now,3)})
  ],createdAt:new Date().toISOString()}
}
export function validateState(value){
 if(!value||value.version!==1||!Array.isArray(value.brands)||!Array.isArray(value.posts)||value.posts.length>1000)throw Error("This is not a valid Content OS backup.");
 const ids=new Set(BRANDS.map(b=>b.id)),chs=Object.keys(CHANNELS);
 const brands=BRANDS.map(base=>{let b=value.brands.find(x=>x?.id===base.id);return {...base,tone:clean(b?.tone??base.tone).slice(0,1200),cta:clean(b?.cta??base.cta).slice(0,1200),pillars:clean(b?.pillars??base.pillars).slice(0,1200),channels:[...new Set((Array.isArray(b?.channels)?b.channels:base.channels).filter(c=>chs.includes(c)))]}});
 const posts=[],seen=new Set(); for(const p of value.posts){
   if(!p||typeof p.id!=="string"||!p.id||seen.has(p.id)||!ids.has(p.brand)||!TEMPLATES[p.template]||!Array.isArray(p.channels))throw Error("Backup contains an invalid content entry.");
   seen.add(p.id);
   const channels=[...new Set(p.channels.filter(x=>chs.includes(x)))],captions={},posted={},details={};
   if(!channels.length)throw Error("Content entry has no channel.");
   for(const c of channels){if(p.captions&&typeof p.captions[c]==="string")captions[c]=p.captions[c].slice(0,30000);let v=p.posted?.[c];if(v&&typeof v.at==="string"&&!Number.isNaN(Date.parse(v.at)))posted[c]={at:v.at,url:safeUrl(v.url),views:Math.max(0,Number(v.views)||0),engagements:Math.max(0,Number(v.engagements)||0),signups:Math.max(0,Number(v.signups)||0)};}
   for(const k of ["category","eligibility","benefits","deadline"])details[k]=clean(p.details?.[k]).slice(0,6000);
   const date=typeof p.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&Number.isFinite(Date.parse(p.date+"T12:00:00Z"))?p.date:"";
   const time=typeof p.time==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)?p.time:"09:00";
   posts.push({id:p.id,brand:p.brand,title:clean(p.title).slice(0,240),template:p.template,notes:clean(p.notes).slice(0,16000),link:clean(p.link).slice(0,2000),official:clean(p.official).slice(0,2000),details,channels,captions,approved:p.approved===true,posted,date,time,media:clean(p.media).slice(0,2000),updatedAt:typeof p.updatedAt==="string"?p.updatedAt:new Date().toISOString()})
 }
 return {version:1,brands,posts,goal:Math.max(1,Math.min(100,Math.floor(Number(value.goal)||DEFAULT_GOAL))),createdAt:typeof value.createdAt==="string"?value.createdAt:new Date().toISOString()}
}
export function checkReady(post){
 if(!clean(post.title))return "Add a title first.";
 if(!post.channels.length)return "Choose at least one channel.";
 if(post.channels.some(x=>!clean(post.captions[x])))return "Build or write a draft for every selected channel.";
 if(post.template==="scholarship"){
  if(!safeUrl(post.link)||!safeUrl(post.official))return "Add the live listing and official source URLs.";
  const listing=new URL(post.link);if(!["scholars.com.ng","www.scholars.com.ng"].includes(listing.hostname)||!/^\/(scholarship|opportunity)\/[^/]+/.test(listing.pathname))return "Add the actual Scholars scholarship or opportunity listing URL.";
  const d=post.details;if(!clean(d.category)||!clean(d.eligibility)||!clean(d.benefits)||!clean(d.deadline))return "Complete the verified scholarship facts.";
 }
 return "";
}
export function countStats(posts,now=lagosDate()){
 const start=weekStart(now),end=addDays(start,6);
 return {ideas:posts.filter(p=>status(p)==="idea").length,drafts:posts.filter(p=>status(p)==="draft").length,ready:posts.filter(p=>["approved","scheduled"].includes(status(p))).length,posted:posts.filter(p=>p.channels.some(c=>{const a=p.posted[c]?.at; if(!a)return false;const d=lagosDate(new Date(a));return d>=start&&d<=end})).length,channelsPosted:posts.reduce((n,p)=>n+Object.values(p.posted).filter(v=>{if(!v.at)return false;let d=lagosDate(new Date(v.at));return d>=start&&d<=end;}).length,0)}
}
export function escapeICS(s){return String(s).replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,")}
export function calendarFile(posts){
 let lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Content OS//Planner//EN","CALSCALE:GREGORIAN"];
 const dt=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
 for(const p of posts.filter(p=>p.date&&p.approved&&status(p)!=="published")){
  const at=new Date(p.date+"T"+(p.time||"09:00")+":00+01:00");if(!Number.isFinite(at.getTime()))continue;
  const ts=at.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,""), end=new Date(at.getTime()+15*60000).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  lines.push("BEGIN:VEVENT","UID:"+escapeICS(p.id)+"@content-os","DTSTAMP:"+dt,"DTSTART:"+ts,"DTEND:"+end,"SUMMARY:"+escapeICS("Publish: "+p.title),"DESCRIPTION:"+escapeICS("Review and manually publish to "+p.channels.map(c=>CHANNELS[c].label).join(", ")),"END:VEVENT");
 }
 return lines.concat("END:VCALENDAR").join("\r\n")+"\r\n"
}

const PLAN_BANK={
 scholars:[
 ["A scholarship application checklist that actually helps","education","Explain how to verify eligibility, collect required documents and set a deadline reminder."],
 ["How to tell when a scholarship announcement is legitimate","education","Show students how to check the original provider, deadline and official application steps."],
 ["One verified opportunity to watch this week","scholarship","Research a live opportunity and fill every fact from the official source before approving."],
 ["Why eligible students miss application deadlines","video","Explain one genuine mistake, a simple reminder habit and the next action."],
 ["A useful resource from Scholars","education","Choose a live Resource Center guide and summarize a practical takeaway."],
 ["Student question of the week","education","Choose a real community question and answer it accurately without sharing personal details."],
 ["What students should prepare before applying","education","Pick one document or application skill and explain how to prepare."]
 ],
 imperio:[
 ["A good business website starts with the customer","education","Share one practical way to improve a customer journey."],
 ["Behind the build: a real design decision","project","Pick an actual project, explain the problem and the decision you made."],
 ["The difference between a website and a sales tool","education","Explain a clear offer, mobile-first performance and a simple enquiry flow."],
 ["One design detail worth improving","video","Show a real before-and-after or walkthrough. Avoid fabricated results."],
 ["A project I am proud of","project","Select a real project, summarize the scope and link to actual evidence."],
 ["Three questions to ask before building a website","education","Give useful discovery questions for business owners."],
 ["A lesson from a recent development sprint","founder","Describe an actual problem and what you learned."]
 ],
 bright:[
 ["What I'm learning as a student founder","founder","Add a true recent experience and one useful lesson."],
 ["One thing I improved in Scholars this week","founder","Use a genuinely shipped feature or verified fix. Explain why it matters."],
 ["A developer mistake I won't repeat","education","Share an actual debugging lesson and how you'll avoid it next time."],
 ["A short behind-the-scenes build update","video","Describe your actual work, one challenge and the next milestone."],
 ["How I balance building and learning","founder","Share your current routine and what is or isn't working."],
 ["A meaningful milestone, honestly explained","founder","Only use numbers you can verify; distinguish registrations from active users."],
 ["A principle I want to carry into 2027","founder","Write about a personal principle connected to a genuine experience."]
 ]
};
export function weeklyIdeas(brand,existing,goal,now=lagosDate()){
 const n=Math.min(7,Math.max(1,Number(goal)||5));
 const topics=PLAN_BANK[brand.id]||PLAN_BANK.bright;
 const start=addDays(now,1),out=[];
 for(let i=0;i<n;i++){
  const [title,template,notes]=topics[i];
  const date=addDays(start,i);
  if(existing.some(p=>p.brand===brand.id&&p.title===title&&p.date===date))continue;
  const channels=brand.channels.length?[...brand.channels]:["whatsapp"];
  out.push(makePost({title,template,brand:brand.id,date,notes:"Idea starter: "+notes,channels}));
 }
 return out;
}
