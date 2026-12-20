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
    dress:"dress", gifts:"gifts", occasion:"occasion",
    phone:   "messenger"
};

// Free music presets hosted on this site (assets/music/<name>.b64, decoded
// by invite.html) because the source site blocks hotlinking. "No music" is
// stored as "none" so the invitation stays silent instead of the chime.
const MUSIC_PRESETS = {
    wedding: "assets/music/wedding.mp3",
    romantic: "assets/music/romantic.mp3",
    birthday: "assets/music/birthday.mp3",
    kids: "assets/music/kids.mp3",
    christening: "assets/music/christening.mp3",
    lullaby: "assets/music/lullaby.mp3",
    happy: "assets/music/happy.mp3",
    elegant: "assets/music/elegant.mp3",
    acoustic: "assets/music/acoustic.mp3",
    dreamy: "assets/music/dreamy.mp3"
};
// Older invitations saved the source-site URL; map them to the hosted copy.
const MUSIC_LEGACY = {
    "https://www.free-stock-music.com/music/alex-productions/mp3/alex-productions-wedding.mp3": "wedding",
    "https://www.free-stock-music.com/music/liqwyd/mp3/liqwyd-birthday.mp3": "birthday",
    "https://www.free-stock-music.com/music/shane-ivers/mp3/shane-ivers-dawns-break.mp3": "christening",
    "https://www.free-stock-music.com/music/alexander-nakarada/mp3/alexander-nakarada-happy.mp3": "happy"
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

// ---------- occasion ----------
const OCCASIONS = {
    christening: { label:"Christening", subtitle:"Christening",
        celebrant:"Celebrant name", celebrantPh:"e.g. Juan Miguel",
        subtitlePh:"e.g. Christening",
        ceremonyVenue:"Church / ceremony venue", ceremonyVenuePh:"e.g. St. Anne Parish Church, Molo, Iloilo City",
        ceremonyTime:"Ceremony time", church:true, reception:true, godparents:true,
        giftsPh:"Baby Bath\nWipes\nMonetary gifts for future savings",
        hint:"Christening: church ceremony + reception + godparents (Ninong/Ninang).",
        photo:"Celebrant photo" },
    birthday: { label:"Birthday", subtitle:"Birthday Party",
        celebrant:"Birthday celebrant name", celebrantPh:"e.g. Maria Clara",
        subtitlePh:"e.g. 7th Birthday",
        ceremonyVenue:"Party venue", ceremonyVenuePh:"e.g. Jollibee / party hall, Iloilo City",
        ceremonyTime:"Party time", church:false, reception:false, godparents:false,
        giftsPh:"Toys\nBooks\nMonetary gifts",
        hint:"Birthday: party venue only — no church, no ceremony, no godparents.",
        photo:"Birthday celebrant photo" },
    wedding: { label:"Wedding", subtitle:"Wedding Day",
        celebrant:"Couple's names", celebrantPh:"e.g. Sarah & James",
        subtitlePh:"e.g. Wedding Day",
        ceremonyVenue:"Church / ceremony venue", ceremonyVenuePh:"e.g. St. Anne Parish Church, Molo, Iloilo City",
        ceremonyTime:"Ceremony time", church:true, reception:true, godparents:false,
        giftsPh:"Monetary gifts\nHome essentials",
        hint:"Wedding: church ceremony + reception — no godparents section.",
        photo:"Couple photo" },
    other: { label:"Special Occasion", subtitle:"Special Occasion",
        celebrant:"Celebrant / honoree name", celebrantPh:"e.g. Ana Santos",
        subtitlePh:"e.g. Baby Shower / Anniversary / Debut",
        ceremonyVenue:"Event venue", ceremonyVenuePh:"e.g. Function hall, Iloilo City",
        ceremonyTime:"Event time", church:false, reception:false, godparents:false,
        giftsPh:"Monetary gifts",
        hint:"Other occasion: event venue only — no church, no ceremony, no godparents.",
        photo:"Celebrant photo" }
};
function occasion() {
    const v = (document.getElementById("occasion")||{}).value || "christening";
    return OCCASIONS[v] ? v : "christening";
}
function applyOccasion() {
    const o = OCCASIONS[occasion()];
    const set = (id, text) => { const el=document.getElementById(id); if(el) el.textContent=text; };
    const ph  = (id, text) => { const el=document.getElementById(id); if(el) el.placeholder=text; };
    set("celebrantLabel", o.celebrant);       ph("celebrant", o.celebrantPh);
    ph("subtitle", o.subtitlePh);
    set("ceremonyVenueLabel", o.ceremonyVenue); ph("ceremonyVenue", o.ceremonyVenuePh);
    set("ceremonyTimeLabel", o.ceremonyTime);
    set("photoLabel", o.photo);
    set("occasionHint", o.hint);
    ph("gifts", o.giftsPh);
    document.querySelectorAll(".christening-only").forEach(el =>
        el.classList.toggle("hidden", !o.godparents));
    // Only christening has godparents; only christening/wedding have a church.
    // Clear leftover values so they can never be saved/shown for other occasions.
    if (!o.godparents) ["ninong","ninang"].forEach(id => {
        const el=document.getElementById(id); if(el) el.value=""; });
    if (!o.church) {
        const cv=document.getElementById("ceremonyVenue");
        if (cv && /church|parish|cathedral|chapel/i.test(cv.value)) cv.value="";
    }
    if (!o.reception) ["receptionVenue","receptionTime"].forEach(id => {
        const el=document.getElementById(id); if(el) el.value=""; });
    // Weddings default to the Elegant Gold & White motif unless the host picked a design
    const dsel = document.getElementById("design");
    if (dsel && occasion() === "wedding" && !dsel.dataset.touched) dsel.value = "gold";
    ["receptionVenueWrap","receptionTimeWrap"].forEach(id => {
        const el=document.getElementById(id);
        if(el) el.classList.toggle("hidden", !o.reception);
    });
}

// ---------- celebrant photo upload (compressed, stored with invite) ----------
// Firestore documents max out at 1 MiB, so the photo is resized on the
// device to a JPEG data URL of at most ~600k characters before saving.
let uploadedPhoto = "";       // data URL, wins over the photo-link field
let photoProcessing = false;
const PHOTO_MAX_CHARS = 600000;

async function compressPhoto(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch(e) {
        bmp = await new Promise((res, rej) => {
            const img = new Image();
            img.onload = () => res(img); img.onerror = rej;
            img.src = URL.createObjectURL(file);
        });
    }
    const srcW = bmp.width, srcH = bmp.height;
    for (const maxDim of [900, 760, 620, 500]) {
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const w = Math.max(1, Math.round(srcW*scale)), h = Math.max(1, Math.round(srcH*scale));
        const canvas = document.createElement("canvas"); canvas.width=w; canvas.height=h;
        canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
        for (const q of [0.82, 0.72, 0.62, 0.52]) {
            const url = canvas.toDataURL("image/jpeg", q);
            if (url.length <= PHOTO_MAX_CHARS) return url;
        }
    }
    throw new Error("That photo is still too large after resizing. Please try another photo.");
}

function wirePhotoUpload() {
    const input = document.getElementById("photoUpload");
    if (!input) return;
    const wrap = document.getElementById("photoPreviewWrap");
    const img  = document.getElementById("photoPreview");
    const status = document.getElementById("photoStatus");
    try { const saved = localStorage.getItem("li_uploaded_photo");
      if (saved && /^data:image\//.test(saved)) { uploadedPhoto = saved; img.src = saved;
        wrap.classList.remove("hidden");
        status.textContent = "Photo ready ✓ — it will appear on the invitation."; } } catch(e) {}
    input.addEventListener("change", async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        if (!/^image\//.test(file.type)) { alert("Please choose an image file."); input.value=""; return; }
        photoProcessing = true;
        status.textContent = "Preparing your photo…";
        wrap.classList.remove("hidden");
        try {
            uploadedPhoto = await compressPhoto(file);
            try { localStorage.setItem("li_uploaded_photo", uploadedPhoto); } catch(e) {}
            img.src = uploadedPhoto;
            const kb = Math.round(uploadedPhoto.length * 3/4 / 1024);
            status.textContent = "Photo ready ✓ (" + kb + " KB) — it will appear on the invitation.";
        } catch(err) {
            uploadedPhoto = ""; input.value = "";
            status.textContent = err.message || "Could not read that photo. Please try another.";
        } finally { photoProcessing = false; }
    });
    const remove = document.getElementById("photoRemove");
    if (remove) remove.addEventListener("click", () => {
        uploadedPhoto = ""; input.value = ""; img.removeAttribute("src");
        try { localStorage.removeItem("li_uploaded_photo"); } catch(e) {}
        wrap.classList.add("hidden"); status.textContent = "";
    });
}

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
    if (id === "occasion") return occasion();
    if (id === "photo" && uploadedPhoto) return uploadedPhoto;
    const o = OCCASIONS[occasion()];
    if ((id === "ninong" || id === "ninang") && !o.godparents) return "";
    if ((id === "receptionVenue" || id === "receptionTime") && !o.reception) return "";
    const field = document.getElementById(id);
    if (!field) return "";
    if (id === "music") {
        const preset = document.getElementById("musicPreset");
        if (preset && preset.value === "none") return "none";
    }
    const value = field.value.trim();
    if (id === "phone") return normalizeMessenger(value);
    if (id === "music" && Object.values(MUSIC_PRESETS).includes(value)) return value;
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
    return new URL("invite.html", window.location.href); // generated guest links go straight to the envelope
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
        if (value !== "" && value.indexOf("data:") !== 0)
            url.searchParams.set(PARAM_NAMES[id], value);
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
    // Always refresh the login token first: a stored token older than
    // 1 hour is expired, Firestore rejects the save, and the host used
    // to get a long link without the uploaded photo.
    let auth = window.LI_AUTH && LI_AUTH.ensureFresh ? await LI_AUTH.ensureFresh() : null;
    if (!auth) throw new Error("Your login expired. Please log in again, then tap Generate — your photo and details are still here.");
    data.ownerUid = auth.uid || data.ownerUid;
    data.ownerEmail = auth.email || data.ownerEmail;

    for (let attempt = 0; attempt < 4; attempt++) {
        const code = makeCode(data.guest);
        const endpoint =
            "https://firestore.googleapis.com/v1/projects/" + cfg.projectId +
            "/databases/(default)/documents/invites?documentId=" + code +
            "&key=" + cfg.apiKey;

        const res = await fetch(endpoint, {
            method: "POST",
            headers: {"Content-Type":"application/json", Authorization:"Bearer " + auth.idToken},
            body: JSON.stringify(toFields(data))
        });

        if (res.ok) return code;
        if (res.status === 409) continue;      // code already used → try another
        if ((res.status === 401 || res.status === 403) && attempt === 0) {
            // Token rejected anyway → force-refresh once and retry.
            auth = await LI_AUTH.ensureFresh(true);
            if (auth) { data.ownerUid = auth.uid || data.ownerUid; continue; }
            throw new Error("Your login expired. Please log in again, then tap Generate — your photo and details are still here.");
        }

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
    // Premium lock re-check at generate time (not just disabled options):
    const chosenDesign=(document.getElementById("design")||{}).value||"";
    if(window.LI_TEMPLATES&&LI_TEMPLATES.byId(chosenDesign)&&!LI_TEMPLATES.unlocked().includes(chosenDesign)){
        alert("🔒 This premium template is locked. Unlock it via GCash (₱"+LI_TEMPLATES.PRICE+") in Premium templates first, then generate your link.");
        return;
    }
    /* Premium unlock = one event, valid until 7 days after the event date.
       A new event date beyond the recorded expiry needs a new unlock. */
    if(window.LI_TEMPLATES&&LI_TEMPLATES.byId(chosenDesign)){
        const exp=LI_TEMPLATES.expiryFor(chosenDesign);
        const evRaw=getValue("dateISO");const ev=evRaw?new Date(evRaw):null;
        if(exp&&ev&&!isNaN(ev)&&ev.getTime()>exp.getTime()){
            alert("🔒 This premium unlock was for your previous event (valid until "+exp.toLocaleDateString()+"). Please unlock it again via GCash (₱"+LI_TEMPLATES.PRICE+") in Premium templates for your new event, then generate your link.");
            return;
        }
    }

    const phoneDigits = getValue("phone");
    if (!phoneDigits) {
        const f = document.getElementById("phone");
        f.setCustomValidity("Enter the host's Messenger username, e.g. littleascreation or m.me/yourusername");
        f.reportValidity(); f.focus(); return;
    }
    document.getElementById("phone").setCustomValidity("");
    try { localStorage.setItem("li_host_messenger", document.getElementById("phone").value.trim()); } catch(e) {}
    if (photoProcessing) { alert("Your photo is still being prepared — please wait a moment, then tap Generate again."); return; }
    if (!getValue("guest")) document.getElementById("guest").value = "Guest";
    if (!getValue("subtitle")) document.getElementById("subtitle").value = OCCASIONS[occasion()].subtitle;
    if (!getValue("title")) document.getElementById("title").value =
        getValue("celebrant") ? getValue("celebrant") + " — " + getValue("subtitle") : "You're Invited";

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
            occasion: occasion(),
            messenger: phoneDigits, phone: "", // Messenger only — phone stays empty (Firestore rules)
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
            url.searchParams.set("i", code); // short link only: invite.html?i=<code> (design is stored in the doc)
            finalUrl = url.toString();
            noteText.textContent =
                "Short link ready. Send it to your guest; the details are stored safely online.";
        } catch (error) {
            // No silent long-link fallback: it drops the uploaded photo.
            // Show a clear error and keep everything for a retry.
            console.error(error);
            finalUrl = "";
            noteText.textContent =
                "⚠️ " + error.message +
                " No link was created yet — do not send a long link. " +
                "Tap Generate again to get the short link" +
                (uploadedPhoto ? " with your photo." : ".");
            alert("⚠️ " + error.message + "\n\nNo link was created yet. Tap Generate again for the short link" + (uploadedPhoto ? " with your photo." : "."));
            if (/login expired/i.test(error.message)) {
                const af=document.getElementById("authForm"), au=document.getElementById("authUser"), ac=document.getElementById("authCard");
                if(af)af.classList.remove("hidden"); if(au)au.classList.add("hidden");
                if(ac)ac.scrollIntoView({behavior:"smooth"});
            }
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = originalLabel;
        }
    } else {
        finalUrl = "";
        noteText.textContent = "⚠️ Online saving is not available right now. No link was created yet — please try Generate again in a moment.";
        alert("⚠️ Online saving is not available right now. No link was created yet — please try Generate again in a moment.");
    }

    /* Record premium event expiry (event + 7 days) for this account/device. */
    if(finalUrl&&window.LI_TEMPLATES&&LI_TEMPLATES.byId(chosenDesign)){
        const exp=LI_TEMPLATES.recordEvent(chosenDesign,getValue("dateISO"));
        if(exp)noteText.textContent+=" Premium template valid until "+exp.toLocaleDateString()+" (7 days after your event), unlimited guest links for this event.";
    }
    urlInput.value = finalUrl;
    savePreviewDraft();
    previewLink.href = new URL("invite.html?preview=local", window.location.href).toString();
    copyStatus.textContent = "";
    generatedBox.classList.remove("hidden");
    generatedBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

function collectDraft() {
    const draft = {};
    ["guest","title","date","venue","message","map","celebrant","subtitle","dateISO",
     "ceremonyVenue","ceremonyTime","receptionVenue","receptionTime","photo","music",
     "ninong","ninang","dress","gifts"].forEach(id => draft[id] = getValue(id));
    draft.occasion = occasion();
    draft.messenger = getValue("phone");
    draft.design = (document.getElementById("design")||{}).value || "unisex";
    return draft;
}
function savePreviewDraft() {
    try { localStorage.setItem("li_preview_draft", JSON.stringify(collectDraft())); } catch(e) {}
}
// Host Preview always opens the local draft so the uploaded photo shows
// immediately, even before/without the short-link save. The generated
// share link in the box above is what guests receive.
previewLink.addEventListener("click", function () {
    savePreviewDraft();
    previewLink.href = new URL("invite.html?preview=local", window.location.href).toString();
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

// ---------- free music picker ----------
function wireMusicPicker() {
    const sel = document.getElementById("musicPreset");
    const field = document.getElementById("music");
    const hint = document.getElementById("musicHint");
    if (!sel || !field) return;
    const presetFor = url => Object.keys(MUSIC_PRESETS).find(k => MUSIC_PRESETS[k] === url) || MUSIC_LEGACY[url] || null;
    function showHint() {
        if (!hint) return;
        hint.textContent =
            sel.value === "none" ? "No music selected — the invitation will be silent." :
            sel.value === "custom" ? "Paste a direct .mp3 link (not a .html page, YouTube, or Spotify link)." :
            "Free music selected ✓ — it plays when your guest taps Enter.";
    }
    // Load an existing saved music value (URL param first, then the last
    // local preview draft) and select the matching preset, else Custom.
    try {
        const fromUrl = new URLSearchParams(location.search).get("music");
        let saved = fromUrl || "";
        if (!saved) {
            const draft = JSON.parse(localStorage.getItem("li_preview_draft") || "{}");
            if (draft.music) saved = draft.music;
        }
        if (saved && saved !== "none" && !field.value) field.value = saved;
    } catch(e) {}
    function syncFromField() {
        const v = field.value.trim();
        sel.value = !v || v === "none" ? "none" : (presetFor(v) || "custom");
        showHint();
    }
    sel.addEventListener("change", () => {
        if (sel.value === "none") field.value = "";
        else if (MUSIC_PRESETS[sel.value]) field.value = MUSIC_PRESETS[sel.value];
        else if (sel.value === "custom") {
            if (presetFor(field.value.trim()) || field.value.trim() === "none") field.value = "";
            field.focus();
        }
        showHint();
    });
    field.addEventListener("input", syncFromField);
    syncFromField();
}

// ---------- occasion + photo wiring ----------
(function(){
  const q = new URLSearchParams(location.search), occ = q.get("occasion");
  const sel = document.getElementById("occasion");
  if (sel && OCCASIONS[occ]) sel.value = occ;
  if (sel) sel.addEventListener("change", applyOccasion);
  const dsel = document.getElementById("design");
  if (dsel) dsel.addEventListener("change", () => dsel.dataset.touched = "1");
  applyOccasion();
  wirePhotoUpload();
  wireMusicPicker();
})();

// ---------- auth gate + design preselect ----------
(function(){
  const q=new URLSearchParams(location.search), d=q.get("design");
  const sel=document.getElementById("design");
  if(sel&&["boy","girl","unisex","gold"].includes(d)){sel.value=d;sel.dataset.touched="1"}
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

// ---------- premium locked templates ----------
(function(){
  const sel=document.getElementById("design");
  if(sel&&window.LI_TEMPLATES){
    const cats={boy:"👦 Boy premium (locked)",girl:"👧 Girl premium (locked)",unisex:"🌈 Unisex premium (locked)",gold:"✦ Elegant Gold premium (locked)"};
    Object.keys(cats).forEach(cat=>{
      const g=document.createElement("optgroup");g.label=cats[cat];
      LI_TEMPLATES.list.filter(t=>t.cat===cat).forEach(t=>{
        const o=document.createElement("option");o.value=t.id;
        o.textContent=t.icon+" "+t.name+" — ₱"+LI_TEMPLATES.PRICE;o.dataset.locked="1";g.appendChild(o);});
      sel.appendChild(g);});
    const note=document.createElement("span");note.className="field-hint";note.id="lockNote";
    sel.parentNode.appendChild(note);
    function refreshLocks(){
      const un=LI_TEMPLATES.unlocked();
      sel.querySelectorAll("option[data-locked]").forEach(o=>{
        const open=un.includes(o.value);o.disabled=!open;
        o.textContent=o.textContent.replace(/ 🔒.*$/,"").replace(/ 🔓.*$/,"")+(open?" 🔓":" 🔒 unlock in Premium templates");});
      const selExp=LI_TEMPLATES.byId(sel.value)?LI_TEMPLATES.expiryFor(sel.value):null;
      note.innerHTML='Premium designs: <a href="templates.html">unlock via GCash (₱'+LI_TEMPLATES.PRICE+')</a> or <a href="templates.html">custom design in 24h (₱'+LI_TEMPLATES.CUSTOM_PRICE+')</a>. Unlock is for one event — unlimited guest links, valid until 7 days after your event date.'+(selExp?' This template is valid until <strong>'+selExp.toLocaleDateString()+'</strong>.':'');
    }
    refreshLocks();sel.addEventListener("change",refreshLocks);
    if(window.LI_TEMPLATES.refreshUnlocks)LI_TEMPLATES.refreshUnlocks().then(refreshLocks);
    const qd=new URLSearchParams(location.search).get("design");
    if(qd&&LI_TEMPLATES.byId(qd)){ if(LI_TEMPLATES.unlocked().includes(qd))sel.value=qd;
      else note.innerHTML='🔒 That premium template is locked. <a href="templates.html">Unlock it via GCash →</a>'; }
  }
})();

