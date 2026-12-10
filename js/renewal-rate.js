import { $, all, readNumber, currency, connectCurrency, bindReset, showError, setStatus } from "./shared.js";

const form = $("renewal-rate-form");
const dueInput = $("due");
const renewedInput = $("renewed");

function clearComparisonError() {
  renewedInput.setCustomValidity("");
}

[dueInput, renewedInput].forEach((input) =>
  ["input", "change"].forEach((event) => input.addEventListener(event, clearComparisonError))
);
form.addEventListener("reset", clearComparisonError);

function formatRate(value) {
  return `${value.toFixed(1).replace(/\.0$/, "")}%`;
}

function calculate(report = false) {
  clearComparisonError();

  const due = readNumber("due");
  const renewed = readNumber("renewed");
  const addedRaw = readNumber("added", { required: false });
  const price = readNumber("price");
  const added = addedRaw === null ? 0 : addedRaw;

  const wholeCounts = ["due", "renewed", "added"].every(
    (id) => !$(id).value.trim() || Number.isInteger(Number($(id).value.trim()))
  );

  let valid = [due, renewed, added, price].every(Number.isFinite) && wholeCounts;
  let error = "Check the highlighted fields. Agreement counts must be whole numbers of 0 or greater.";

  if (valid && renewed > due) {
    renewedInput.setCustomValidity("Agreements renewed cannot exceed agreements due for renewal.");
    valid = false;
    error = "Agreements renewed cannot exceed agreements due for renewal.";
  }

  showError(valid ? "" : error);
  if (!valid) {
    if (report) {
      setStatus(error, "error");
      form.reportValidity();
    }
    return;
  }

  const lost = due - renewed;
  const rate = due > 0 ? (renewed / due) * 100 : 0;
  const churn = due > 0 ? (lost / due) * 100 : 0;
  const retainedRevenue = renewed * price;
  const lostRevenue = lost * price;
  const endingTotal = renewed + added;
  const netChange = endingTotal - due;
  const netLabel = netChange > 0 ? `+${netChange}` : String(netChange);

  $("r-rate").textContent = due > 0 ? formatRate(rate) : "0%";
  $("r-lost").textContent = lost.toLocaleString();
  $("r-churn").textContent = due > 0 ? formatRate(churn) : "0%";
  $("r-retained-rev").textContent = currency(retainedRevenue);
  $("r-lost-rev").textContent = currency(lostRevenue);
  $("r-ending").textContent = endingTotal.toLocaleString();
  $("r-net").textContent = netLabel;

  const targets = [
    ["rate-current", rate, 0],
    ["rate-plus5", Math.min(100, rate + 5), 5],
    ["rate-plus10", Math.min(100, rate + 10), 10]
  ];

  targets.forEach(([id, targetRate, step]) => {
    const projectedRenewed = due * (targetRate / 100);
    const projectedRevenue = projectedRenewed * price;
    const gain = projectedRevenue - retainedRevenue;
    const card = $(id);
    card.querySelector(".scenario-rate").textContent = `${formatRate(targetRate)} renewal rate`;
    card.querySelector(".scenario-count").textContent = `${projectedRenewed.toLocaleString(undefined, { maximumFractionDigits: 1 })} renewed`;
    card.querySelector(".scenario-revenue").textContent =
      step === 0
        ? currency(projectedRevenue)
        : `${currency(projectedRevenue)} (+${currency(gain)})`;
  });

  if (report) {
    setStatus("Renewal rate updated. Review your retention and revenue impact below.", "success");
  } else if ($("tool-status").classList.contains("error")) {
    setStatus("");
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  calculate(true);
});
all("#renewal-rate-form input").forEach((el) => el.addEventListener("input", () => calculate(false)));
connectCurrency(() => calculate(false));
bindReset("renewal-rate-form", () => calculate(false));
calculate(false);
