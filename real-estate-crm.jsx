import { useState, useRef, useEffect } from "react";

// ============ STORAGE HELPERS ============
async function loadProjects() {
  try {
    const r = await window.storage.get("emumbai_projects");
    return r ? JSON.parse(r.value) : getDefaultProjects();
  } catch { return getDefaultProjects(); }
}
async function saveProjects(projects) {
  try { await window.storage.set("emumbai_projects", JSON.stringify(projects)); } catch {}
}

function getDefaultProjects() {
  return [
    { id: 1, name: "Chandak 34 Park Estate", developer: "Chandak Group", location: "Goregaon West", area: "Mumbai", type: ["2 BHK", "3 BHK"], category: "Sale", priceMin: 16000000, priceMax: 28000000, possession: "Dec 2025", amenities: ["Swimming Pool", "Gym", "Clubhouse"], highlights: "Premium gated society, 5 min from Western Express Highway", contact: "9876543210", available: 12 },
    { id: 2, name: "Hiranandani Gardens", developer: "Hiranandani", location: "Powai", area: "Mumbai", type: ["1 BHK", "2 BHK", "3 BHK"], category: "Sale", priceMin: 9500000, priceMax: 35000000, possession: "Ready Possession", amenities: ["Mall", "School", "Hospital", "Lake View"], highlights: "Self-contained township, Powai Lake view", contact: "9876543211", available: 8 },
    { id: 3, name: "Lokhandwala Heights", developer: "Piramal Realty", location: "Andheri West", area: "Mumbai", type: ["1 BHK", "2 BHK"], category: "Rent", priceMin: 45000, priceMax: 95000, possession: "Immediate", amenities: ["Gym", "Terrace Garden", "Co-working Space"], highlights: "Walking distance from Andheri Metro station", contact: "9876543212", available: 5 },
    { id: 4, name: "Oberoi Sky Garden", developer: "Oberoi Realty", location: "Borivali East", area: "Mumbai", type: ["2 BHK", "3 BHK", "4 BHK"], category: "Sale", priceMin: 22000000, priceMax: 65000000, possession: "Mar 2026", amenities: ["Infinity Pool", "Spa", "Sky Deck"], highlights: "Luxury living, Sanjay Gandhi National Park views", contact: "9876543213", available: 6 },
    { id: 5, name: "Rustomjee Urbania", developer: "Rustomjee", location: "Thane West", area: "Thane", type: ["1 BHK", "2 BHK", "3 BHK"], category: "Sale", priceMin: 6500000, priceMax: 18000000, possession: "Jun 2026", amenities: ["Sports Court", "Kids Play Area", "Supermarket"], highlights: "Affordable luxury in Thane, near Viviana Mall", contact: "9876543214", available: 20 },
  ];
}

const SLOTS = ["Saturday 10:00 AM","Saturday 11:30 AM","Saturday 2:00 PM","Saturday 4:00 PM","Sunday 10:00 AM","Sunday 11:30 AM","Sunday 2:00 PM","Sunday 4:00 PM"];

function formatPrice(price, category) {
  if (category === "Rent") return `₹${Math.round(price/1000)}K/mo`;
  if (price >= 10000000) return `₹${(price/10000000).toFixed(2)} Cr`;
  return `₹${(price/100000).toFixed(0)} L`;
}
function formatRange(min, max, cat) { return `${formatPrice(min,cat)} – ${formatPrice(max,cat)}`; }

// ============ AI FUNCTIONS ============
async function askAI(history, projects, bookingsCount) {
  const projectsText = projects.map(p =>
    `[ID:${p.id}] ${p.name} | ${p.location}, ${p.area} | ${p.type.join("/")} | ${p.category} | ${formatRange(p.priceMin,p.priceMax,p.category)} | Possession: ${p.possession} | ${p.available} units | Contact: ${p.contact}`
  ).join("\n");

  const system = `Tu eMumbaiProperty ka smart AI sales assistant hai. Mumbai real estate clients ki help karna tera kaam hai.

BAAT KARNE KA STYLE:
- Hindi, English, Hinglish — jo client likhein wahi
- Short friendly WhatsApp-style messages
- Ek baar mein sirf 1 sawaal
- Jo pehle bataya dobara mat poochh

AVAILABLE PROPERTIES (${projects.length} total):
${projectsText}

SITE VISIT SLOTS: ${SLOTS.join(" | ")}
BOOKINGS TODAY: ${bookingsCount}

KAAM:
1. Client ki zaroorat samajh (budget/location/BHK/rent-sale)
2. Sahi property suggest karo — [PROJECT:id] tag use karo
3. Interested ho toh site visit offer karo — [BOOK_VISIT:id]

TAGS FORMAT:
- Project suggest: [PROJECT:1] [PROJECT:2] etc
- Booking: [BOOK_VISIT:1] etc`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 1000, system, messages: history })
  });
  const data = await res.json();
  return data.content?.[0]?.text || "Kuch error hua. Dobara try karein.";
}

async function extractPropertyFromImage(base64Image) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: base64Image } },
          { type: "text", text: `Yeh WhatsApp property listing ka screenshot hai. Is screenshot se property details extract karo aur SIRF JSON format mein return karo — koi extra text nahi, sirf JSON:

{
  "name": "project/building name ya 'Property Listing'",
  "developer": "builder name ya ''",
  "location": "main area jaise Andheri, Goregaon",
  "area": "Mumbai ya Thane etc",
  "type": ["1 BHK"] or ["2 BHK"] or ["1 BHK","2 BHK"] etc,
  "category": "Rent" or "Sale",
  "priceMin": number in rupees (60000 for 60K, 16000000 for 1.6Cr),
  "priceMax": number in rupees (same as min if single price),
  "possession": "Immediate" or "Ready" or date like "Dec 2025",
  "amenities": ["amenity1","amenity2"],
  "highlights": "short description",
  "contact": "10 digit number or ''",
  "available": 1
}

Agar koi detail na mile toh empty string "" ya reasonable default do. Numbers sirf digits mein do, koi symbol nahi.` }
        ]
      }]
    })
  });
  const data = await res.json();
  const text = data.content?.[0]?.text || "";
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

function parseResponse(text) {
  const projectIds = [...text.matchAll(/\[PROJECT:(\d+)\]/g)].map(m => parseInt(m[1]));
  const bookId = text.match(/\[BOOK_VISIT:(\d+)\]/)?.[1];
  const clean = text.replace(/\[PROJECT:\d+\]/g, "").replace(/\[BOOK_VISIT:\d+\]/g, "").trim();
  return { clean, projectIds, bookId: bookId ? parseInt(bookId) : null };
}

// ============ COMPONENTS ============
function ProjectCard({ p, onBook, onDelete }) {
  const [exp, setExp] = useState(false);
  return (
    <div style={{ background: "linear-gradient(135deg,#0f1f2e,#1a2a3a)", border: "1px solid #c9a96e40", borderRadius: 14, marginBottom: 10, overflow: "hidden" }}>
      <div style={{ padding: "12px 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
          <div style={{ flex: 1, marginRight: 8 }}>
            <div style={{ fontWeight: 800, color: "#fff", fontSize: 13 }}>{p.name}</div>
            <div style={{ fontSize: 11, color: "#c9a96e" }}>{p.developer || p.location}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 11, color: "#c9a96e", fontWeight: 700 }}>{formatRange(p.priceMin, p.priceMax, p.category)}</div>
            <div style={{ fontSize: 10, color: p.category === "Rent" ? "#4CAF50" : "#64B5F6", fontWeight: 700 }}>{p.category}</div>
          </div>
        </div>
        <div style={{ fontSize: 11, color: "#9ac", marginBottom: 7 }}>📍 {p.location}{p.area ? `, ${p.area}` : ""} &nbsp;|&nbsp; 🏗 {p.possession}</div>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 7 }}>
          {p.type.map(t => <span key={t} style={{ fontSize: 10, padding: "2px 7px", borderRadius: 20, background: "#c9a96e20", color: "#c9a96e", border: "1px solid #c9a96e40", fontWeight: 700 }}>{t}</span>)}
          <span style={{ fontSize: 10, padding: "2px 7px", borderRadius: 20, background: "#fff1", color: "#888", border: "1px solid #fff2" }}>{p.available} left</span>
        </div>
        {p.highlights && <div style={{ fontSize: 11, color: "#7ab", fontStyle: "italic", marginBottom: 8 }}>{p.highlights}</div>}
        {exp && p.amenities?.length > 0 && (
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 10, color: "#c9a96e", fontWeight: 700, marginBottom: 4 }}>AMENITIES</div>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              {p.amenities.map(a => <span key={a} style={{ fontSize: 10, padding: "2px 7px", borderRadius: 20, background: "#fff1", color: "#bbb", border: "1px solid #fff2" }}>{a}</span>)}
            </div>
          </div>
        )}
        <div style={{ display: "flex", gap: 6 }}>
          {p.amenities?.length > 0 && <button onClick={() => setExp(!exp)} style={{ flex: 1, padding: "6px", borderRadius: 8, border: "1px solid #c9a96e40", background: "transparent", color: "#c9a96e", fontSize: 11, cursor: "pointer" }}>{exp ? "▲" : "▼ Details"}</button>}
          <button onClick={() => onBook(p)} style={{ flex: 2, padding: "6px", borderRadius: 8, border: "none", background: "linear-gradient(135deg,#c9a96e,#a07840)", color: "#000", fontSize: 11, cursor: "pointer", fontWeight: 800 }}>📅 Site Visit</button>
          {onDelete && <button onClick={() => onDelete(p.id)} style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid #ff444430", background: "transparent", color: "#ff6666", fontSize: 11, cursor: "pointer" }}>🗑</button>}
        </div>
      </div>
    </div>
  );
}

function SlotPicker({ project, onSelect }) {
  return (
    <div style={{ background: "#0f1f2e", border: "1px solid #c9a96e30", borderRadius: 12, padding: 12, marginTop: 8 }}>
      <div style={{ fontSize: 11, color: "#c9a96e", fontWeight: 700, marginBottom: 8 }}>📅 {project.name} — Slot Choose Karein</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
        {SLOTS.map(s => <button key={s} onClick={() => onSelect(s)} style={{ padding: "7px 5px", borderRadius: 8, border: "1px solid #c9a96e40", background: "#c9a96e10", color: "#e0c88a", fontSize: 11, cursor: "pointer", fontWeight: 600 }}>{s}</button>)}
      </div>
    </div>
  );
}

// ============ SCREENSHOT UPLOAD TAB ============
function UploadTab({ onPropertyAdded }) {
  const [status, setStatus] = useState("idle"); // idle | scanning | success | error
  const [preview, setPreview] = useState(null);
  const [extracted, setExtracted] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const fileRef = useRef();

  async function handleFile(file) {
    if (!file) return;
    setStatus("scanning");
    setExtracted(null);
    setErrorMsg("");

    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = e.target.result.split(",")[1];
      setPreview(e.target.result);
      try {
        const prop = await extractPropertyFromImage(base64);
        prop.id = Date.now();
        prop.available = prop.available || 1;
        setExtracted(prop);
        setStatus("success");
      } catch (err) {
        setStatus("error");
        setErrorMsg("Screenshot samajh nahi aaya. Dobara try karein ya aur clear screenshot lo.");
      }
    };
    reader.readAsDataURL(file);
  }

  function confirmSave() {
    if (extracted) {
      onPropertyAdded(extracted);
      setStatus("idle");
      setPreview(null);
      setExtracted(null);
    }
  }

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 16 }}>
      <div style={{ fontSize: 13, color: "#c9a96e", fontWeight: 700, marginBottom: 4, letterSpacing: 1 }}>📸 SCREENSHOT SE PROPERTY ADD KARO</div>
      <div style={{ fontSize: 11, color: "#666", marginBottom: 16 }}>WhatsApp group ka screenshot lo → Upload karo → AI khud save kar lega!</div>

      {/* Upload Box */}
      {status === "idle" && (
        <div
          onClick={() => fileRef.current.click()}
          style={{ border: "2px dashed #c9a96e40", borderRadius: 16, padding: "30px 20px", textAlign: "center", cursor: "pointer", background: "#c9a96e08", marginBottom: 16 }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>📱</div>
          <div style={{ color: "#c9a96e", fontWeight: 700, fontSize: 14 }}>Screenshot Upload Karo</div>
          <div style={{ color: "#555", fontSize: 11, marginTop: 4 }}>WhatsApp property message ka screenshot</div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />
        </div>
      )}

      {/* Scanning */}
      {status === "scanning" && (
        <div style={{ textAlign: "center", padding: "30px 20px" }}>
          {preview && <img src={preview} alt="preview" style={{ width: "100%", borderRadius: 12, marginBottom: 16, opacity: 0.5 }} />}
          <div style={{ display: "flex", justifyContent: "center", gap: 6, marginBottom: 12 }}>
            {[0,1,2].map(i => <div key={i} style={{ width: 10, height: 10, borderRadius: "50%", background: "#c9a96e", animation: "pulse 1s infinite", animationDelay: `${i*0.2}s` }} />)}
            <style>{`@keyframes pulse{0%,100%{opacity:.3;transform:scale(1)}50%{opacity:1;transform:scale(1.3)}}`}</style>
          </div>
          <div style={{ color: "#c9a96e", fontWeight: 700 }}>AI Screenshot Padh Raha Hai...</div>
          <div style={{ color: "#555", fontSize: 11, marginTop: 4 }}>5-10 seconds lagenge</div>
        </div>
      )}

      {/* Success - Show extracted data */}
      {status === "success" && extracted && (
        <div>
          {preview && <img src={preview} alt="preview" style={{ width: "100%", borderRadius: 12, marginBottom: 12, maxHeight: 200, objectFit: "cover" }} />}
          <div style={{ background: "#0a2a1a", border: "1px solid #25D36640", borderRadius: 12, padding: 14, marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: "#25D366", fontWeight: 700, marginBottom: 10 }}>✅ AI Ne Yeh Details Nikali:</div>
            {[
              ["🏠 Property", `${extracted.type?.join("/")} — ${extracted.category}`],
              ["📍 Location", `${extracted.location}${extracted.area ? ", " + extracted.area : ""}`],
              ["💰 Price", formatRange(extracted.priceMin, extracted.priceMax, extracted.category)],
              ["🏗 Possession", extracted.possession],
              ["📞 Contact", extracted.contact || "N/A"],
              ["🏢 Project", extracted.name],
            ].map(([label, val]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontSize: 12 }}>
                <span style={{ color: "#888" }}>{label}</span>
                <span style={{ color: "#fff", fontWeight: 600, textAlign: "right", maxWidth: "60%" }}>{val}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => { setStatus("idle"); setPreview(null); setExtracted(null); }} style={{ flex: 1, padding: "10px", borderRadius: 10, border: "1px solid #c9a96e40", background: "transparent", color: "#c9a96e", fontSize: 12, cursor: "pointer" }}>❌ Dobara Try</button>
            <button onClick={confirmSave} style={{ flex: 2, padding: "10px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#c9a96e,#a07840)", color: "#000", fontSize: 12, cursor: "pointer", fontWeight: 800 }}>✅ Save Karo</button>
          </div>
        </div>
      )}

      {/* Error */}
      {status === "error" && (
        <div style={{ textAlign: "center", padding: 20 }}>
          <div style={{ fontSize: 30, marginBottom: 8 }}>😔</div>
          <div style={{ color: "#ff6666", fontSize: 13, marginBottom: 16 }}>{errorMsg}</div>
          <button onClick={() => { setStatus("idle"); setPreview(null); }} style={{ padding: "10px 24px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#c9a96e,#a07840)", color: "#000", cursor: "pointer", fontWeight: 700 }}>Dobara Try Karo</button>
        </div>
      )}

      {/* Tips */}
      {status === "idle" && (
        <div style={{ background: "#0f1f2e", border: "1px solid #c9a96e20", borderRadius: 12, padding: 12 }}>
          <div style={{ fontSize: 11, color: "#c9a96e", fontWeight: 700, marginBottom: 8 }}>💡 TIPS</div>
          {["Screenshot clear aur readable hona chahiye", "Puri property details visible honi chahiye", "Ek screenshot mein ek property", "Blurry ya cut screenshot kaam nahi karega"].map(t => (
            <div key={t} style={{ fontSize: 11, color: "#666", marginBottom: 4 }}>• {t}</div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============ MAIN APP ============
export default function App() {
  const [tab, setTab] = useState("chat");
  const [projects, setProjects] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [msgs, setMsgs] = useState([{ from: "bot", text: "🙏 Namaste! Main eMumbaiProperty ka AI assistant hoon.\n\nAapki perfect property dhundhne mein madad karunga! Batao — kya dhundh rahe hain? 😊", projs: [], slotFor: null }]);
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [bookings, setBookings] = useState([]);
  const [bookProj, setBookProj] = useState(null);
  const [clientName, setClientName] = useState("");
  const [nameStep, setNameStep] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const bottomRef = useRef();

  useEffect(() => {
    loadProjects().then(p => { setProjects(p); setLoaded(true); });
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, loading]);

  async function addProject(prop) {
    const updated = [...projects, prop];
    setProjects(updated);
    await saveProjects(updated);
    setSavedMsg(`✅ "${prop.name}" save ho gayi!`);
    setTimeout(() => setSavedMsg(""), 3000);
    setTab("projects");
  }

  async function deleteProject(id) {
    const updated = projects.filter(p => p.id !== id);
    setProjects(updated);
    await saveProjects(updated);
  }

  function startBooking(p) {
    setBookProj(p); setNameStep(true);
    setTab("chat");
    addBotMsg(`*${p.name}* ke liye site visit book karte hain! 🎉\n\nAapka naam kya hai?`, [], null);
  }

  function addBotMsg(text, projs, slotFor, confirmed = false) {
    setMsgs(prev => [...prev, { from: "bot", text, projs: projs||[], slotFor, confirmed }]);
  }

  function selectSlot(slot) {
    const b = { id: Date.now(), project: bookProj, slot, name: clientName };
    setBookings(prev => [...prev, b]);
    setMsgs(prev => [...prev,
      { from: "user", text: slot, projs: [], slotFor: null },
      { from: "bot", text: `✅ *Site Visit Confirmed!*\n\n🏠 ${bookProj.name}\n📅 ${slot}\n👤 ${clientName}\n\nHamara team jald call karega!\n📞 ${bookProj.contact}`, projs: [], slotFor: null, confirmed: true }
    ]);
    setHistory(h => [...h, { role: "user", content: `Slot: ${slot}` }, { role: "assistant", content: `Confirmed: ${bookProj.name}, ${slot}, ${clientName}` }]);
    setBookProj(null); setNameStep(false); setClientName("");
  }

  async function send(quick) {
    const msg = quick || input;
    if (!msg.trim() || loading) return;
    setInput("");
    if (nameStep && bookProj) {
      setClientName(msg);
      setNameStep(false);
      setMsgs(prev => [...prev, { from: "user", text: msg, projs: [], slotFor: null }]);
      addBotMsg(`Shukriya ${msg}! 😊 Kaunsa slot prefer karoge?`, [], bookProj);
      return;
    }
    setMsgs(prev => [...prev, { from: "user", text: msg, projs: [], slotFor: null }]);
    setLoading(true);
    const newH = [...history, { role: "user", content: msg }];
    try {
      const aiText = await askAI(newH, projects, bookings.length);
      const { clean, projectIds, bookId } = parseResponse(aiText);
      const projs = projectIds.map(id => projects.find(p => p.id === id)).filter(Boolean);
      const bProj = bookId ? projects.find(p => p.id === bookId) : null;
      addBotMsg(clean, projs, null);
      setHistory([...newH, { role: "assistant", content: aiText }]);
      if (bProj) setTimeout(() => startBooking(bProj), 400);
    } catch { addBotMsg("Network error. Dobara try karein. 🙏", [], null); }
    setLoading(false);
  }

  function renderText(text) {
    return text.split("\n").map((line, i) => (
      <div key={i}>{line.split(/(\*[^*]+\*)/g).map((p, j) => p.startsWith("*") && p.endsWith("*") ? <strong key={j} style={{ color: "#c9a96e" }}>{p.slice(1,-1)}</strong> : p)}</div>
    ));
  }

  const chips = ["Property dhundh raha hoon", "2 BHK Sale chahiye", "Rent under 60K", "Ready possession", "Site visit book"];

  if (!loaded) return (
    <div style={{ background: "#060e18", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ color: "#c9a96e", fontSize: 16 }}>eMumbaiProperty Loading... 🏙</div>
    </div>
  );

  return (
    <div style={{ fontFamily: "'Segoe UI',sans-serif", background: "#060e18", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <div style={{ width: "100%", maxWidth: 430, height: "94vh", display: "flex", flexDirection: "column", background: "#0b1622", borderRadius: 22, overflow: "hidden", boxShadow: "0 0 80px #c9a96e12,0 0 0 1px #c9a96e20" }}>

        {/* Header */}
        <div style={{ background: "linear-gradient(135deg,#0f1f2e,#1a2d42)", padding: "12px 16px", borderBottom: "1px solid #c9a96e25" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: "50%", background: "linear-gradient(135deg,#c9a96e,#a07840)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, flexShrink: 0 }}>🏙</div>
            <div>
              <div style={{ fontWeight: 800, color: "#fff", fontSize: 15, fontFamily: "Georgia,serif" }}>eMumbaiProperty</div>
              <div style={{ fontSize: 10, color: "#c9a96e" }}>● AI Powered — {projects.length} Properties • {bookings.length} Bookings</div>
            </div>
          </div>
          {savedMsg && <div style={{ background: "#0a2a1a", border: "1px solid #25D36640", borderRadius: 8, padding: "6px 10px", marginBottom: 8, fontSize: 11, color: "#25D366", fontWeight: 700 }}>{savedMsg}</div>}
          <div style={{ display: "flex", gap: 5 }}>
            {[["chat","💬 Chat"],["upload","📸 Add"],["projects","🏠 Properties"],["bookings","📅 Bookings"]].map(([t, label]) => (
              <button key={t} onClick={() => setTab(t)} style={{ flex: 1, padding: "5px 3px", borderRadius: 9, border: "none", cursor: "pointer", fontSize: 10, fontWeight: 700, background: tab === t ? "linear-gradient(135deg,#c9a96e,#a07840)" : "#fff1", color: tab === t ? "#000" : "#777" }}>
                {label}{t === "bookings" && bookings.length ? ` (${bookings.length})` : ""}
              </button>
            ))}
          </div>
        </div>

        {/* CHAT */}
        {tab === "chat" && <>
          <div style={{ flex: 1, overflowY: "auto", padding: "14px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
            {msgs.map((m, i) => (
              <div key={i} style={{ display: "flex", justifyContent: m.from === "user" ? "flex-end" : "flex-start" }}>
                <div style={{ maxWidth: "88%", padding: "10px 13px", borderRadius: m.from === "user" ? "16px 4px 16px 16px" : "4px 16px 16px 16px", background: m.from === "user" ? "linear-gradient(135deg,#c9a96e,#a07840)" : "#0f1f2e", color: m.from === "user" ? "#000" : "#ddd", fontSize: 13, lineHeight: 1.6, border: m.from === "bot" ? "1px solid #c9a96e20" : "none", boxShadow: "0 2px 10px #0005" }}>
                  <div style={{ fontWeight: m.from === "user" ? 700 : 400 }}>{renderText(m.text)}</div>
                  {m.projs?.length > 0 && <div style={{ marginTop: 10 }}>{m.projs.map(p => <ProjectCard key={p.id} p={p} onBook={startBooking} />)}</div>}
                  {m.slotFor && <SlotPicker project={m.slotFor} onSelect={selectSlot} />}
                  {m.confirmed && <div style={{ background: "#0a2a1a", border: "1px solid #25D36640", borderRadius: 8, padding: "6px 10px", marginTop: 8, fontSize: 11, color: "#25D366", fontWeight: 700 }}>✅ BOOKING CONFIRMED</div>}
                  <div style={{ fontSize: 9, color: m.from === "user" ? "#0005" : "#fff3", marginTop: 4, textAlign: "right" }}>{new Date().toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</div>
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ display: "flex" }}>
                <div style={{ padding: "10px 16px", borderRadius: "4px 16px 16px 16px", background: "#0f1f2e", border: "1px solid #c9a96e20" }}>
                  <div style={{ display: "flex", gap: 4 }}>
                    {[0,1,2].map(i => <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: "#c9a96e", animation: "pulse 1s infinite", animationDelay: `${i*0.2}s` }} />)}
                    <style>{`@keyframes pulse{0%,100%{opacity:.3;transform:scale(1)}50%{opacity:1;transform:scale(1.3)}}`}</style>
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
          <div style={{ padding: "5px 12px 3px", display: "flex", gap: 5, overflowX: "auto" }}>
            {chips.map(c => <button key={c} onClick={() => send(c)} style={{ whiteSpace: "nowrap", padding: "4px 10px", borderRadius: 20, border: "1px solid #c9a96e40", background: "transparent", color: "#c9a96e", fontSize: 10, cursor: "pointer", fontWeight: 700 }}>{c}</button>)}
          </div>
          <div style={{ padding: "8px 12px 14px", display: "flex", gap: 8, borderTop: "1px solid #c9a96e15" }}>
            <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} placeholder={nameStep ? "Apna naam likhein..." : "Kuch bhi poochho..."} style={{ flex: 1, padding: "10px 14px", borderRadius: 24, border: "1px solid #c9a96e30", background: "#0f1f2e", color: "#fff", fontSize: 13, outline: "none" }} />
            <button onClick={() => send()} disabled={loading} style={{ width: 44, height: 44, borderRadius: "50%", border: "none", cursor: "pointer", background: loading ? "#333" : "linear-gradient(135deg,#c9a96e,#a07840)", fontSize: 18, opacity: loading ? 0.5 : 1 }}>➤</button>
          </div>
        </>}

        {/* UPLOAD */}
        {tab === "upload" && <UploadTab onPropertyAdded={addProject} />}

        {/* PROPERTIES */}
        {tab === "projects" && (
          <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontSize: 12, color: "#c9a96e", fontWeight: 700, letterSpacing: 1 }}>ALL PROPERTIES ({projects.length})</div>
              <button onClick={() => setTab("upload")} style={{ padding: "5px 12px", borderRadius: 20, border: "none", background: "linear-gradient(135deg,#c9a96e,#a07840)", color: "#000", fontSize: 11, cursor: "pointer", fontWeight: 700 }}>+ Add</button>
            </div>
            {projects.length === 0
              ? <div style={{ textAlign: "center", color: "#444", fontSize: 14, marginTop: 60 }}><div style={{ fontSize: 40, marginBottom: 12 }}>🏠</div>Koi property nahi hai.<br />"📸 Add" tab se screenshot upload karo!</div>
              : projects.map(p => <ProjectCard key={p.id} p={p} onBook={startBooking} onDelete={deleteProject} />)
            }
          </div>
        )}

        {/* BOOKINGS */}
        {tab === "bookings" && (
          <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
            <div style={{ fontSize: 12, color: "#c9a96e", fontWeight: 700, marginBottom: 12, letterSpacing: 1 }}>SITE VISIT BOOKINGS ({bookings.length})</div>
            {bookings.length === 0
              ? <div style={{ textAlign: "center", color: "#444", fontSize: 14, marginTop: 60 }}><div style={{ fontSize: 40, marginBottom: 12 }}>📅</div>Abhi koi booking nahi.<br />Chat mein baat karein!</div>
              : bookings.map(b => (
                <div key={b.id} style={{ background: "#0f1f2e", border: "1px solid #c9a96e30", borderRadius: 12, padding: 14, marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <div style={{ fontWeight: 800, color: "#fff", fontSize: 14 }}>{b.name}</div>
                    <div style={{ fontSize: 10, background: "#25D36620", color: "#25D366", padding: "2px 8px", borderRadius: 20, fontWeight: 700 }}>CONFIRMED</div>
                  </div>
                  <div style={{ fontSize: 12, color: "#c9a96e", marginBottom: 2 }}>🏠 {b.project.name}</div>
                  <div style={{ fontSize: 12, color: "#aaa" }}>📅 {b.slot}</div>
                  <div style={{ fontSize: 11, color: "#555", marginTop: 5 }}>📞 {b.project.contact}</div>
                </div>
              ))
            }
          </div>
        )}
      </div>
    </div>
  );
}
