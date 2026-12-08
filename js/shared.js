export const $ = (id) => document.getElementById(id);
export const all = (selector, root = document) => [...root.querySelectorAll(selector)];

export function readNumber(id, { required = true, min = 0, max = 1_000_000_000_000 } = {}) {
  const input = $(id);
  const raw = input.value.trim();
  input.setCustomValidity("");
  if (raw === "") {
    if (!required) return null;
    input.setCustomValidity("Enter a value.");
    return NaN;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    input.setCustomValidity(`Enter a value from ${min} to ${max === Infinity ? "a valid number" : max}.`);
    return NaN;
  }
  return value;
}

export function currency(value, code = $("cur")?.value || "USD") {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: code, maximumFractionDigits: 2 }).format(value);
}

export function dateLabel(value) {
  if (!value) return "";
  const [y, m, d] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function showError(message) {
  const box = $("form-error");
  if (box) { box.textContent = message; box.hidden = !message; }
}

export function setStatus(message, kind = "") {
  const box = $("tool-status");
  if (box) { box.textContent = message; box.className = `tool-status ${kind}`.trim(); }
}

export function connectCurrency(onChange) {
  $("cur")?.addEventListener("change", onChange);
}

export function copyText(text, statusId = "tool-status") {
  const status = $(statusId);
  const fallback = () => {
    const area = document.createElement("textarea"); area.value = text; area.style.position = "fixed"; area.style.opacity = "0";
    document.body.append(area); area.select(); const ok = document.execCommand("copy"); area.remove(); return ok;
  };
  const result = navigator.clipboard?.writeText
    ? navigator.clipboard.writeText(text).then(() => true).catch(() => fallback())
    : Promise.resolve(fallback());
  return result.then((ok) => { if (status) { status.textContent = ok ? "Copied to clipboard." : "Copy failed. Select and copy the message manually."; status.className = `tool-status ${ok ? "success" : "error"}`; } });
}

export function bindReset(formId, callback) {
  $(formId)?.addEventListener("reset", () => setTimeout(callback, 0));
}
