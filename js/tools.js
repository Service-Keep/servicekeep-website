// ServiceKeep free tools: directory, calculators, message writer, tracker and checklists

const $ = (id) => document.getElementById(id);
const num = (id) => parseFloat($(id).value) || 0;
const money = (v) => new Intl.NumberFormat("en-US", { style: "currency", currency: $("cur").value }).format(v);
const setText = (id, text) => { $(id).textContent = text; };

// ---------- Directory: category tabs + search ----------
function initDirectory() {
  const tabs = document.querySelectorAll(".filters .tab");
  const cards = document.querySelectorAll("#grid .tool-card");
  let category = "all";

  function filter() {
    const query = $("search").value.trim().toLowerCase();
    let shown = 0;
    cards.forEach((card) => {
      const matchesCat = category === "all" || card.dataset.cat === category;
      const matchesText = card.dataset.text.toLowerCase().includes(query);
      card.hidden = !(matchesCat && matchesText);
      if (!card.hidden) shown++;
    });
    $("empty").hidden = shown > 0;
  }

  tabs.forEach((tab) => tab.addEventListener("click", () => {
    category = tab.dataset.cat;
    tabs.forEach((item) => item.setAttribute("aria-selected", String(item === tab)));
    filter();
  }));
  $("search").addEventListener("input", filter);
  filter();
}

// ---------- Agreement Revenue Calculator ----------
function initRevenue() {
  const ids = ["agreements", "price", "rate", "newAgr", "cost", "cmpRate", "cur"];

  function update() {
    const count = num("agreements"), price = num("price"), rate = Math.min(100, num("rate"));
    const added = num("newAgr"), cmp = Math.min(100, num("cmpRate"));
    const kept = count * rate / 100;
    const total = (kept + added) * price;
    const potential = count * price;
    const costText = $("cost").value;

    setText("o-total", money(total));
    setText("o-pot", money(potential));
    setText("o-month", money(total / 12));
    setText("o-ret", (Math.round(kept * 10) / 10).toString());
    setText("o-profit", costText === "" ? "Add cost to estimate" : money(total - (kept + added) * parseFloat(costText)));

    const base = potential + added * price || 1;
    $("bar-kept").style.width = (kept * price / base * 100) + "%";
    $("bar-risk").style.width = ((potential - kept * price) / base * 100) + "%";
    setText("legend", `Renewed revenue ${rate}% · Revenue at risk ${100 - rate}%`);

    const cmpTotal = (count * cmp / 100 + added) * price;
    setText("c-ren", money(count * cmp / 100 * price));
    setText("c-risk", money(potential - count * cmp / 100 * price));
    setText("c-total", money(cmpTotal));
    setText("c-diff", money(cmpTotal - total));
  }

  ids.forEach((id) => $(id).addEventListener("input", update));
  $("slider").addEventListener("input", () => { $("rate").value = $("slider").value; update(); });
  $("rate").addEventListener("input", () => { $("slider").value = $("rate").value; });
  $("sample").addEventListener("click", () => {
    Object.entries({ agreements: 200, price: 200, rate: 85, newAgr: 0, cost: 60, cmpRate: 90 }).forEach(([k, v]) => $(k).value = v);
    $("slider").value = 85; update();
  });
  $("reset").addEventListener("click", () => {
    ["agreements", "price", "rate", "newAgr", "cost", "cmpRate"].forEach((k) => $(k).value = "");
    $("slider").value = 0; update();
  });
  update();
}

// ---------- Maintenance Pricing Calculator ----------
function initPricing() {
  const ids = ["visits", "hours", "wage", "mats", "travel", "other", "over", "margin", "current", "cur"];

  function update() {
    const visits = num("visits");
    const labor = visits * num("hours") * num("wage");
    const materials = visits * num("mats"), travel = visits * num("travel"), other = visits * num("other");
    const overhead = num("over");
    const cost = labor + materials + travel + other + overhead;
    const margin = Math.min(95, num("margin")) / 100;
    const price = cost / (1 - margin);
    const current = num("current");

    setText("p-price", money(price));
    setText("p-month", money(price / 12));
    setText("p-cost", money(cost));
    setText("p-profit", money(price - cost));
    setText("p-even", money(cost));
    setText("p-lab", money(labor));
    setText("p-mat", money(materials));
    setText("p-trav", money(travel));
    setText("p-over", money(overhead));
    setText("p-note", current
      ? (current < cost ? `Your current price is ${money(cost - current)} below cost.`
                        : `Your current price gives a ${Math.round((current - cost) / current * 100)}% margin.`)
      : "");
  }
  ids.forEach((id) => $(id).addEventListener("input", update));
  update();
}

// ---------- Renewal Message Writer ----------
function initLetter() {
  const ids = ["cust", "shop", "plan", "date", "fmt"];

  function update() {
    const name = $("cust").value || "there", shop = $("shop").value || "our team";
    const plan = $("plan").value || "maintenance plan";
    const date = $("date").value ? new Date($("date").value + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "the upcoming renewal date";
    $("msg").value = $("fmt").value === "email"
      ? `Subject: Your ${plan} renews on ${date}\n\nHi ${name},\n\nYour ${plan} with ${shop} is due for renewal on ${date}. Renewing keeps your yearly tune-ups booked and your system running reliably.\n\nReply to this email or call us and we will take care of it.\n\nThank you,\n${shop}`
      : `Hi ${name}, it is ${shop}. Your ${plan} renews on ${date}. Reply YES and we will renew it and book your next tune-up. Thank you!`;
  }
  ids.forEach((id) => $(id).addEventListener("input", update));
  $("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("msg").value); setText("copied", "Copied."); }
    catch { $("msg").select(); setText("copied", "Press Ctrl+C to copy."); }
  });
  update();
}

// ---------- Renewal Tracker: download a CSV template ----------
function initTracker() {
  $("download").addEventListener("click", () => {
    const rows = [...document.querySelectorAll("table tr")].map((tr) =>
      [...tr.children].map((c) => `"${c.textContent.replace(/"/g, '""')}"`).join(","));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    link.download = "renewal-tracker-template.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  });
}

// ---------- Tune-up Checklists ----------
function initChecklist() {
  const lists = document.querySelectorAll(".list");
  const tabs = document.querySelectorAll(".filters .tab");

  function activate(tab) {
    tabs.forEach((item) => {
      const selected = item === tab;
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    lists.forEach((list) => { list.hidden = list.dataset.list !== tab.dataset.list; });
    progress();
  }

  function progress() {
    const visible = [...lists].find((l) => !l.hidden);
    const boxes = visible.querySelectorAll("input");
    const done = [...boxes].filter((b) => b.checked).length;
    setText("progress", `${done} of ${boxes.length} done`);
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activate(tab));
    tab.addEventListener("keydown", (event) => {
      let nextIndex = null;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = tabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      tabs[nextIndex].focus();
      activate(tabs[nextIndex]);
    });
  });
  document.addEventListener("change", progress);
  $("print").addEventListener("click", () => window.print());
  progress();
}

const pages = { tools: initDirectory, revenue: initRevenue, pricing: initPricing, letter: initLetter, tracker: initTracker, checklist: initChecklist };
const init = pages[document.body.dataset.page];
if (init) init();
