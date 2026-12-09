import { $, all, readNumber, currency, connectCurrency, bindReset, showError, setStatus } from "./shared.js";

const form = $("revenue-form");
const inputs = ["agreements", "price", "rate", "newAgr", "cost", "cur"];
function calculate(report = false) {
  const agreements = readNumber("agreements");
  const price = readNumber("price");
  const rate = readNumber("rate", { min: 0, max: 100 });
  const added = readNumber("newAgr");
  const cost = readNumber("cost", { required: false });
  const wholeCounts = ["agreements", "newAgr"].every((id) => !$(id).value || Number.isInteger(Number($(id).value)));
  const valid = [agreements, price, rate, added].every(Number.isFinite) && (cost === null || Number.isFinite(cost)) && wholeCounts;
  const error = "Check the highlighted fields. Values must be zero or greater; renewal rate must be 0–100%.";
  showError(valid ? "" : error);
  if (!valid) { if (report) { setStatus(error, "error"); form.reportValidity(); } return; }

  const retained = agreements * rate / 100;
  const projected = retained + added;
  const revenue = projected * price;
  const risk = (agreements - retained) * price;
  $("o-total").textContent = currency(revenue);
  $("o-month").textContent = currency(revenue / 12);
  $("o-ret").textContent = retained.toLocaleString(undefined, { maximumFractionDigits: 2 });
  $("o-profit").textContent = cost === null ? "Enter annual cost to estimate" : currency(revenue - projected * cost);
  $("o-risk").textContent = currency(risk);
  const rates = [Math.max(0, rate - 10), rate, Math.min(100, rate + 10)];
  ["scenario-conservative", "scenario-expected", "scenario-optimistic"].forEach((id, i) => {
    const scenarioRetained = agreements * rates[i] / 100;
    const scenarioRevenue = (scenarioRetained + added) * price;
    $(id).querySelector(".scenario-rate").textContent = `${rates[i]}% renewal`;
    $(id).querySelector(".scenario-count").textContent = `${scenarioRetained.toLocaleString(undefined, { maximumFractionDigits: 2 })} retained`;
    $(id).querySelector(".scenario-revenue").textContent = currency(scenarioRevenue);
  });
  if (report) setStatus("Forecast updated. Review the projected revenue and renewal scenarios.", "success");
  else if ($("tool-status").classList.contains("error")) setStatus("");
}
form.addEventListener("submit", (e) => { e.preventDefault(); calculate(true); });
all("#revenue-form input").forEach((el) => el.addEventListener("input", calculate));
connectCurrency(calculate);
bindReset("revenue-form", calculate);
calculate();
