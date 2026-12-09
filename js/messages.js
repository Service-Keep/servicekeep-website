import { $, all, dateLabel, copyText, setStatus, bindReset } from "./shared.js";

const page = document.body.dataset.page;
const form = $("message-form");
const output = $("message-output");
let version = 0;
function val(id) { return $(id)?.value.trim() || ""; }
function available(items) { return items.filter(Boolean); }
function choose(items) { return items[version % items.length]; }
function daysUntil(value) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(year, month - 1, day) - today) / 86400000);
}
function renewalTiming(date, days) {
  if (!date) return "The agreement renewal date has not been entered. Confirm it before sending this reminder.";
  if (days < 0) return `The agreement expired ${Math.abs(days)} days ago, on ${date}. Please contact us to discuss renewing.`;
  if (days === 0) return `Your maintenance agreement is due to renew today, ${date}.`;
  if (days === 1) return `Your maintenance agreement is due to renew tomorrow, ${date}.`;
  return `Your maintenance agreement is due to renew in ${days} days, on ${date}.`;
}
function makeRenewal() {
  const name = val("customer") || "there", business = val("business") || "our team";
  const expiry = val("expiry"), date = dateLabel(expiry), days = daysUntil(expiry), price = val("agreement-price"), offer = val("offer");
  const type = val("message-type"), tone = val("tone"), contact = val("contact"), isSms = val("format") === "sms";
  const greeting = tone === "friendly" ? `Hi ${name}!` : `Hello ${name},`;
  const dated = !date ? "The agreement renewal date has not been entered. Confirm it before sending this reminder." : days < 0 ? `Your maintenance agreement expired ${Math.abs(days)} days ago, on ${date}.` : days === 0 ? `Your maintenance agreement is due for renewal today, ${date}.` : `Your maintenance agreement is scheduled to renew in ${days} days, on ${date}.`;
  const reminder = renewalTiming(date, days);
  const phrases = {
    upcoming: date ? [dated, dated] : ["A quick note to let you know that your maintenance agreement is coming up for renewal.", "Your maintenance agreement is approaching its renewal date."],
    "30day": [reminder, reminder],
    "7day": [reminder, reminder],
    expiration: [dated, dated],
    confirmation: ["This is to confirm your maintenance agreement renewal.", "Your maintenance agreement renewal is confirmed."],
    followup: ["I’m following up on the maintenance agreement renewal information we shared.", "Just checking in about the renewal details we sent."]
  };
  const opening = choose(phrases[type] || [dated]);
  const facts = available([price ? `Annual price: ${price}.` : "", offer ? `Renewal details: ${offer}.` : ""]);
  const close = type === "confirmation" ? "Please contact us if you have any questions." : tone === "friendly" ? "We’d be glad to help with the next term. Reply or get in touch when you’re ready." : tone === "concise" ? "Reply or contact us to discuss renewal." : "Please reply or contact us if you would like to discuss renewing your agreement.";
  const body = [opening, ["confirmation", "followup"].includes(type) && date ? `The agreement's recorded renewal date is ${date}.` : "", ...facts, close].filter(Boolean);
  if (isSms) return `${greeting} ${body.join(" ")} ${contact ? `Contact us: ${contact}.` : ""} — ${business}`.trim();
  return `${type === "confirmation" ? "Subject: Maintenance agreement renewal confirmed" : "Subject: Maintenance agreement renewal"}\n\n${greeting}\n\n${body.join("\n\n")}\n\n${tone === "friendly" ? "Thanks for choosing us," : "Regards,"}\n${business}${contact ? `\n${contact}` : ""}`;
}
function makeFollowup() {
  const name = val("customer") || "there", business = val("business") || "our team";
  const equipment = val("equipment"), repair = val("repair"), serviceDate = dateLabel(val("service-date"));
  const tech = val("technician"), warranty = val("warranty"), maintenance = dateLabel(val("maintenance-date"));
  const type = val("message-type"), tone = val("tone"), contact = val("contact"), sms = val("format") === "sms";
  const hello = tone === "friendly" ? `Hi ${name}!` : `Hello ${name},`;
  const detail = available([repair ? `Repair completed: ${repair}.` : "", equipment ? `Equipment: ${equipment}.` : "", serviceDate ? `Service date: ${serviceDate}.` : ""]);
  const notes = available([warranty ? `Warranty information: ${warranty}.` : "", maintenance ? `Recommended maintenance date: ${maintenance}.` : ""]);
  const variants = {
    repair: ["We’re following up after your recent repair.", "We wanted to check in following your repair visit."],
    satisfaction: ["We’d like to check how your system is working after our visit.", "How has your system been working since our visit?"],
    maintenance: ["Here is the maintenance recommendation from your recent service.", "We’re sharing the maintenance recommendation from your service visit."],
    review: ["Thank you for choosing us for your recent service. If you have a moment, we’d appreciate hearing about your experience.", "Thank you for having us out. We’d value your feedback about the service."],
    warranty: warranty ? ["Here is the warranty information provided for your repair.", "This message shares the warranty information you provided for the repair."] : ["We’re following up about your repair.", "We wanted to check in about your repair."]
  };
  const opening = choose(variants[type] || variants.repair);
  const closing = type === "satisfaction" ? "Please let us know how everything is working." : type === "review" ? "If you choose to leave a review, thank you for sharing your experience." : "Please contact us if you have any questions.";
  const pieces = [opening, ...detail, ...notes, closing];
  if (sms) return `${hello} ${pieces.join(" ")} ${contact ? `Contact us: ${contact}.` : ""} — ${business}${tech ? ` (${tech})` : ""}`.trim();
  return `Subject: ${type === "review" ? "Thank you for choosing us" : "Following up on your HVAC service"}\n\n${hello}\n\n${pieces.join("\n\n")}\n\n${tone === "friendly" ? "Thanks again," : "Regards,"}\n${business}${tech ? `\n${tech}` : ""}${contact ? `\n${contact}` : ""}`;
}
function generate() {
  version += 1;
  output.value = page === "followup" ? makeFollowup() : makeRenewal();
  setStatus("Message generated. Review and edit it before sending.", "success");
}
form.addEventListener("submit", (e) => { e.preventDefault(); generate(); });
all("#message-form input, #message-form select").forEach((el) => el.addEventListener("input", generate));
all("#message-form select").forEach((el) => el.addEventListener("change", generate));
$("generate-again").addEventListener("click", generate);
$("copy-message").addEventListener("click", () => copyText(output.value));
bindReset("message-form", generate);
generate();
