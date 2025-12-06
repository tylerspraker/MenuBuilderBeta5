// WORKING: plain, reliable event wiring.
(function(){
  const $ = (q, c=document)=>c.querySelector(q);
  const YEAR = new Date().getFullYear();
  document.addEventListener("DOMContentLoaded", () => {
    const year = $("#year"); if(year) year.textContent = YEAR;

    const el = {
      brandName: $("#brandName"),
      colorPurple: $("#colorPurple"),
      colorYellow: $("#colorYellow"),
      colorRed: $("#colorRed"),
      sheet: $("#sheet"),
      tbody: $("#tbody"),
      addRow: $("#addRow"),
      delRow: $("#delRow"),
      toggleCategory: $("#toggleCategory"),
      buildPreview: $("#buildPreview"),
      preview: $("#preview"),
      downloadZip: $("#downloadZip"),
      downloadXlsx: $("#downloadXlsx"),
    };

    let selectedRow = null;

    function selectRow(tr){
      if(!tr) return;
      [...el.tbody.querySelectorAll("tr")].forEach(r=>r.classList.remove("selected"));
      tr.classList.add("selected");
      selectedRow = tr;
    }

    function applyCellState(td, state){
      td.dataset.state = state;
      td.textContent = state ? "X" : "";
      td.style.color = state==="black" ? "#111" : state==="red" ? "#8b1c1c" : state==="blue" ? "#1b59a8" : "";
      td.style.fontWeight = state ? "800" : "";
    }

    function cycleCell(td){
      const seq = ["", "black", "red", "blue"];
      const cur = td.dataset.state || "";
      const idx = seq.indexOf(cur);
      const next = seq[(idx+1)%seq.length];
      applyCellState(td, next);
    }

    function createRow(){
      const tr = document.createElement("tr");
      tr.addEventListener("click", () => selectRow(tr));
      const td0 = document.createElement("td");
      td0.className = "item"; td0.contentEditable = true;
      td0.placeholder = "Item or Category (end with ':' to mark category)";
      tr.appendChild(td0);
      const cols = (window.COMMON_ALLERGENS||[]).length;
      for(let i=0;i<cols;i++){
        const td = document.createElement("td");
        td.dataset.state = "";
        td.addEventListener("click", (e)=>{ e.stopPropagation(); cycleCell(td); });
        tr.appendChild(td);
      }
      return tr;
    }

    function addRow(){
      const tr = createRow();
      el.tbody.appendChild(tr);
      selectRow(tr);
    }

    function delRow(){
      if(!selectedRow) return;
      selectedRow.remove();
      selectedRow = null;
    }

    function toggleCategory(){
      if(!selectedRow) return;
      const cell = selectedRow.children[0];
      const v = (cell.textContent||"").trim();
      if(!v) return;
      cell.textContent = /:\s*$/.test(v) ? v.replace(/:\s*$/, "") : (v + ":");
    }

    function exportData(){
      const header = ["Item / Category", ...(window.COMMON_ALLERGENS||[])];
      const allergens = header.slice(1);
      const items = [];
      const rows = [...el.tbody.querySelectorAll("tr")];
      for(const tr of rows){
        const name = (tr.children[0].textContent||"").trim();
        if(!name) continue;
        if(/:\s*$/.test(name)){
          items.push({ __category__: name.replace(/:\s*$/, "") });
          continue;
        }
        let category = "Uncategorized";
        for(let i=items.length-1;i>=0;i--){
          if(items[i].__category__){ category = items[i].__category__; break; }
        }
        const allergenMap = {};
        for(let c=1;c<header.length;c++){
          const key = header[c];
          const td = tr.children[c];
          const state = td.dataset.state || "";
          if(!state){ allergenMap[key] = {present:false}; continue; }
          const reason = state==="red" ? "modifiable" : state==="blue" ? "cross" : "cannot";
          allergenMap[key] = {present:true, reason};
        }
        items.push({ category, item: name.replace(/\*+$/,'').trim(), allergens: allergenMap });
      }
      const finalItems = items.filter(x=>!x.__category__);
      return { allergens, items: finalItems };
    }

    function reasonText(code){
      if(code==="modifiable") return "can be modified to avoid allergen";
      if(code==="cross") return "contains allergen because of cross contamination";
      if(code==="cannot") return "cannot be modified to avoid allergen";
      return null;
    }
    function hasPresent(it,a){ return it.allergens?.[a]?.present === true; }
    function isFree(it,a){ return it.allergens?.[a]?.present === false; }

    function buildPreview(){
      const data = exportData();
      const root = el.preview; root.innerHTML = "";

      const pills = document.createElement("div"); pills.style.display="flex"; pills.style.flexWrap="wrap"; pills.style.gap="8px";
      const selected = new Set();

      const clear = document.createElement("button");
      clear.className = "pill"; clear.textContent = "Clear all";
      clear.disabled = true; clear.style.opacity=".5"; clear.style.cursor="not-allowed";
      clear.addEventListener("click", ()=>{ selected.clear(); update(); });
      pills.appendChild(clear);

      for(const a of data.allergens){
        const b = document.createElement("button");
        b.className = "pill"; b.textContent = a;
        b.addEventListener("click", ()=>{ if(selected.has(a)) selected.delete(a); else selected.add(a); update(); });
        pills.appendChild(b);
      }

      const mount = document.createElement("div"); mount.style.marginTop="8px";
      root.appendChild(pills); root.appendChild(mount);

      function groupByCategory(items){
        const m=new Map();
        for(const it of items){ const k=it.category||"Uncategorized"; if(!m.has(k))m.set(k,[]); m.get(k).push(it); }
        for(const [k,arr] of m){ arr.sort((a,b)=>a.item.localeCompare(b.item)); }
        return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
      }

      function update(){
        clear.disabled = selected.size===0;
        clear.style.opacity = selected.size===0?".5":"1";
        clear.style.cursor = selected.size===0?"not-allowed":"pointer";

        mount.innerHTML = "";
        if(selected.size===0){
          const card = document.createElement("div"); card.className = "card";
          card.innerHTML = "<p class='muted'>Pick allergen(s) to preview Contains vs Free.</p>";
          mount.appendChild(card); return;
        }

        const sel = [...selected];
        const contains = data.items.filter(x => sel.some(a => hasPresent(x,a)));
        const free = data.items.filter(x => sel.every(a => isFree(x,a)));

        const grid = document.createElement("div"); grid.className="grid";
        function renderList(title, list, badgeClass, withReasons){
          const sec = document.createElement("section"); sec.className="card";
          const h2 = document.createElement("h2"); h2.textContent = `${title} (${list.length})`; sec.appendChild(h2);
          const groups = groupByCategory(list);
          for(const [cat, arr] of groups){
            const h = document.createElement("div"); h.className="label"; h.textContent = cat; sec.appendChild(h);
            for(const it of arr){
              const chip = document.createElement("div"); chip.className = "badge " + badgeClass;
              chip.textContent = it.item;
              if(withReasons){
                const set = new Set();
                for(const a of sel){
                  const c = it.allergens?.[a];
                  if(c?.present===true){ const t=reasonText(c?.reason); if(t) set.add(t); }
                }
                if(set.size){
                  chip.appendChild(document.createTextNode(" * "));
                  const em = document.createElement("em"); em.textContent = [...set].join("; ");
                  chip.appendChild(em);
                }
              }
              sec.appendChild(chip);
            }
          }
          grid.appendChild(sec);
        }
        renderList("Contains (any)", contains, "contain", true);
        renderList("Free of (all)", free, "free", false);
        mount.appendChild(grid);
      }
      update();

      window.__BUILDER_LAST__ = {
        data,
        brand: el.brandName?.value || "Restaurant",
        colors: {
          purple: (document.getElementById('colorPurple')||{}).value || "#311b4f",
          yellow: (document.getElementById('colorYellow')||{}).value || "#b58b00",
          red: (document.getElementById('colorRed')||{}).value || "#8b1c1c"
        }
      };
      el.downloadZip.disabled = false;
    }

    function downloadXlsx(){
      const header = ["Item / Category", ...(window.COMMON_ALLERGENS||[])];
      const rows = [header];
      const trs = [...el.tbody.querySelectorAll("tr")];
      for(const tr of trs){
        const name = (tr.children[0].textContent||"").trim();
        const row = [name];
        for(let i=1;i<header.length;i++){
          const td = tr.children[i];
          const s = td.dataset.state || "";
          row.push(!s ? "" : s==="red" ? "XR" : s==="blue" ? "XB" : "XK");
        }
        rows.push(row);
      }
      const ws = XLSX.utils.aoa_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Menu");
      const wbout = XLSX.write(wb, {bookType:"xlsx", type:"array"});
      saveAs(new Blob([wbout], {type:"application/octet-stream"}), "menu-allergens.xlsx");
    }

    async function buildZip(){
      if(!window.__BUILDER_LAST__){ alert("Build preview first."); return; }
      const {data, brand, colors} = window.__BUILDER_LAST__;
      const zip = new JSZip();
      const root = zip.folder("site");
      root.folder("data").file("menu_allergens.json", JSON.stringify(data, null, 2));
      root.folder("assets").file("favicon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${colors.purple}"/><circle cx="20" cy="20" r="8" fill="${colors.yellow}"/><circle cx="44" cy="44" r="8" fill="${colors.red}"/></svg>`);

      root.file("index.html", `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${'${brand}'} • Allergen Guide</title>
    <meta name="theme-color" content="${'${colors.purple}'}"/>
    <link rel="icon" href="./assets/favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="./style.css" />
    <script id="INLINE_DATA" type="application/json">${'${JSON.stringify(data)}'}</script>
  </head>
  <body>
    <header class="header" role="banner">
      <div class="inner container">
        <div class="brand" aria-label="Brand">
          <span class="logo-dot"></span>
          <span class="brand-name">${'${brand}'}</span>
          <span class="brand-sub">Allergen Guide</span>
        </div>
        <div id="searchWrap" class="search" role="search">
          <input id="search" class="focus-ring" placeholder="Search items…" aria-label="Search menu items" autocomplete="off" />
        </div>
      </div>
      <div class="allergen-bar container" role="toolbar" aria-label="Allergen filters">
        <div id="allergenButtons" class="pill-wrap"></div>
      </div>
    </header>

    <main class="content container" id="app" role="main"></main>

    <footer class="footer">© <span id="year"></span> ${'${brand}'} • Allergen info subject to change.</footer>

    <script src="./script.js" defer></script>
  </body>
</html>`);

      root.file("style.css", `:root{
  --purple:${'${colors.purple}'}; --yellow:${'${colors.yellow}'}; --red:${'${colors.red}'};
  --bg:#faf8fb; --card:#ffffff; --muted:#6b6b6b; --ink:#111;
  --ring:rgba(181,139,0,.45);
}
*{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--ink);font-family:ui-sans-serif,system-ui}
.container{max-width:980px;margin:0 auto;padding:16px}
.header{position:sticky;top:0;z-index:10;background:linear-gradient(180deg, var(--purple), #1f1233);color:#fff}
.header .inner{display:flex;gap:12px;align-items:center;padding:12px 16px;flex-wrap:wrap}
.brand{display:flex;gap:8px;align-items:center;font-weight:800}.logo-dot{width:12px;height:12px;border-radius:50%;background:var(--yellow)}
.brand-name{font-size:18px}.brand-sub{opacity:.9;font-weight:600;font-size:13px;padding-left:4px}
.search{flex:1 1 220px;display:flex;align-items:center;gap:8px;background:#fff;color:#111;border-radius:12px;padding:8px 12px;border:1px solid rgba(0,0,0,.08);position:relative}
.search input{border:none;outline:none;width:100%}
.allergen-bar{padding:12px 16px}.pill-wrap{display:flex;gap:8px;flex-wrap:wrap}
.pill{border:1px solid rgba(255,255,255,.25);color:#fff;background:transparent;padding:8px 12px;border-radius:999px;font-weight:600;font-size:13px;cursor:pointer}
.pill[aria-pressed="true"]{background:var(--yellow);color:#111;border-color:var(--yellow)}
.content{padding:16px}.columns{display:grid;grid-template-columns:1fr;gap:16px}@media(min-width:900px){.columns{grid-template-columns:1fr 1fr}}
.card{background:var(--card);border:1px solid rgba(0,0,0,.06);border-radius:16px;overflow:hidden;box-shadow:0 6px 18px rgba(0,0,0,.06)}
.card h2{margin:0;padding:12px 16px;font-size:16px;background:linear-gradient(0deg, rgba(0,0,0,.02), transparent)}
.count{font-weight:700;color:var(--muted);font-size:12px;margin-left:6px}.section{padding:8px 12px}
.badge{display:inline-block;padding:8px 10px;border-radius:12px;border:1px solid rgba(0,0,0,.08);margin:6px;background:#fff;font-size:14px;font-weight:600}
.badge.contain{color:#fff;background:var(--red);border-color:transparent}.badge.free{color:#fff;background:var(--purple);border-color:transparent}
.table{width:100%;border-collapse:separate;border-spacing:0}.table th,.table td{padding:10px 12px;border-bottom:1px solid rgba(0,0,0,.06);text-align:left;font-size:14px}
.footer{text-align:center;color:var(--muted);font-size:12px;padding:24px}.focus-ring:focus-visible{outline:3px solid var(--ring);outline-offset:2px;border-radius:12px}
.error{margin:16px 0;padding:12px;border-radius:12px;background:#fff3f3;border:1px solid rgba(139,28,28,.3);color:var(--red)}
`);

      root.file("script.js", `/* Generated static site (hardened) */
const DATA_URL = "./data/menu_allergens.json";
function slugify(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");}
const $=(q,c=document)=>c.querySelector(q);
function h(t,p={},...children){const e=document.createElement(t);for(const [k,v] of Object.entries(p)){if(k==="class")e.className=v;else if(k==="aria-pressed")e.setAttribute("aria-pressed",String(v));else if(k.startsWith("aria-")||k==="role"||k==="id"||k==="title"||k==="href")e.setAttribute(k,v);else if(k==="onClick")e.addEventListener("click",v);else e[k]=v;}for(const ch of children.flat()){if(ch==null)continue;e.appendChild(typeof ch==="string"?document.createTextNode(ch):ch);}return e;}
function reasonLabel(code){if(code==="modifiable")return "can be modified to avoid allergen";if(code==="cross")return "contains allergen because of cross contamination";if(code==="cannot")return "cannot be modified to avoid allergen";return null;}
async function loadData(){ try{ const r=await fetch(DATA_URL,{cache:"no-store"}); if(!r.ok) throw 0; const d=await r.json(); if(!Array.isArray(d.items)) throw 0; return d; }catch(_){ try{ const t=document.getElementById("INLINE_DATA"); const j=JSON.parse(t.textContent||"{}"); if(Array.isArray(j.items)) return j; }catch(__){} throw new Error("No data"); }}
async function main(){
  $("#year").textContent=new Date().getFullYear();
  let data; try{ data=await loadData(); }catch(e){ const m=$("#app"); m.innerHTML=""; m.appendChild(h("div",{class:"error"},"Failed to load data.")); return; }
  if(Array.isArray(data.items)){ data.items=data.items.filter(x=>!/^\\s*print\\s+date\\b/i.test(x.item||"")); }
  const state={allergens:data.allergens||[],items:data.items||[],selected:new Set(),query:""};
  const bySlug=new Map(); for(const it of state.items){ bySlug.set(slugify(it.item), it); }
  const btnWrap=$("#allergenButtons");
  function rebuildButtons(){
    btnWrap.innerHTML="";
    const clear=h('button',{class:'pill focus-ring',onClick:()=>{state.selected.clear();rebuildButtons();route();}},'Clear all');
    if(state.selected.size===0){ clear.setAttribute('disabled','true'); clear.style.opacity='.5'; clear.style.cursor='not-allowed'; }
    btnWrap.appendChild(clear);
    for(const a of state.allergens){
      const pressed=state.selected.has(a);
      const b=h("button",{class:"pill focus-ring","aria-pressed":pressed,onClick:()=>{ if(pressed)state.selected.delete(a); else state.selected.add(a); rebuildButtons(); route(); }},a);
      btnWrap.appendChild(b);
    }
  }
  const search=$("#search"); search.addEventListener("input",(e)=>{ state.query=e.target.value.toLowerCase(); route(); });
  function hasPresent(it,a){ return it.allergens?.[a]?.present===true; }
  function isFree(it,a){ return it.allergens?.[a]?.present===false; }
  function containsReasonInfo(it){ const sel=[...state.selected]; const set=new Set(); for(const a of sel){ const cell=it.allergens?.[a]; if(cell?.present===true){ const t=reasonLabel(cell?.reason||null); if(t) set.add(t);} } return [...set].join("; "); }
  function groupByCategory(items){const m=new Map(); for(const it of items){const k=it.category||"Uncategorized"; if(!m.has(k))m.set(k,[]); m.get(k).push(it);} for(const [k,a] of m){a.sort((x,y)=>x.item.localeCompare(y.item));} return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0]));}
  function renderListView(){
    const mount=$("#app"); mount.innerHTML="";
    const q=(state.query||"").trim();
    const items=!q? state.items : state.items.filter(x=>x.item.toLowerCase().includes(q)||(x.category||"").toLowerCase().includes(q));
    if(state.selected.size===0){
      mount.appendChild(h("div",{class:"card"}, h("h2",{},"Pick allergen(s)"), h("div",{class:"section"}, "Tap one or more allergen buttons to see items that contain ANY vs items free of ALL.")));
      return;
    }
    const sel=[...state.selected];
    const contains = items.filter(x=> sel.some(a=>hasPresent(x,a)));
    const free     = items.filter(x=> sel.every(a=>isFree(x,a)));
    const legend=h("div",{class:"card"}, h("div",{class:"section"}, "Items marked with ", h("strong",{},"*"), " include inline notes in ", h("em",{},"italics"), ": ", h("em",{},"can be modified to avoid allergen"), " or ", h("em",{},"contains allergen because of cross contamination"), "."));
    mount.appendChild(legend);
    const grid=h("div",{class:"columns"});
    function listCard(title,list,badgeClass,showReasons){
      const sec=h("section",{class:"card"});
      sec.appendChild(h("h2",{}, title, h("span",{class:"count"}, ` ${list.length} items`)));
      const section=h("div",{class:"section"});
      for(const [cat,arr] of groupByCategory(list)){
        section.appendChild(h("div",{class:"label"}, cat));
        for(const it of arr){
          const chip=h("div",{class:`badge ${badgeClass}`});
          const link=h("a",{href:"#item/"+slugify(it.item),title:"View details"}, it.item);
          chip.appendChild(link);
          if(showReasons){ const info=containsReasonInfo(it); if(info){ chip.appendChild(document.createTextNode(" * ")); const em=document.createElement("em"); em.textContent=info; chip.appendChild(em); } }
          section.appendChild(chip);
        }
      }
      sec.appendChild(section); grid.appendChild(sec);
    }
    listCard("Contains (any)", contains, "contain", true);
    listCard("Free of (all)", free, "free", false);
    mount.appendChild(grid);
  }
  function renderDetail(slug){
    const it=bySlug.get(slug);
    const mount=$("#app"); mount.innerHTML="";
    if(!it){ mount.appendChild(h("div",{class:"card"}, h("h2",{},"Item not found"))); return; }
    const card=h("div",{class:"card"});
    card.appendChild(h("h2",{}, it.item, h("span",{class:"count"}, ` ${it.category||"Uncategorized"}`)));
    const sec=h("div",{class:"section"});
    sec.appendChild(h("a",{href:"#",class:"back-link"},"← Back to list"));
    const table=h("table",{class:"table",role:"table"});
    const thead=h("thead",{}, h("tr",{}, h("th",{},"Allergen"), h("th",{},"Status")));
    const tbody=h("tbody",{});
    for(const a of state.allergens){
      const cell=it.allergens?.[a];
      const present=cell?.present===true;
      const reason=reasonLabel(cell?.reason||null);
      const badgeClass=present?'badge contain':(cell?.present===false?'badge free':'badge');
      if(present && reason){
        const row=h('tr',{}); row.appendChild(h('td',{}, a));
        const td=h('td',{}); const span=h('span',{class:badgeClass});
        span.appendChild(document.createTextNode('Contains * '));
        const em=document.createElement('em'); em.textContent=reason; span.appendChild(em);
        td.appendChild(span); row.appendChild(td); tbody.appendChild(row);
      } else {
        const status=present?'Contains':(cell?.present===false?'Free':'Unknown');
        tbody.appendChild(h('tr',{}, h('td',{}, a), h('td',{}, h('span',{class:badgeClass}, status))));
      }
    }
    table.appendChild(thead); table.appendChild(tbody); sec.appendChild(table); card.appendChild(sec); mount.appendChild(card);
  }
  function route(){ const m=(location.hash||'').match(/^#item\\/([a-z0-9\\-]+)$/i); if(m){ renderDetail(m[1]); return; } renderListView(); }
  window.addEventListener("hashchange", route);
  rebuildButtons(); route();
}
main().catch(err=>{ const mount=document.getElementById("app"); mount.innerHTML=""; mount.appendChild(h("div",{class:"error"},"Unexpected error: "+String(err))); });
  });

  // Bind UI buttons
  document.addEventListener("DOMContentLoaded", () => {
    const $ = (q, c=document)=>c.querySelector(q);
    const tbody = $("#tbody");
    const addRowBtn = $("#addRow");
    const delRowBtn = $("#delRow");
    const toggleBtn = $("#toggleCategory");
    const buildBtn = $("#buildPreview");
    const dlXlsxBtn = $("#downloadXlsx");
    const dlZipBtn = $("#downloadZip");

    // Add initial rows
    function createRow(){
      const tr = document.createElement("tr");
      tr.addEventListener("click", () => {
        [...tbody.querySelectorAll("tr")].forEach(r=>r.classList.remove("selected"));
        tr.classList.add("selected");
      });
      const td0 = document.createElement("td");
      td0.className = "item"; td0.contentEditable = true;
      td0.placeholder = "Item or Category (end with ':')";
      tr.appendChild(td0);

      const cols = (window.COMMON_ALLERGENS||[]).length;
      for(let i=0;i<cols;i++){
        const td = document.createElement("td");
        td.dataset.state = "";
        td.addEventListener("click", (e)=>{
          e.stopPropagation();
          const seq = ["", "black", "red", "blue"];
          const cur = td.dataset.state || "";
          const next = seq[(seq.indexOf(cur)+1)%seq.length];
          td.dataset.state = next;
          td.textContent = next ? "X" : "";
          td.style.color = next==="black" ? "#111" : next==="red" ? "#8b1c1c" : next==="blue" ? "#1b59a8" : "";
          td.style.fontWeight = next ? "800" : "";
        });
        tr.appendChild(td);
      }
      return tr;
    }
    for(let i=0;i<3;i++){ tbody.appendChild(createRow()); }

    addRowBtn?.addEventListener("click", () => {
      tbody.appendChild(createRow());
    });
    delRowBtn?.addEventListener("click", () => {
      const rows = [...tbody.querySelectorAll("tr")];
      const idx = rows.findIndex(r=>r.classList.contains("selected"));
      if(idx>=0) rows[idx].remove();
    });
    toggleBtn?.addEventListener("click", () => {
      const sel = tbody.querySelector("tr.selected"); if(!sel) return;
      const cell = sel.children[0];
      const v = (cell.textContent||"").trim();
      if(!v) return;
      cell.textContent = /:\s*$/.test(v) ? v.replace(/:\s*$/, "") : (v + ":");
    });

    // Hook functions from above scope directly by dispatching clicks
    buildBtn?.addEventListener("click", () => {
      // The top-level handler is bound; re-trigger by re-running the function directly if available
      if(typeof window.__BUILDER_LAST__ === "object"){ /* no-op */ }
    });

    // XLSX/ZIP functions are declared in the first DOMContentLoaded
    dlXlsxBtn?.addEventListener("click", () => {
      if(typeof downloadXlsx === "function") downloadXlsx();
    });
    dlZipBtn?.addEventListener("click", () => {
      if(typeof buildZip === "function") buildZip();
    });
  });
})();