const $=s=>document.querySelector(s);
const form=$("#recovery-form"),feedback=$("#recovery-feedback"),code=$("#new-code"),saved=$("#saved-code"),submit=$("#submit-recovery");
let mode="enroll",nextCode="",busy=false;
const show=message=>{feedback.hidden=false;feedback.textContent=message};
function update(){submit.disabled=busy||!nextCode||!saved.checked}
function setMode(value){
 mode=value;form.reset();nextCode="";code.value="";$("#code-panel").hidden=true;feedback.hidden=true;$("#success-note").hidden=true;form.hidden=false;
 const reset=mode==="reset";
 $("#heading").textContent=reset?"Reset your passphrase.":"Keep access to your studio.";
 $("#intro").textContent=reset?"Use your previously saved recovery code. Choose a different passphrase and save a replacement code. Your drafts stay on this device.":"Set up a private recovery code while you know your passphrase. Activating a new code replaces any earlier code and signs out older sessions.";
 $("#enroll-mode").className=reset?"ghost":"secondary";$("#reset-mode").className=reset?"secondary":"ghost";
 $("#enroll-mode").setAttribute("aria-pressed",String(!reset));$("#reset-mode").setAttribute("aria-pressed",String(reset));
 $("#old-code-field").hidden=!reset;$("#old-code").required=reset;
 $("#confirm-field").hidden=!reset;$("#confirm-key").required=reset;
 $("#key-label").textContent=reset?"New AI passphrase":"Current AI passphrase";$("#recovery-key").autocomplete=reset?"new-password":"current-password";
 submit.textContent=reset?"Reset and sign in":"Activate recovery code";update();
}
$("#enroll-mode").onclick=()=>{if(!busy)setMode("enroll")};$("#reset-mode").onclick=()=>{if(!busy)setMode("reset")};
$("#create-code").onclick=()=>{
 if(busy)return;
 if(nextCode&&!confirm("Replace the not-yet-activated code with a new one?"))return;
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 nextCode=btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
 code.value=nextCode;saved.checked=false;$("#code-panel").hidden=false;feedback.hidden=true;update();
};
saved.addEventListener("change",update);
$("#copy-code").onclick=async()=>{if(!nextCode)return;try{await navigator.clipboard.writeText(nextCode);show("Code copied. Save it privately, then confirm below.")}catch{code.select();show("Select and copy the code, or download it instead.")}};
$("#download-code").onclick=()=>{
 if(!nextCode)return;
 const url=URL.createObjectURL(new Blob(["Content OS recovery code\n"+nextCode+"\nKeep private. Replaced each time you reset or change recovery.\n"],{type:"text/plain"}));
 const a=document.createElement("a");a.href=url;a.download="Content-OS-recovery-code.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 show("Recovery code downloaded. Store this file securely, then confirm below.");
};
form.addEventListener("submit",async e=>{
 e.preventDefault();if(busy||!nextCode||!saved.checked||!form.reportValidity())return;
 const data=new FormData(form),key=String(data.get("key")||""),old=String(data.get("code")||"").trim();
 if(key.trim()!==key||key.length<18){show("Use at least 18 characters without leading or trailing spaces.");return}
 if(mode==="reset"&&key!==data.get("confirm")){show("Your new passphrases do not match.");return}
 if(mode==="reset"&&(!/^[A-Za-z0-9_-]{43}$/.test(old)||old===nextCode)){show("Enter your previous saved recovery code, not the replacement.");return}
 busy=true;update();
 try{
  const url=mode==="reset"?"/api/recovery/reset":"/api/recovery/enroll";
  const r=await fetch(url,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({key,nextCode,...(mode==="reset"?{code:old}:{})}),signal:AbortSignal.timeout(12000)});
  const x=await r.json();if(!r.ok||!x.recoveryReady)throw Error(x.error||"Recovery could not be activated.");
  form.reset();nextCode="";code.value="";form.hidden=true;$("#success-note").hidden=false;show(mode==="reset"?"Your passphrase has been reset and you are signed in. Older sessions and the previous recovery code no longer work.":"Recovery is active. Your new code is ready, and older codes are no longer valid.");
 }catch(e){show(e.name==="TimeoutError"?"The request timed out. Keep the new code saved. Try signing in with your passphrase to check access before retrying.":e.message||"Recovery unavailable. Please try again.");}
 finally{busy=false;update()}
});
setMode(new URLSearchParams(location.search).get("mode")==="reset"?"reset":"enroll");

// Content OS V4 asset release
