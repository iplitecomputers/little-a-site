// =========================================================
// LITTLE INVITES — ADMIN STUDIO
// Saves the invitation to Firebase and gives you a SHORT link:
//   index.html?i=john-k7m2x
// If Firebase is not set up yet, it falls back to the old long
// link so the page keeps working.
// =========================================================

// Names used ONLY for the old long-link fallback.
const PARAM_NAMES = {
    guest:   "guest",
    title:   "title",
    date:    "date",
    venue:   "venue",
    message: "message",
    map:     "map",
    celebrant:"celebrant", subtitle:"subtitle", dateISO:"dateISO",
    ceremonyVenue:"ceremonyVenue", ceremonyTime:"ceremonyTime",
    receptionVenue:"receptionVenue", receptionTime:"receptionTime",
    photo:"photo", music:"music", ninong:"ninong", ninang:"ninang",
    dress:"dress", gifts:"gifts",
    phone:   "messenger"
};

const form         = document.getElementById("inviteForm");
const generatedBox = document.getElementById("generated");
const urlInput     = document.getElementById("generatedUrl");
const copyButton   = document.getElementById("copyButton");
const copyStatus   = document.getElementById("copyStatus");
const previewLink  = document.getElementById("previewLink");
const submitButton = form.querySelector('button[type="submit"]');
const noteText     = generatedBox.querySelector(".generated-note");

let statusTimer = null;

// ---------- helpers ----------
// Accepts "username", "@username", "m.me/username",
            // "https://m.me/username", "facebook.com/username" -> "https://m.me/username"
function normalizeMessenger(raw) {
    let v = String(raw || "").trim().replace(/^@+/, "");
    if (!v) return "";
    const m = v.match(/(?:m\.me|messenger\.com\/t|facebook\.com)\/([A-Za-z0-9.]+)/i);
    if (m) v = m[1];
    else if (!/^[A-Za-z0-9.]+$/.test(v)) return "";
    if (["profile.php","pages","groups","events","share"].includes(v.toLowerCase())) return "";
    return "https://m.me/" + v;
}

function getValue(id) {
    const field = document.getElementById(id);
    if (!field) return "";
    const value = field.value.trim();
    if (id === "phone") return normalizeMessenger(value);
    if (["photo","music","map"].includes(id) && value && !/^https?:\/\//i.test(value))
        return "https://" + value;
    return value;
}

function firebaseReady() {
    const cfg = window.LI_FIREBASE;
    return !!(cfg && cfg.projectId && cfg.apiKey &&
              cfg.projectId.indexOf("PASTE_") !== 0 &&
              cfg.apiKey.indexOf("PASTE_") !== 0);
}

// "John Smith" → "johnsmith" (letters/numbers only, max 14)
function slugify(text) {
    return text.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
}

// Random 5 characters, no look-alike letters (0/o, 1/l/i)
function randomPart(length) {
    const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    let out = "";
    for (let i = 0; i < length; i++) {
        out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
}

function makeCode(guestName) {
    const slug = slugify(guestName) || "guest";
    return slug + "-" + randomPart(5);
}

function indexUrl() {
    // index.html sits next to admin.html (Live Server + GitHub Pages)
    return new URL("invites.html", window.location.href); // generated links land on the landing page first
}

function showStatus(text) {
    copyStatus.textContent = text;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { copyStatus.textContent = ""; }, 2500);
}

// ---------- old long link (fallback only) ----------
function buildLongUrl() {
    const url = new URL("invite.html", window.location.href);
    url.searchParams.set("design", (document.getElementById("design")||{}).value || "unisex");
    Object.keys(PARAM_NAMES).forEach(function (id) {
        const value = getValue(id);
        if (value !== "") url.searchParams.set(PARAM_NAMES[id], value);
    });
    return url.toString();
}

// ---------- save to Firebase (Firestore REST) ----------
function toFields(data) {
    const fields = {};
    Object.keys(data).forEach(function (key) {
        fields[key] = { stringValue: String(data[key]) };
    });
    return { fields: fields };
}

async function saveInvite(data) {
    const cfg = window.LI_FIREBASE;

    for (let attempt = 0; attempt < 4; attempt++) {
        const code = makeCode(data.guest);
        const endpoint =
            "https://firestore.googleapis.com/v1/projects/" + cfg.projectId +
            "/databases/(default)/documents/invites?documentId=" + code +
            "&key=" + cfg.apiKey;

        const res = await fetch(endpoint, {
            method: "POST",
            headers: Object.assign({"Content-Type":"application/json"}, window.LI_AUTH&&LI_AUTH.current()?{Authorization:"Bearer "+LI_AUTH.current().idToken}:{}),
            body: JSON.stringify(toFields(data))
        });

        if (res.ok) return code;
        if (res.status === 409) continue;      // code already used → try another

        let detail = "";
        try { detail = (await res.json()).error.message; } catch (e) {}
        throw new Error("Save failed (" + res.status + ") " + detail);
    }
    throw new Error("Could not create a unique code. Please try again.");
}

// ---------- form ----------
form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if(!window.LI_AUTH||!LI_AUTH.current()){alert("Please sign up or log in first to create an invitation.");document.getElementById("authCard").scrollIntoView({behavior:"smooth"});return;}

    const phoneDigits = getValue("phone");
    if (!phoneDigits) {
        const f = document.getElementById("phone");
        f.setCustomValidity("Enter the host's Messenger username, e.g. littleascreation or m.me/yourusername");
        f.reportValidity(); f.focus(); return;
    }
    document.getElementById("phone").setCustomValidity("");
    try { localStorage.setItem("li_host_messenger", document.getElementById("phone").value.trim()); } catch(e) {}
    if (!getValue("guest")) document.getElementById("guest").value = "Guest";
    if (!getValue("title")) document.getElementById("title").value =
        getValue("celebrant") ? getValue("celebrant") + "'s Celebration" : "You're Invited";

    let finalUrl;

    if (firebaseReady()) {
        const data = {
            guest:     getValue("guest"),
            title:     getValue("title"),
            date:      getValue("date"),
            venue:     getValue("venue"),
            message:   getValue("message"),
            map:       getValue("map"),
            celebrant: getValue("celebrant"), subtitle: getValue("subtitle"),
            dateISO:   getValue("dateISO"),
            ceremonyVenue: getValue("ceremonyVenue"), ceremonyTime: getValue("ceremonyTime"),
            receptionVenue: getValue("receptionVenue"), receptionTime: getValue("receptionTime"),
            photo: getValue("photo"), music: getValue("music"),
            ninong: getValue("ninong"), ninang: getValue("ninang"),
            dress: getValue("dress"), gifts: getValue("gifts"),
            messenger: phoneDigits, phone: phoneDigits,
            design:    (document.getElementById("design")||{}).value||"unisex",
            createdAt: new Date().toISOString(),
            ownerUid: (window.LI_AUTH&&LI_AUTH.current()||{}).uid||"",
            ownerEmail: (window.LI_AUTH&&LI_AUTH.current()||{}).email||""
        };

        submitButton.disabled = true;
        const originalLabel = submitButton.textContent;
        submitButton.textContent = "Creating your link…";

        try {
            const code = await saveInvite(data);
            const url = indexUrl();
            url.searchParams.set("i", code); url.searchParams.set("design",(document.getElementById("design")||{}).value||"unisex");
            finalUrl = url.toString();
            noteText.textContent =
                "Short link ready. Send it to your guest; the details are stored safely online.";
        } catch (error) {
            // Never leave the host with no link: fall back to the long link
            // (all details in the URL) and say plainly what happened.
            console.error(error);
            finalUrl = buildLongUrl();
            noteText.textContent =
                "Your invitation link is ready below (long link). The short-link " +
                "save did not go through (" + error.message + "), but this link " +
                "works the same — copy or share it to your guest.";
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = originalLabel;
        }
    } else {
        // Firebase not set up yet → old long link
        finalUrl = buildLongUrl();
        noteText.textContent =
            "Firebase is not set up yet, so this is the long link. Add your Firebase " +
            "details in js/firebase-config.js to get short links.";
    }

    urlInput.value = finalUrl;
    previewLink.href = finalUrl;
    copyStatus.textContent = "";
    generatedBox.classList.remove("hidden");
    generatedBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

copyButton.addEventListener("click", async function () {
    const text = urlInput.value;
    if (!text) return;

    try {
        await navigator.clipboard.writeText(text);
        showStatus("Link copied ✓");
    } catch (error) {
        urlInput.focus();
        urlInput.select();
        urlInput.setSelectionRange(0, text.length);
        try {
            document.execCommand("copy");
            showStatus("Link copied ✓");
        } catch (err) {
            showStatus("Press Ctrl+C to copy");
        }
    }
});

const phoneField = document.getElementById("phone");
try {
    const savedHost = localStorage.getItem("li_host_messenger");
    if (savedHost) phoneField.value = savedHost;
} catch(e) {}
function updateMessengerHint() {
    const hint = document.getElementById("messengerHint");
    const url = normalizeMessenger(phoneField.value);
    if (hint) hint.textContent = url
        ? "Guest RSVP replies will open the host's Messenger: " + url.replace("https://","")
        : "Type the host's Messenger username or paste their m.me / Facebook profile link.";
}
phoneField.addEventListener("input", function (e) {
    e.target.setCustomValidity(""); updateMessengerHint();
});
updateMessengerHint();

const shareButton = document.getElementById("shareButton");
if (shareButton) shareButton.addEventListener("click", async function () {
    const text = urlInput.value;
    if (!text) return;
    if (navigator.share) {
        try { await navigator.share({ title: "You're Invited!", text: "You're invited! Open your invitation:", url: text }); }
        catch(e) { /* user cancelled */ }
    } else {
        copyButton.click();
    }
});

urlInput.addEventListener("focus", function () { urlInput.select(); });

// ---------- auth gate + design preselect ----------
(function(){
  const q=new URLSearchParams(location.search), d=q.get("design");
  const sel=document.getElementById("design");
  if(sel&&["boy","girl","unisex"].includes(d)) sel.value=d;
  const card=document.getElementById("createCard"), formEl=document.getElementById("authForm"),
        msg=document.getElementById("authMsg"), user=document.getElementById("authUser");
  function render(){
    const me=window.LI_AUTH&&LI_AUTH.current();
    if(card) card.style.opacity=me?"1":".45";
    if(form) form.querySelectorAll("input,select,textarea,button").forEach(el=>el.disabled=!me);
    if(formEl) formEl.classList.toggle("hidden",!!me);
    if(user){user.classList.toggle("hidden",!me);
      if(me){user.textContent="Logged in as "+me.email+"  ";
        const b=document.createElement("button");b.type="button";b.className="button button-outline";b.textContent="Log out";
        b.onclick=()=>{LI_AUTH.logout();render()};user.appendChild(b);}}
  }
  let mode="login";
  if(formEl){
    formEl.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>mode=b.dataset.mode));
    formEl.addEventListener("submit",async e=>{e.preventDefault();
      msg.textContent=mode==="signup"?"Creating your account…":"Logging in…";
      try{const em=document.getElementById("authEmail").value.trim(),pw=document.getElementById("authPassword").value;
        await (mode==="signup"?LI_AUTH.signup(em,pw):LI_AUTH.login(em,pw));
        msg.textContent="Welcome! You can now create your invitation.";render();
      }catch(err){msg.textContent=err.message}});
  }
  render();
})();
