import { $, all, readNumber, currency, connectCurrency, bindReset, showError, setStatus } from "./shared.js";

const form = $("pricing-form");
function calculate(report = false) {
  const ids = ["hours", "wage", "visits", "materials", "travel", "overhead", "additional"];
  const values = Object.fromEntries(ids.map((id) => [id, readNumber(id)]));
  const margin = readNumber("margin", { min: 0, max: 99.99 });
  const valid = Object.values(values).every(Number.isFinite) && Number.isFinite(margin) && Number.isInteger(values.visits);
  const error = "Check the highlighted fields. Costs must be zero or greater; target margin must be below 100%.";
  showError(valid ? "" : error);
  if (!valid) { if (report) { setStatus(error, "error"); form.reportValidity(); } return; }
  const labour = values.hours * values.wage * values.visits;
  const materials = values.materials * values.visits;
  const travel = values.travel * values.visits;
  const total = labour + materials + travel + values.overhead + values.additional;
  const price = total / (1 - margin / 100);
  $("p-cost").textContent = currency(total);
  $("p-even").textContent = currency(total);
  $("p-price").textContent = currency(price);
  $("p-month").textContent = currency(price / 12);
  $("p-profit").textContent = currency(price - total);
  $("p-margin").textContent = `${margin.toFixed(2).replace(/\.00$/, "")}%`;
  $("p-lab").textContent = currency(labour);
  $("p-mat").textContent = currency(materials);
  $("p-trav").textContent = currency(travel);
  $("p-over").textContent = currency(values.overhead);
  $("p-add").textContent = currency(values.additional);
  if (report) setStatus("Price estimate updated. Review the annual cost breakdown below.", "success");
  else if ($("tool-status").classList.contains("error")) setStatus("");
}
form.addEventListener("submit", (e) => { e.preventDefault(); calculate(true); });
all("#pricing-form input").forEach((el) => el.addEventListener("input", calculate));
connectCurrency(calculate);
bindReset("pricing-form", calculate);
calculate();
