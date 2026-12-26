const token=new URLSearchParams(location.hash.slice(1)).get("claim")||"";
history.replaceState(null,"",location.pathname);
const form=document.querySelector("#claim-form"),feedback=document.querySelector("#claim-feedback");
function show(message){feedback.hidden=false;feedback.textContent=message;}
if(!/^[A-Za-z0-9_-]{43}$/.test(token)){form.hidden=true;show("This setup link is missing or has already been opened. Use your original private link if setup was not completed.")}
form.addEventListener("submit",async event=>{
 event.preventDefault();const data=new FormData(form),key=String(data.get("password")||"");
 if(key!==data.get("confirm")){show("The two passphrases don't match.");return}
 if(key.trim()!==key||key.length<18){show("Choose a longer passphrase without leading or trailing spaces.");return}
 const btn=form.querySelector("button");btn.disabled=true;
 try{
  const r=await fetch("/api/claim",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,key}),signal:AbortSignal.timeout(12000)});
  const x=await r.json();if(!r.ok||!x.authenticated)throw Error(x.error||"Setup failed.");
  form.reset();form.hidden=true;show("AI drafting is unlocked. Save a recovery code next.");setTimeout(()=>location.replace("/recovery.html"),900);
 }catch(e){show(e.message||"Setup unavailable. Try again.")}finally{btn.disabled=false}
});

// Content OS V4 asset release
