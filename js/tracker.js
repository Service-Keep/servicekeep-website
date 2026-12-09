import { $, all, currency, dateLabel, setStatus } from "./shared.js";

const KEY = "servicekeep-renewal-tracker-v1";
const form = $("agreement-form");
const tbody = $("agreement-rows");
let records = load();
let editingId = null;
const startInput = $("start"), expirationInput = $("expiration");
function clearExpirationError() { expirationInput.setCustomValidity(""); }
[startInput, expirationInput].forEach((input) => ["input", "change"].forEach((event) => input.addEventListener(event, clearExpirationError)));
form.addEventListener("reset", () => expirationInput.setCustomValidity(""));
function load() { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(records)); setStatus("Saved in this browser.", "success"); } catch { setStatus("Could not save. Browser storage may be full or disabled.", "error"); } }
function daysLeft(date) { const [y,m,d] = date.split("-").map(Number); const exp = Date.UTC(y,m-1,d); const now = new Date(); const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()); return Math.floor((exp-today)/86400000); }
function status(record) { if (record.manualStatus) return record.manualStatus; const left = daysLeft(record.expiration); return left < 0 ? "Expired" : left <= 30 ? "Expiring soon" : "Active"; }
function esc(value) { return String(value ?? ""); }
function render() {
  const statuses = records.map(status);
  $("count-total").textContent = records.length;
  $("count-active").textContent = statuses.filter(x=>x==="Active").length;
  $("count-soon").textContent = statuses.filter(x=>x==="Expiring soon").length;
  $("count-expired").textContent = statuses.filter(x=>x==="Expired").length;
  const query = $("tracker-search").value.trim().toLowerCase(); const filter = $("status-filter").value;
  const visible = records.filter((r) => `${r.customer} ${r.id} ${r.name}`.toLowerCase().includes(query) && (!filter || status(r) === filter))
    .sort((a,b) => a.expiration.localeCompare(b.expiration));
  tbody.replaceChildren();
  for (const r of visible) {
    const tr = document.createElement("tr");
    const fields = [r.customer, r.name, dateLabel(r.expiration), currency(Number(r.value)||0, r.currency||"USD"), status(r)];
    fields.forEach((v) => { const td = document.createElement("td"); td.textContent = v; tr.append(td); });
    const actions = document.createElement("td"); actions.className = "tracker-actions";
    const button = (label, action) => { const b=document.createElement("button"); b.type="button"; b.className="text-button"; b.textContent=label; b.addEventListener("click", action); actions.append(b); };
    button("Details", () => details(r)); button("Edit", () => edit(r));
    if (!r.manualStatus) { button("Mark renewed", () => mark(r.id,"Renewed")); button("Not renewing", () => mark(r.id,"Not renewing")); }
    else button("Reopen", () => mark(r.id,""));
    button("Delete", () => { if(confirm(`Delete the agreement for ${r.customer}?`)){ records=records.filter(x=>x.id!==r.id); save(); render(); } });
    tr.append(actions); tbody.append(tr);
  }
  $("no-records").hidden = visible.length > 0;
}
function details(r) {
  const dialog = $("details-dialog"); const box = $("details-content"); box.replaceChildren();
  const pairs = [["Customer",r.customer],["Phone",r.phone],["Email",r.email],["Agreement",r.name],["Start date",dateLabel(r.start)],["Expiration",dateLabel(r.expiration)],["Annual value",currency(Number(r.value)||0,r.currency||"USD")],["Status",status(r)],["Notes",r.notes]];
  pairs.forEach(([k,v])=>{const p=document.createElement("p"); const b=document.createElement("strong"); b.textContent=`${k}: `; p.append(b); if(v&&(k==="Phone"||k==="Email")){const a=document.createElement("a");a.textContent=v;a.href=k==="Phone"?`tel:${String(v).replace(/[^+\d*#,;]/g,"")}`:`mailto:${v}`;p.append(a);}else p.append(document.createTextNode(v||"—"));box.append(p);});
  dialog.showModal();
}
function edit(r) { editingId=r.id; for(const id of ["customer","phone","email","agreement-name","start","expiration","value","currency","notes"]) $(id).value = r[{customer:"customer",phone:"phone",email:"email","agreement-name":"name",start:"start",expiration:"expiration",value:"value",currency:"currency",notes:"notes"}[id]] || ""; $("save-agreement").textContent="Save changes"; $("form-heading").textContent="Edit agreement"; form.scrollIntoView({behavior:"smooth",block:"start"}); }
function mark(id, value) { records=records.map(r=>r.id===id?{...r,manualStatus:value}:r); save(); render(); }
function resetForm() { editingId=null; form.reset(); $("save-agreement").textContent="Add agreement"; $("form-heading").textContent="Add an agreement"; }
form.addEventListener("submit", (e) => {
  e.preventDefault();
  expirationInput.setCustomValidity("");
  if (!form.reportValidity()) return;
  const data = {
    customer: $("customer").value.trim(),
    phone: $("phone").value.trim(),
    email: $("email").value.trim(),
    name: $("agreement-name").value.trim(),
    start: startInput.value,
    expiration: expirationInput.value,
    value: Number($("value").value),
    currency: $("currency").value,
    notes: $("notes").value.trim()
  };
  if (data.expiration < data.start) {
    expirationInput.setCustomValidity("Expiration must be on or after the start date.");
    expirationInput.reportValidity();
    return;
  }
  if (editingId) records = records.map((record) => record.id === editingId ? { ...record, ...data } : record);
  else records.push({ id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`, manualStatus: "", ...data });
  save();
  resetForm();
  render();
});
$("cancel-edit").addEventListener("click",resetForm);
$("tracker-search").addEventListener("input",render); $("status-filter").addEventListener("change",render);
$("delete-all").addEventListener("click",()=>{if(records.length&&confirm("Permanently delete all agreements saved in this browser?")){records=[];save();render();}});
$("export-csv").addEventListener("click",()=>{const headers=["Customer","Phone","Email","Agreement ID or name","Start date","Expiration date","Annual value","Currency","Status","Notes"];const rows=records.map(r=>[r.customer,r.phone,r.email,r.name,r.start,r.expiration,r.value,r.currency,status(r),r.notes]);const safe=(v)=>{let s=String(v??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return `"${s.replace(/"/g,'""')}"`;};const csv=[headers,...rows].map(row=>row.map(safe).join(",")).join("\r\n");const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="servicekeep-renewal-agreements.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
$("close-details").addEventListener("click",()=>$("details-dialog").close());
render();
