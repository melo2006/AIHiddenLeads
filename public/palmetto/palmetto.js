/* ============================================================================
   Palmetto Premium Cigars — demo site logic
   Frank (AiHiddenLeads receptionist) + Salesforce/NetSuite admin switch.

   HONESTY RULES (do not remove):
   - Palmetto is a fictional demo company. All data below is sample data.
   - The NetSuite position is NEVER a live API connection. The NetSuite Next
     Test Drive account (TD3145267) exposes no API access. NetSuite mode runs
     on NetSuite-shaped records stored in this browser and is labeled
     "demo data" wherever it surfaces.
   - The Salesforce position talks to Salesforce through the AiHiddenLeads
     platform proxy — the same integration the Meridian demo uses — when
     SF_PROXY_URL is configured. API credentials never live in this page.
     When no proxy is configured, the Salesforce adapter runs on a local
     mirror of the Salesforce demo data and the admin panel says so plainly.
   ========================================================================== */

const CONFIG = {
  /* The real talking-avatar Frank is an AiHiddenLeads platform agent.
     When a Palmetto agent record exists on the platform, put its agent id
     here and the site will offer the live voice/video Frank via the
     platform embed route https://aihiddenleads.com/embed/<agentId>.
     Empty = text Frank only (this demo build). */
  FRANK_AGENT_ID: "",

  /* Salesforce demo org (Meridian-pattern Developer Edition org).
     Instance URL is a public identifier, not a credential. */
  SF_INSTANCE_URL: "https://orgfarm-cb278ea20d-36e3-dev-ed.develop.my.salesforce.com",

  /* AiHiddenLeads platform proxy endpoint that holds the Salesforce
     credentials server-side (same integration the Meridian demo uses).
     Leave empty until the platform endpoint is assigned to this demo;
     the adapter then runs on its local mirror and reports that status. */
  SF_PROXY_URL: "",

  /* Reserved slot for a future real NetSuite SuiteTalk connection.
     Do NOT invent credentials. The TD3145267 test drive has no API access. */
  SUITETALK_CONFIG: { accountId: "TD3145267", baseUrl: "", clientId: "", tokenId: "" }
};

/* ------------------------------ Catalog ---------------------------------- */
const LOCATIONS = {
  FL:  "Fort Lauderdale Warehouse",
  MIA: "Miami Lounge",
  TPA: "Tampa Lounge"
};

const PRODUCTS = [
  { id:"PR2",  name:"Palmetto Reserve No. 2",        format:"Torpedo 6.5 x 52",   box:25, single:14.00, retailBox:289.00, distBox:202.30,
    desc:"Our flagship. Dark, leathery, slow-burning — the cigar retailers reorder without being asked.",
    stock:{ FL:120, MIA:14, TPA:11 } },
  { id:"SGR",  name:"Palmetto Sun Grown Robusto",    format:"Robusto 5 x 50",     box:20, single:12.00, retailBox:216.00, distBox:151.20,
    desc:"Sun-grown wrapper, medium-full body, cedar and spice. A humidor staple at a friendly price.",
    stock:{ FL:240, MIA:22, TPA:18 } },
  { id:"MT",   name:"Casa Palmetto Maduro Toro",     format:"Toro 6 x 52",        box:25, single:13.00, retailBox:262.50, distBox:183.75,
    desc:"Broadleaf maduro, cocoa and espresso. The evening cigar our lounges sell by the box.",
    stock:{ FL:96,  MIA:16, TPA:9 } },
  { id:"CC",   name:"Palmetto Connecticut Churchill",format:"Churchill 7 x 48",   box:20, single:11.00, retailBox:198.00, distBox:138.60,
    desc:"Shade-grown Connecticut, mild and creamy. The recommendation for newer smokers and morning coffee.",
    stock:{ FL:180, MIA:20, TPA:15 } },
  { id:"AL",   name:"Palmetto Añejo Limitada",       format:"Double Corona 7.5 x 54", box:10, single:34.00, retailBox:320.00, distBox:224.00,
    desc:"Aged five years before release, small annual lots. Full-bodied; allocation only for trade accounts.",
    stock:{ FL:36,  MIA:4,  TPA:3 } },
  { id:"PC",   name:"Palmetto Petit Corona",         format:"Petit Corona 4.5 x 42",  box:50, single:5.00,  retailBox:225.00, distBox:157.50,
    desc:"The everyday short smoke. Big-box value format built for retailer volume.",
    stock:{ FL:410, MIA:30, TPA:26 } }
];

/* Trade accounts Frank can verify (mirror of the Meridian demo pattern:
   the record decides the tier, never the caller's claim). */
const ACCOUNTS = [
  { name:"Sunrise Cigar Co.",   accountNo:"R-2010", tier:"retailer",    contact:"Mr. Alvarez" },
  { name:"Gulf Coast Lounges",  accountNo:"D-5010", tier:"distributor", contact:"Ms. Brennan" },
  { name:"Atlantic Tobacco",    accountNo:"R-2044", tier:"retailer",    contact:"Mr. Whitfield" }
];

const SEED_ORDERS = [
  { number:"SO-7001", account:"Sunrise Cigar Co.",  item:"Palmetto Reserve No. 2",     qty:10, status:"Shipped",   note:"Left Fort Lauderdale Tuesday; tracking shows it out for delivery today." },
  { number:"SO-7002", account:"Gulf Coast Lounges", item:"Palmetto Sun Grown Robusto", qty:40, status:"Processing", note:"Picking at the Fort Lauderdale warehouse; ships when the Añejo allocation is confirmed." },
  { number:"SO-7003", account:"Atlantic Tobacco",    item:"Casa Palmetto Maduro Toro",  qty:15, status:"Delivered",  note:"Delivered and signed for last Friday." }
];

/* --------------------------- Storage helpers ------------------------------ */
function loadJSON(key, fallback){
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch(e){ return fallback; }
}
function saveJSON(key, v){ try { localStorage.setItem(key, JSON.stringify(v)); } catch(e){} }
function logActivity(backend, action, detail){
  const log = loadJSON("palmetto.log", []);
  log.unshift({ ts:new Date().toISOString(), backend, action, detail });
  saveJSON("palmetto.log", log.slice(0, 100));
}

/* ============================ NetSuite adapter ============================
   NetSuite-shaped records (Customer / Inventory Item / Support Case /
   Sales Order), stored locally. DEMO DATA — not a live NetSuite account. */
const NetSuiteAdapter = {
  id: "netsuite",
  label: "NetSuite (demo data — not a live NetSuite account)",
  status(){ return { live:false, note:"Demo data. Test Drive TD3145267 exposes no API; records below are NetSuite-shaped sample records stored in this browser." }; },
  _cases(){ return loadJSON("palmetto.ns.cases", []); },
  _saveCases(c){ saveJSON("palmetto.ns.cases", c); },
  async getStock(product){
    return { product: product.name, unit:"boxes",
      byLocation: Object.keys(LOCATIONS).map(k => ({ location: LOCATIONS[k], qtyOnHand: product.stock[k] })) };
  },
  async findOrder(num){
    const o = SEED_ORDERS.find(x => x.number.toUpperCase() === String(num).toUpperCase());
    return o ? { number:o.number, customer:o.account, item:o.item, quantity:o.qty, status:o.status, note:o.note } : null;
  },
  async createCase(payload){
    const cases = this._cases();
    const n = 1001 + cases.length;
    const rec = { caseNumber:"CASE-" + n, customer: payload.company || payload.name, contactName: payload.name,
      subject: payload.subject, message: payload.description, status:"New", priority:"High", origin:"Web",
      orderNumber: payload.orderNumber || "", created: new Date().toISOString() };
    cases.unshift(rec); this._saveCases(cases);
    logActivity("netsuite", "Support Case created", rec.caseNumber + " — " + rec.subject + " (" + rec.customer + ")");
    return rec;
  },
  async listCases(){ return this._cases(); },
  async listOrders(){ return SEED_ORDERS.map(o => ({ number:o.number, customer:o.account, item:o.item, quantity:o.qty, status:o.status })); }
};

/* =========================== Salesforce adapter ===========================
   Talks to the Salesforce demo org through the AiHiddenLeads platform
   proxy when configured (the Meridian demo's integration path). Without a
   configured proxy it runs on a local mirror of the Salesforce demo data
   and reports that status honestly in the admin panel. */
const SalesforceAdapter = {
  id: "salesforce",
  label: "Salesforce",
  _mirror: false,
  status(){
    if (CONFIG.SF_PROXY_URL) return { live:true, note:"Live via the AiHiddenLeads platform proxy to the Salesforce demo org (" + CONFIG.SF_INSTANCE_URL + ")." };
    return { live:false, note:"Platform proxy not configured on this deployment — running on a local mirror of the Salesforce demo data. Set CONFIG.SF_PROXY_URL to the platform endpoint to go live; no records leave this browser in mirror mode." };
  },
  async _call(action, body){
    if (!CONFIG.SF_PROXY_URL) return null; /* mirror mode */
    const r = await fetch(CONFIG.SF_PROXY_URL, { method:"POST", headers:{ "Content-Type":"application/json" },
      body: JSON.stringify(Object.assign({ action }, body || {})) });
    if (!r.ok) throw new Error("Salesforce proxy returned " + r.status);
    return r.json();
  },
  _cases(){ return loadJSON("palmetto.sf.cases", []); },
  _saveCases(c){ saveJSON("palmetto.sf.cases", c); },
  async getStock(product){
    const live = await this._call("getInventory", { productId: product.id }).catch(() => null);
    if (live) return live;
    return { product: product.name, unit:"boxes",
      byLocation: Object.keys(LOCATIONS).map(k => ({ location: LOCATIONS[k], qtyOnHand: product.stock[k] })) };
  },
  async findOrder(num){
    const live = await this._call("getOrder", { number: num }).catch(() => null);
    if (live) return live;
    const o = SEED_ORDERS.find(x => x.number.toUpperCase() === String(num).toUpperCase());
    return o ? { number:o.number, customer:o.account, item:o.item, quantity:o.qty, status:o.status, note:o.note } : null;
  },
  async createCase(payload){
    const live = await this._call("createCase", payload).catch(() => null);
    if (live && live.caseNumber){
      logActivity("salesforce", "Support Case created (live)", live.caseNumber + " — " + payload.subject);
      return live;
    }
    const cases = this._cases();
    const n = 1031 + cases.length; /* continues the Meridian-pattern case numbering used in the demo org seed */
    const rec = { caseNumber: String(n).padStart(8, "0"), customer: payload.company || payload.name, contactName: payload.name,
      subject: payload.subject, message: payload.description, status:"New", priority:"High", origin:"Web",
      orderNumber: payload.orderNumber || "", created: new Date().toISOString(),
      recordType:"Salesforce Case (mirror)" };
    cases.unshift(rec); this._saveCases(cases);
    logActivity("salesforce", "Support Case created (mirror)", rec.caseNumber + " — " + rec.subject + " (" + rec.customer + ")");
    return rec;
  },
  async listCases(){
    const live = await this._call("listCases", {}).catch(() => null);
    if (live) return live;
    return this._cases();
  },
  async listOrders(){ return SEED_ORDERS.map(o => ({ number:o.number, customer:o.account, item:o.item, quantity:o.qty, status:o.status })); }
};

const ADAPTERS = { salesforce: SalesforceAdapter, netsuite: NetSuiteAdapter };
function activeBackendId(){ return loadJSON("palmetto.backend", "salesforce"); } /* Salesforce is the default */
function activeAdapter(){ return ADAPTERS[activeBackendId()] || SalesforceAdapter; }

/* ------------------------------ Page render ------------------------------- */
function money(n){ return "$" + n.toFixed(2); }
function renderCatalog(){
  const grid = document.getElementById("productGrid");
  grid.innerHTML = PRODUCTS.map(p =>
    '<div class="card"><h4>' + p.name + '</h4>' +
    '<p>' + p.format + ' &middot; Box of ' + p.box + '</p><p style="margin-top:6px;">' + p.desc + '</p>' +
    '<div class="price">Retail box <b>' + money(p.retailBox) + '</b> &middot; Single <b>' + money(p.single) + '</b><br>' +
    'Distributor box <b>' + money(p.distBox) + '</b> <span style="color:var(--cream-dim)">(verified trade accounts)</span></div></div>'
  ).join("");
  const tb = document.querySelector("#stockTable tbody");
  tb.innerHTML = PRODUCTS.map(p =>
    "<tr><td>" + p.name + "</td><td>" + p.stock.FL + " boxes</td><td>" + p.stock.MIA + " boxes</td><td>" + p.stock.TPA + " boxes</td></tr>"
  ).join("");
}

/* --------------------------------- Frank ---------------------------------- */
const frankState = { greeted:false, account:null, flow:null, draft:{} };

function frankSay(text){ addMsg("frank", text); }
function addMsg(who, text){
  const box = document.getElementById("frankMsgs");
  const d = document.createElement("div");
  d.className = "msg " + who; d.textContent = text;
  box.appendChild(d); box.scrollTop = box.scrollHeight;
}
function setChips(list){
  const c = document.getElementById("frankChips");
  c.innerHTML = "";
  list.forEach(label => {
    const b = document.createElement("button");
    b.className = "chip"; b.type = "button"; b.textContent = label;
    b.onclick = () => { handleUser(label); };
    c.appendChild(b);
  });
}
const MAIN_CHIPS = ["Check stock", "Case / box pricing", "Track an order", "Report a problem", "Visiting a lounge"];

function findProduct(text){
  const t = text.toLowerCase();
  return PRODUCTS.find(p =>
    t.includes(p.name.toLowerCase()) ||
    t.includes(p.id.toLowerCase()) ||
    (p.name.toLowerCase().split(" ").filter(w => w.length > 3).some(w => t.includes(w)) &&
     (t.includes("reserve") === p.name.includes("Reserve") || t.includes("maduro") === p.name.includes("Maduro") ||
      t.includes("connecticut") === p.name.includes("Connecticut") || t.includes("robusto") === p.name.includes("Robusto") ||
      t.includes("petit") === p.name.includes("Petit") || t.includes("añejo") === p.name.includes("Añejo") || t.includes("anejo") === p.name.includes("Añejo")))
  ) || null;
}
function findAccount(text){
  const t = text.toLowerCase();
  return ACCOUNTS.find(a => t.includes(a.name.toLowerCase()) || t.includes(a.accountNo.toLowerCase()) ||
    a.name.toLowerCase().split(" ").filter(w => w.length > 3).some(w => t.includes(w))) || null;
}

async function doStock(product, locationKey){
  const s = await activeAdapter().getStock(product);
  logActivity(activeBackendId(), "Inventory lookup", product.name + (locationKey ? " @ " + LOCATIONS[locationKey] : ""));
  if (locationKey){
    const row = s.byLocation.find(r => r.location === LOCATIONS[locationKey]);
    frankSay(product.name + " — we have " + row.qtyOnHand + " boxes on hand at the " + row.location + ". Want pricing on a box or a case?");
  } else {
    frankSay(product.name + " — here's what's on hand:\n" +
      s.byLocation.map(r => "• " + r.location + ": " + r.qtyOnHand + " boxes").join("\n") +
      "\nThe warehouse number is the one that matters for wholesale orders. Want your tier's pricing?");
  }
  setChips(MAIN_CHIPS);
}

async function doPricing(product){
  const a = frankState.account;
  if (!a){
    frankState.flow = { kind:"pricing_verify", product };
    frankSay("Trade pricing depends on the account tier, and I quote the tier on record — not the tier someone asks for. What's your company name or account number? (Demo accounts: Sunrise Cigar Co. is a retailer, Gulf Coast Lounges is a distributor.)");
    setChips(["Sunrise Cigar Co.", "Gulf Coast Lounges", "I'm a retail customer"]);
    return;
  }
  const price = a.tier === "distributor" ? product.distBox : product.retailBox;
  frankSay(product.name + " for " + a.name + " (" + a.tier + " pricing): " + money(price) + " per box of " + product.box +
    ". Retail box price is " + money(product.retailBox) + " for comparison. Want me to check stock or an order status?");
  setChips(MAIN_CHIPS);
}

async function doOrder(num){
  const o = await activeAdapter().findOrder(num);
  if (!o){ frankSay("I can't find an order numbered " + num + " on the " + activeAdapter().label + " side. Our demo orders are SO-7001, SO-7002 and SO-7003 — try one of those."); setChips(MAIN_CHIPS); return; }
  frankSay("Order " + o.number + " — " + o.customer + ": " + o.quantity + " boxes of " + o.item + ". Status: " + o.status + ". " + (o.note || ""));
  setChips(MAIN_CHIPS);
}

function startCaseFlow(presetSubject){
  frankState.flow = { kind:"case", step:"subject", draft:{ subject: presetSubject || "" } };
  if (presetSubject){ frankState.flow.step = "name"; frankSay("I'm sorry to hear that — I'll open a support case right now. First, your name and company?"); }
  else frankSay("I'll open a support case for you. What happened — a damaged shipment, a wrong order, or something else?");
  setChips(["Damaged shipment", "Wrong order", "Something else"]);
}

async function finishCase(){
  const d = frankState.flow.draft;
  const rec = await activeAdapter().createCase({
    name: d.name, company: d.company, subject: d.subject,
    description: d.description, orderNumber: d.orderNumber || ""
  });
  frankState.flow = null;
  const where = activeBackendId() === "salesforce"
    ? (CONFIG.SF_PROXY_URL ? "in Salesforce" : "in Salesforce (demo mirror — the platform proxy is not configured on this deployment)")
    : "in the NetSuite-shaped demo records (not a live NetSuite account)";
  frankSay("Done — your support case is open " + where + ".\nCase number: " + rec.caseNumber + "\nSubject: " + rec.subject + "\nStatus: New, Priority: High.\nKeep that case number; our wholesale desk works cases in the order they come in, Mon–Fri, 8 AM–6 PM Eastern.");
  setChips(MAIN_CHIPS);
  renderAdmin();
}

async function handleUser(raw){
  const text = String(raw || "").trim();
  if (!text) return;
  addMsg("user", text);
  const t = text.toLowerCase();
  const f = frankState.flow;

  /* --- multi-step case flow --- */
  if (f && f.kind === "case"){
    if (f.step === "subject"){
      f.draft.subject = /damag/.test(t) ? "Damaged shipment" : /wrong/.test(t) ? "Wrong order" : "Support request";
      f.step = "name"; frankSay("Got it — " + f.draft.subject.toLowerCase() + ". Your name and company, please?"); return;
    }
    if (f.step === "name"){
      const acct = findAccount(text);
      f.draft.name = text; f.draft.company = acct ? acct.name : text;
      if (acct && !frankState.account) frankState.account = acct;
      f.step = "order"; frankSay("Thanks. If this is about an order, give me the order number (like SO-7001) — or say 'no order'."); return;
    }
    if (f.step === "order"){
      const m = text.match(/so-?\d{4}/i);
      f.draft.orderNumber = m ? m[0].toUpperCase().replace("SO", "SO-") : "";
      if (f.draft.orderNumber && !/^SO-\d{4}$/.test(f.draft.orderNumber)) f.draft.orderNumber = m[0].toUpperCase();
      f.step = "desc"; frankSay("Last thing — tell me what happened in a sentence or two."); return;
    }
    if (f.step === "desc"){ f.draft.description = text; await finishCase(); return; }
  }

  /* --- pricing verification step --- */
  if (f && f.kind === "pricing_verify"){
    if (/retail customer|consumer|just looking/.test(t)){
      frankState.flow = null;
      frankSay(f.product.name + " at retail: " + money(f.product.retailBox) + " per box of " + f.product.box + ", or " + money(f.product.single) + " a stick at our Miami and Tampa lounges.");
      setChips(MAIN_CHIPS); return;
    }
    const acct = findAccount(text);
    if (acct){
      frankState.account = acct; frankState.flow = null;
      frankSay("Welcome back — I've got " + acct.name + " on record, " + acct.tier + " account, contact " + acct.contact + ".");
      await doPricing(f.product); return;
    }
    frankSay("I don't find that company in our trade accounts. I can quote you the retail box price, or our wholesale desk can set up an account Mon–Fri, 8 AM–6 PM. Which would you like?");
    setChips(["Quote retail price", "Check stock"]); return;
  }
  if (f && f.kind === "pricing_retail"){
    frankState.flow = null;
    frankSay(f.product.name + " at retail: " + money(f.product.retailBox) + " per box of " + f.product.box + ".");
    setChips(MAIN_CHIPS); return;
  }

  /* --- intents --- */
  if (/damag|broken|crushed|wrong order|problem|issue|return/.test(t) && !/track/.test(t)){
    startCaseFlow(/damag|broken|crushed/.test(t) ? "Damaged shipment" : (/wrong/.test(t) ? "Wrong order" : ""));
    if (!/damag|broken|crushed|wrong/.test(t)) { /* generic problem: subject step already asked */ }
    return;
  }
  const orderMatch = text.match(/so-?\d{4}/i);
  if (orderMatch && /order|track|status|where/.test(t) || /^so-?\d{4}$/i.test(text.trim())){
    await doOrder(orderMatch[0].toUpperCase().replace(/^SO/i, "SO-").replace("SO--", "SO-")); return;
  }
  if (/track|order status|where.*order/.test(t)){
    frankSay("Happy to check. What's the order number? Our demo orders are SO-7001, SO-7002 and SO-7003.");
    setChips(["SO-7001", "SO-7002", "SO-7003"]); return;
  }
  const product = findProduct(text);
  if (/price|pricing|cost|quote|how much/.test(t)){
    if (product) { await doPricing(product); return; }
    frankSay("Which cigar should I price? Our lines: Reserve No. 2, Sun Grown Robusto, Maduro Toro, Connecticut Churchill, Añejo Limitada, Petit Corona.");
    setChips(PRODUCTS.slice(0, 4).map(p => p.name)); return;
  }
  if (/stock|inventory|on hand|have|available|availability/.test(t) || product){
    if (product){
      const loc = /miami/.test(t) ? "MIA" : /tampa/.test(t) ? "TPA" : /fort lauderdale|warehouse/.test(t) ? "FL" : null;
      await doStock(product, loc); return;
    }
    frankSay("Which cigar should I check? I can read stock at the Fort Lauderdale warehouse and both lounges.");
    setChips(PRODUCTS.slice(0, 4).map(p => p.name)); return;
  }
  if (/lounge|miami|tampa|visit|hours|recommend|suggestion|mild|strong|full.bodied/.test(t)){
    if (/mild|new|beginner|morning/.test(t)) frankSay("For a milder smoke, go with the Palmetto Connecticut Churchill — creamy, easy, great with morning coffee. Both lounges stock it.");
    else if (/strong|full|bold/.test(t)) frankSay("For full-bodied, the Palmetto Añejo Limitada is the one — five years aged. The Maduro Toro is the richer everyday alternative.");
    else frankSay("Our lounges: Miami — open daily 11 AM–11 PM (Fri–Sat to 1 AM). Tampa — daily 11 AM–10 PM (Fri–Sat to midnight). Both carry the full Palmetto line at retail, and Frank here can check lounge stock if you name a cigar.");
    setChips(MAIN_CHIPS); return;
  }
  if (/wholesale|retailer|trade|account|distributor/.test(t)){
    frankSay("For trade, I can verify your account and quote your tier, check warehouse stock, track orders, or open a support case. What's your company name?");
    frankState.flow = { kind:"pricing_verify", product: PRODUCTS[0] };
    setChips(["Sunrise Cigar Co.", "Gulf Coast Lounges", "Check stock"]); return;
  }
  if (/hello|hi\b|hey/.test(t)){
    frankSay("Good day! Are you a retailer buying wholesale, or visiting one of our lounges?");
    setChips(MAIN_CHIPS); return;
  }
  frankSay("I can help with stock checks, case and box pricing for verified trade accounts, order status, support cases, and lounge questions. What would you like to do?");
  setChips(MAIN_CHIPS);
}

/* ------------------------------- Admin ------------------------------------ */
async function renderAdmin(){
  const id = activeBackendId();
  document.getElementById("activeBackendName").textContent = ADAPTERS[id].label;
  document.getElementById("optSalesforce").classList.toggle("active", id === "salesforce");
  document.getElementById("optNetsuite").classList.toggle("active", id === "netsuite");
  const sf = SalesforceAdapter.status(), ns = NetSuiteAdapter.status();
  document.getElementById("sfStatus").innerHTML = (sf.live ? '<span class="ok">LIVE</span> — ' : '<span class="warn">MIRROR</span> — ') + sf.note;
  document.getElementById("nsStatus").innerHTML = '<span class="warn">DEMO DATA</span> — ' + ns.note;
  document.getElementById("sfInstance").textContent = CONFIG.SF_INSTANCE_URL;
  document.getElementById("sfProxy").textContent = CONFIG.SF_PROXY_URL || "not configured";

  const a = activeAdapter();
  const cases = await a.listCases();
  const orders = await a.listOrders();
  let html = "<h4>Support Cases (" + cases.length + ")</h4>";
  html += cases.length
    ? "<table><tr><th>Case</th><th>Customer</th><th>Subject</th><th>Status</th><th>Priority</th><th>Origin</th></tr>" +
      cases.map(c => "<tr><td>" + c.caseNumber + "</td><td>" + c.customer + "</td><td>" + c.subject + "</td><td>" + c.status + "</td><td>" + (c.priority || "") + "</td><td>" + (c.origin || "") + "</td></tr>").join("") + "</table>"
    : "<p style='font-size:13px;'>No cases yet on this backend. Ask Frank to report a damaged shipment and one will appear here.</p>";
  html += "<h4>Sales Orders (seed)</h4><table><tr><th>Order</th><th>Customer</th><th>Item</th><th>Qty (boxes)</th><th>Status</th></tr>" +
    orders.map(o => "<tr><td>" + o.number + "</td><td>" + o.customer + "</td><td>" + o.item + "</td><td>" + o.quantity + "</td><td>" + o.status + "</td></tr>").join("") + "</table>";
  html += "<h4>Inventory Items</h4><table><tr><th>Item</th><th>Fort Lauderdale Warehouse</th><th>Miami Lounge</th><th>Tampa Lounge</th><th>Reorder point</th></tr>" +
    PRODUCTS.map(p => "<tr><td>" + p.name + " (" + p.id + ")</td><td>" + p.stock.FL + "</td><td>" + p.stock.MIA + "</td><td>" + p.stock.TPA + "</td><td>25 boxes</td></tr>").join("") + "</table>";
  document.getElementById("adminRecords").innerHTML = html;

  const log = loadJSON("palmetto.log", []);
  document.getElementById("adminLog").innerHTML = log.length
    ? "<table><tr><th>When</th><th>Backend</th><th>Action</th><th>Detail</th></tr>" +
      log.map(l => "<tr><td>" + new Date(l.ts).toLocaleString() + "</td><td>" + l.backend + "</td><td>" + l.action + "</td><td>" + l.detail + "</td></tr>").join("") + "</table>"
    : "<p style='font-size:13px;'>No Frank activity yet in this browser.</p>";
}

function setBackend(id){
  saveJSON("palmetto.backend", id);
  renderAdmin();
}

/* --------------------------------- Wire up -------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  renderCatalog();
  const panel = document.getElementById("frankPanel");
  document.getElementById("frankFab").onclick = () => {
    panel.classList.add("open");
    if (!frankState.greeted){
      frankState.greeted = true;
      frankSay("Good day, and welcome to Palmetto Premium Cigars. I'm Frank, the receptionist here.\n\nAre you a retailer buying wholesale, or visiting one of our lounges?\n\nFor trade accounts I can check warehouse stock, quote your tier's case and box pricing, track an order, or open a support case if a shipment arrived damaged or wrong. For lounge guests I can help with hours, recommendations, and what's in stock in Miami or Tampa.");
      setChips(MAIN_CHIPS);
    }
  };
  document.getElementById("frankClose").onclick = () => panel.classList.remove("open");
  const input = document.getElementById("frankInput");
  const send = () => { const v = input.value; input.value = ""; handleUser(v); };
  document.getElementById("frankSend").onclick = send;
  input.addEventListener("keydown", e => { if (e.key === "Enter") send(); });

  document.getElementById("adminBtn").onclick = () => { document.getElementById("adminOverlay").classList.add("open"); renderAdmin(); };
  document.getElementById("adminClose").onclick = () => document.getElementById("adminOverlay").classList.remove("open");
  document.getElementById("optSalesforce").onclick = () => setBackend("salesforce");
  document.getElementById("optNetsuite").onclick = () => setBackend("netsuite");
});
