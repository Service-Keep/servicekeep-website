import { $, all, copyText } from "./shared.js";

const tabs = all(".filters .tab");
const articles = all(".guide-article");

function setFilter(selected) {
  tabs.forEach((tab) => {
    const active = tab.dataset.guide === selected;
    tab.setAttribute("aria-selected", String(active));
  });
  articles.forEach((article) => {
    article.hidden = selected !== "all" && article.dataset.guide !== selected;
  });
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => setFilter(tab.dataset.guide));
});

$("copy-sell-script")?.addEventListener("click", () => {
  const scriptText = $("sell-script")?.textContent.trim() || "";
  if (scriptText) copyText(scriptText);
});
