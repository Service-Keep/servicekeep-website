import { $, all, currency, dateLabel, setStatus } from "./shared.js";

const form=$("agreement-generator-form"), preview=$("agreement-preview");
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function v(id){return $(id).value.trim();}
function list(text){return text.split(/\n|;/).map(x=>x.trim()).filter(Boolean);}
const startDateInput=$("start-date"), endDateInput=$("end-date");
function clearDateError(){endDateInput.setCustomValidity("");}
[startDateInput,endDateInput].forEach(input=>["input","change"].forEach(event=>input.addEventListener(event,clearDateError)));
function generate(){
  endDateInput.setCustomValidity("");
  if(!form.reportValidity())return;
  if(endDateInput.value < startDateInput.value){ endDateInput.setCustomValidity("End date must be on or after the start date."); endDateInput.reportValidity(); return; }
  const businessName=v("business-name"), businessAddress=v("business-address");
  const businessPhone=v("business-phone"), businessEmail=v("business-email");
  const customerPhone=v("customer-phone"), customerEmail=v("customer-email");
  const contactLinks=[businessPhone?`<a href="tel:${escapeHtml(businessPhone.replace(/[^+\d*#,;]/g,""))}">${escapeHtml(businessPhone)}</a>`:"",businessEmail?`<a href="mailto:${escapeHtml(businessEmail)}">${escapeHtml(businessEmail)}</a>`:""].filter(Boolean).join(" · ");
  const customerContactLinks=[customerPhone?`<a href="tel:${escapeHtml(customerPhone.replace(/[^+\d*#,;]/g,""))}">${escapeHtml(customerPhone)}</a>`:"",customerEmail?`<a href="mailto:${escapeHtml(customerEmail)}">${escapeHtml(customerEmail)}</a>`:""].filter(Boolean).join(" · ");
  const business=[businessName,businessAddress].filter(Boolean);
  const customer=[v("customer-name"),v("service-address")].filter(Boolean);
  const equipment=[v("equipment-type"),v("brand")?`Brand: ${v("brand")}`:"",v("model")?`Model: ${v("model")}`:"",`${v("units")} unit(s)`].filter(Boolean).join(" · ");
  const included=list(v("included")), excluded=list(v("excluded"));
  const bullets=(arr,empty)=>arr.length?`<ul>${arr.map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul>`:`<p>${empty}</p>`;
  preview.innerHTML=`<header class="agreement-doc-header"><p class="eyebrow">Maintenance service agreement</p><h1>${escapeHtml(businessName)}</h1>${businessAddress?`<p>${escapeHtml(businessAddress)}</p>`:""}${contactLinks?`<p>${contactLinks}</p>`:""}</header>
  <section><h2>Parties</h2><p><strong>Service provider</strong><br>${business.map(escapeHtml).join("<br>")}${contactLinks?`<br>${contactLinks}`:""}</p><p><strong>Customer</strong><br>${customer.map(escapeHtml).join("<br>")}${customerContactLinks?`<br>${customerContactLinks}`:""}</p></section>
  <section><h2>Covered equipment</h2><p>${escapeHtml(equipment)}</p></section>
  <section><h2>Agreement term</h2><p>From ${escapeHtml(dateLabel(v("start-date")))} through ${escapeHtml(dateLabel(v("end-date")))}.</p><p>Scheduled maintenance visits: ${escapeHtml(v("visits"))} per agreement term.</p></section>
  <section><h2>Included services</h2>${bullets(included,"No included services were specified.")}</section>
  <section><h2>Excluded services</h2>${bullets(excluded,"No excluded services were specified.")}</section>
  <section><h2>Payment and pricing</h2><p>Agreement price: <strong>${escapeHtml(currency(Number(v("annual-price")),v("currency")))}</strong> per year. Payment frequency: ${escapeHtml($("frequency").selectedOptions[0].textContent)}.</p></section>
  <section><h2>Renewal conditions</h2><p>${escapeHtml(v("renewal-terms"))}</p></section>
  <section><h2>Cancellation terms</h2><p>${escapeHtml(v("cancellation-terms"))}</p></section>
  <section><h2>Additional terms</h2><p>${escapeHtml(v("additional-terms")).replace(/\n/g,"<br>")||"No additional terms."}</p></section>
  <p class="agreement-disclaimer"><strong>Template notice:</strong> This customizable business template is provided for convenience and is not legal advice. Review it for applicable legal requirements and adapt it to your business before use.</p>
  <div class="signature-grid"><div><span>Customer signature</span><i></i><small>Printed name: ____________________ &nbsp; Date: __________</small></div><div><span>Service provider signature</span><i></i><small>Printed name: ____________________ &nbsp; Date: __________</small></div></div>`;
  preview.hidden=false; $("print-agreement").disabled=false; setStatus("Agreement preview generated. Review all terms before printing.","success");
}
form.addEventListener("submit",e=>{e.preventDefault();generate();});
$("print-agreement").addEventListener("click",()=>window.print());
$("new-agreement").addEventListener("click",()=>{form.reset();preview.hidden=true;preview.replaceChildren();$("print-agreement").disabled=true;setStatus("Ready for a new agreement.");window.scrollTo({top:0,behavior:"smooth"});});
