// Little Invites auth — Firebase Auth (Email/Password) via REST.
// Requires Email/Password provider enabled in Firebase Console > Authentication.
(function(){
const KEY="li_auth";
function cfg(){return window.LI_FIREBASE||{}}
function current(){try{const a=JSON.parse(sessionStorage.getItem(KEY)||"null");if(a&&a.expiresAt>Date.now())return a}catch(e){}return null}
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
  const auth={idToken:data.idToken,uid:data.localId,email:data.email||email,expiresAt:Date.now()+((parseInt(data.expiresIn||"3600",10)-60)*1000)};
  sessionStorage.setItem(KEY,JSON.stringify(auth));
  return auth;
}
window.LI_AUTH={
  current,
  signup:(e,p)=>call("signUp",e,p),
  login:(e,p)=>call("signInWithPassword",e,p),
  logout:()=>sessionStorage.removeItem(KEY)
};
})();
