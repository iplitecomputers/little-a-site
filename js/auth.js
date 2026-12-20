// Little Invites auth — Firebase Auth (Email/Password) via REST.
// Requires Email/Password provider enabled in Firebase Console > Authentication.
(function(){
const KEY="li_auth";
function cfg(){return window.LI_FIREBASE||{}}
function stored(){try{return JSON.parse(localStorage.getItem(KEY)||sessionStorage.getItem(KEY)||"null")}catch(e){return null}}
function save(a){try{localStorage.setItem(KEY,JSON.stringify(a))}catch(e){} try{sessionStorage.removeItem(KEY)}catch(e){}}
/* Persistent login (JuRiz 2026-12-19): localStorage + refresh token, so the
   same admin account stays logged in on both phones until explicit logout.
   No password is ever stored. */
function current(){const a=stored();if(a&&(a.expiresAt>Date.now()||a.refreshToken))return a;return null}
let refreshing=null;
async function ensureFresh(force){
  const a=stored(); if(!a) return null;
  if(!force&&a.expiresAt>Date.now()) return a;
  if(!a.refreshToken) return null;
  if(refreshing) return refreshing;
  refreshing=(async()=>{
    const c=cfg();
    const res=await fetch("https://securetoken.googleapis.com/v1/token?key="+encodeURIComponent(c.apiKey),
      {method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
       body:"grant_type=refresh_token&refresh_token="+encodeURIComponent(a.refreshToken)});
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!data.id_token){ try{localStorage.removeItem(KEY)}catch(e){} return null; }
    const auth={idToken:data.id_token,refreshToken:data.refresh_token||a.refreshToken,
      uid:data.user_id||a.uid,email:a.email,
      expiresAt:Date.now()+((parseInt(data.expires_in||"3600",10)-60)*1000)};
    save(auth); return auth;
  })();
  try{return await refreshing}finally{refreshing=null}
}
async function call(endpoint,email,password){
  const c=cfg(); if(!c.apiKey) throw new Error("Firebase is not configured yet.");
  const res=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:"+endpoint+"?key="+encodeURIComponent(c.apiKey),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
  const data=await res.json().catch(()=>({}));
  if(!res.ok){
    const code=(data.error&&data.error.message)||"";
    const friendly={
      EMAIL_EXISTS:"That email already has an account. Please log in instead.",
      INVALID_LOGIN_CREDENTIALS:"Wrong email or password. Please try again.",
      EMAIL_NOT_FOUND:"No account for that email yet. Please sign up first.",
      INVALID_PASSWORD:"Wrong password. Please try again.",
      WEAK_PASSWORD:"Password should be at least 6 characters.",
      INVALID_EMAIL:"Please enter a valid email address.",
      OPERATION_NOT_ALLOWED:"Email/Password sign-in is not enabled yet in Firebase Authentication. Please contact Little A's Creation.",
      TOO_MANY_ATTEMPTS_TRY_LATER:"Too many attempts. Please wait a few minutes and try again."
    };
    throw new Error(friendly[code]||("Sign-in failed ("+code+"). Please try again."));
  }
  const auth={idToken:data.idToken,refreshToken:data.refreshToken||"",uid:data.localId,email:data.email||email,expiresAt:Date.now()+((parseInt(data.expiresIn||"3600",10)-60)*1000)};
  save(auth);
  return auth;
}
window.LI_AUTH={
  current,
  signup:(e,p)=>call("signUp",e,p),
  login:(e,p)=>call("signInWithPassword",e,p),
  ensureFresh,
  logout:()=>{try{localStorage.removeItem(KEY)}catch(e){} try{sessionStorage.removeItem(KEY)}catch(e){}}
};
})();
