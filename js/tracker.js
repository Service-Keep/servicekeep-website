import { $, currency, dateLabel, setStatus } from "./shared.js";
import { supabase } from "./supabase-client.js";

const LEGACY_STORAGE_KEY = "servicekeep-renewal-tracker-v1";
const ALLOWED_CURRENCIES = new Set(["USD", "GBP", "CAD", "AUD"]);
const ALLOWED_MANUAL_STATUSES = new Set(["Renewed", "Not renewing"]);

const authHeading = $("auth-heading");
const authIntro = $("auth-intro");
const authForm = $("auth-form");
const authEmailInput = $("auth-email");
const authPasswordInput = $("auth-password");
const authBusinessInput = $("auth-business-name");
const signInButton = $("sign-in");
const signUpButton = $("sign-up");
const signedInControls = $("signed-in-controls");
const signedInLabel = $("signed-in-label");
const signOutButton = $("sign-out");
const businessSetupForm = $("business-setup");
const setupBusinessInput = $("setup-business-name");
const finishBusinessButton = $("finish-business-setup");
const authStatusEl = $("auth-status");
const migrationNoticeEl = $("migration-notice");
const trackerContent = $("tracker-content");

const form = $("agreement-form");
const tbody = $("agreement-rows");
const startInput = $("start");
const expirationInput = $("expiration");
const saveAgreementButton = $("save-agreement");
const cancelEditButton = $("cancel-edit");
const deleteAllButton = $("delete-all");
const exportCsvButton = $("export-csv");
const noRecordsEl = $("no-records");

let currentUser = null;
let currentBusiness = null;
let records = [];
let editingId = null;
let busyCount = 0;
let isBusy = false;
let isMigrating = false;
let authSyncCounter = 0;
let inFlightSync = null;
let inFlightUserId = null;
let migrationDismissed = false;

function setAuthStatus(message, kind = "", resendEmail = "") {
  if (!authStatusEl) return;
  authStatusEl.replaceChildren();
  authStatusEl.className = `tool-status ${kind}`.trim();
  if (!message) return;

  authStatusEl.append(document.createTextNode(message));
  if (resendEmail) {
    const space = document.createTextNode(" ");
    const resendBtn = document.createElement("button");
    resendBtn.type = "button";
    resendBtn.className = "text-button";
    resendBtn.textContent = "Resend confirmation email";
    resendBtn.addEventListener("click", () => resendConfirmation(resendEmail));
    authStatusEl.append(space, resendBtn);
  }
}

function setAuthControlsDisabled(disabled) {
  [authEmailInput, authPasswordInput, authBusinessInput, signInButton, signUpButton, signOutButton, setupBusinessInput, finishBusinessButton]
    .forEach((el) => { if (el) el.disabled = disabled; });
}

function setTrackerBusy(busy) {
  busyCount = busy ? busyCount + 1 : Math.max(0, busyCount - 1);
  isBusy = busyCount > 0;
  [saveAgreementButton, cancelEditButton].forEach((el) => {
    if (el) el.disabled = isBusy;
  });
  if (deleteAllButton) deleteAllButton.disabled = isBusy || records.length === 0;
  if (exportCsvButton) exportCsvButton.disabled = isBusy || records.length === 0;
  tbody.querySelectorAll("button").forEach((btn) => {
    btn.disabled = isBusy;
  });
}

function resetTrackerBusy() {
  busyCount = 0;
  isBusy = false;
  [saveAgreementButton, cancelEditButton].forEach((el) => {
    if (el) el.disabled = false;
  });
  if (deleteAllButton) deleteAllButton.disabled = records.length === 0;
  if (exportCsvButton) exportCsvButton.disabled = records.length === 0;
}

function clearExpirationError() {
  expirationInput.setCustomValidity("");
}

[startInput, expirationInput].forEach((input) =>
  ["input", "change"].forEach((event) => input.addEventListener(event, clearExpirationError))
);
form.addEventListener("reset", () => expirationInput.setCustomValidity(""));
authBusinessInput.addEventListener("input", () => authBusinessInput.setCustomValidity(""));
signInButton.addEventListener("click", () => authBusinessInput.setCustomValidity(""));

function daysLeft(date) {
  const [y, m, d] = date.split("-").map(Number);
  const exp = Date.UTC(y, m - 1, d);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((exp - today) / 86400000);
}

function status(record) {
  if (record.manualStatus) return record.manualStatus;
  const left = daysLeft(record.expiration);
  return left < 0 ? "Expired" : left <= 30 ? "Expiring soon" : "Active";
}

function computeDbStatus(expirationDate, manualStatus) {
  if (manualStatus === "Not renewing") return "cancelled";
  if (manualStatus === "Renewed") return "active";
  return daysLeft(expirationDate) < 0 ? "expired" : "active";
}

function mapAgreementRow(row) {
  const customer = Array.isArray(row.customer) ? row.customer[0] : row.customer;
  const manualStatus = ALLOWED_MANUAL_STATUSES.has(row.tracker_manual_status)
    ? row.tracker_manual_status
    : row.status === "cancelled"
      ? "Not renewing"
      : "";

  return {
    id: row.id,
    customerId: row.customer_id,
    customer: customer?.customer_name || "",
    phone: customer?.phone || "",
    email: customer?.email || "",
    name: row.agreement_name,
    start: row.start_date,
    expiration: row.end_date,
    value: row.amount === null || row.amount === undefined ? 0 : Number(row.amount),
    currency: ALLOWED_CURRENCIES.has(row.currency) ? row.currency : "USD",
    manualStatus,
    notes: row.notes || "",
    trackerSourceId: row.tracker_source_id || null
  };
}

function render() {
  const statuses = records.map(status);
  $("count-total").textContent = records.length;
  $("count-active").textContent = statuses.filter((x) => x === "Active").length;
  $("count-soon").textContent = statuses.filter((x) => x === "Expiring soon").length;
  $("count-expired").textContent = statuses.filter((x) => x === "Expired").length;

  const query = $("tracker-search").value.trim().toLowerCase();
  const filter = $("status-filter").value;
  const visible = records
    .filter((r) => `${r.customer} ${r.id} ${r.name}`.toLowerCase().includes(query) && (!filter || status(r) === filter))
    .sort((a, b) => a.expiration.localeCompare(b.expiration));

  tbody.replaceChildren();
  for (const r of visible) {
    const tr = document.createElement("tr");
    const fields = [
      r.customer,
      r.name,
      dateLabel(r.expiration),
      currency(Number(r.value) || 0, r.currency || "USD"),
      status(r)
    ];
    fields.forEach((v) => {
      const td = document.createElement("td");
      td.textContent = v;
      tr.append(td);
    });

    const actions = document.createElement("td");
    actions.className = "tracker-actions";
    const button = (label, action) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "text-button";
      b.textContent = label;
      b.disabled = isBusy;
      b.addEventListener("click", action);
      actions.append(b);
    };

    button("Details", () => details(r));
    button("Edit", () => edit(r));
    if (!r.manualStatus) {
      button("Mark renewed", () => mark(r, "Renewed"));
      button("Not renewing", () => mark(r, "Not renewing"));
    } else {
      button("Reopen", () => mark(r, ""));
    }
    button("Delete", () => deleteAgreement(r));
    tr.append(actions);
    tbody.append(tr);
  }

  if (noRecordsEl) {
    noRecordsEl.hidden = visible.length > 0;
    noRecordsEl.textContent = records.length === 0
      ? "No agreements saved yet. Add your first agreement above."
      : "No agreements match. Add a record or change the search and filter.";
  }
  if (exportCsvButton) exportCsvButton.disabled = isBusy || records.length === 0;
  if (deleteAllButton) deleteAllButton.disabled = isBusy || records.length === 0;
}

function details(r) {
  const dialog = $("details-dialog");
  const box = $("details-content");
  box.replaceChildren();
  const pairs = [
    ["Customer", r.customer],
    ["Phone", r.phone],
    ["Email", r.email],
    ["Agreement", r.name],
    ["Start date", dateLabel(r.start)],
    ["Expiration", dateLabel(r.expiration)],
    ["Annual value", currency(Number(r.value) || 0, r.currency || "USD")],
    ["Status", status(r)],
    ["Notes", r.notes]
  ];
  pairs.forEach(([k, v]) => {
    const p = document.createElement("p");
    const b = document.createElement("strong");
    b.textContent = `${k}: `;
    p.append(b);
    if (v && (k === "Phone" || k === "Email")) {
      const a = document.createElement("a");
      a.textContent = v;
      a.href = k === "Phone" ? `tel:${String(v).replace(/[^+\d*#,;]/g, "")}` : `mailto:${v}`;
      p.append(a);
    } else {
      p.append(document.createTextNode(v || "—"));
    }
    box.append(p);
  });
  dialog.showModal();
}

function edit(r) {
  editingId = r.id;
  const fieldMap = {
    customer: "customer",
    phone: "phone",
    email: "email",
    "agreement-name": "name",
    start: "start",
    expiration: "expiration",
    value: "value",
    currency: "currency",
    notes: "notes"
  };
  for (const id of Object.keys(fieldMap)) {
    $(id).value = r[fieldMap[id]] ?? "";
  }
  saveAgreementButton.textContent = "Save changes";
  $("form-heading").textContent = "Edit agreement";
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetForm() {
  editingId = null;
  form.reset();
  saveAgreementButton.textContent = "Add agreement";
  $("form-heading").textContent = "Add an agreement";
}

function normalizeText(value) {
  return String(value ?? "").trim().toLowerCase();
}

function normalizePhone(value) {
  return String(value ?? "").replace(/[^\d+]/g, "");
}

async function fetchCustomers(businessId) {
  const { data, error } = await supabase
    .from("customers")
    .select("id, business_id, customer_name, phone, email")
    .eq("business_id", businessId);
  if (error) throw error;
  return data || [];
}

function findUnambiguousCustomerMatch(customersList, { customer, phone, email }) {
  const normName = normalizeText(customer);
  const normEmail = normalizeText(email);
  const normPhone = normalizePhone(phone);

  const byExactAll = customersList.filter((c) =>
    normalizeText(c.customer_name) === normName &&
    normalizeText(c.email) === normEmail &&
    normalizePhone(c.phone) === normPhone
  );
  if (byExactAll.length === 1) return byExactAll[0];
  if (byExactAll.length > 1) return null;

  if (normEmail) {
    const byNameEmail = customersList.filter((c) => {
      if (normalizeText(c.customer_name) !== normName || normalizeText(c.email) !== normEmail) return false;
      const existingPhone = normalizePhone(c.phone);
      return !normPhone || !existingPhone || existingPhone === normPhone;
    });
    if (byNameEmail.length === 1) return byNameEmail[0];
    if (byNameEmail.length > 1) return null;
  }

  if (normPhone) {
    const byNamePhone = customersList.filter((c) => {
      if (normalizeText(c.customer_name) !== normName || normalizePhone(c.phone) !== normPhone) return false;
      const existingEmail = normalizeText(c.email);
      return !normEmail || !existingEmail || existingEmail === normEmail;
    });
    if (byNamePhone.length === 1) return byNamePhone[0];
    if (byNamePhone.length > 1) return null;
  }

  if (!normEmail && !normPhone) {
    const byName = customersList.filter((c) => normalizeText(c.customer_name) === normName);
    if (
      byName.length === 1 &&
      !normalizeText(byName[0].email) &&
      !normalizePhone(byName[0].phone)
    ) {
      return byName[0];
    }
  }

  return null;
}

async function resolveOrCreateCustomer(businessId, customersList, detailsInput) {
  const match = findUnambiguousCustomerMatch(customersList, detailsInput);
  if (match) {
    const patch = {};
    if (!normalizePhone(match.phone) && detailsInput.phone) patch.phone = detailsInput.phone;
    if (!normalizeText(match.email) && detailsInput.email) patch.email = detailsInput.email;
    if (Object.keys(patch).length > 0) {
      const { data: updated, error: updateErr } = await supabase
        .from("customers")
        .update(patch)
        .eq("id", match.id)
        .eq("business_id", businessId)
        .select("id, business_id, customer_name, phone, email")
        .single();
      if (updateErr) throw updateErr;
      Object.assign(match, updated);
    }
    return match;
  }

  const payload = {
    business_id: businessId,
    customer_name: detailsInput.customer,
    phone: detailsInput.phone || null,
    email: detailsInput.email || null
  };
  const { data, error } = await supabase
    .from("customers")
    .insert(payload)
    .select("id, business_id, customer_name, phone, email")
    .single();
  if (error) throw error;
  customersList.push(data);
  return data;
}

async function loadAgreements() {
  if (!currentBusiness) {
    records = [];
    render();
    return;
  }

  const businessId = currentBusiness.id;
  const syncId = authSyncCounter;
  setTrackerBusy(true);
  setStatus("Loading agreements…");
  try {
    const { data, error } = await supabase
      .from("agreements")
      .select(`
        id,
        business_id,
        customer_id,
        agreement_name,
        start_date,
        end_date,
        amount,
        status,
        notes,
        currency,
        tracker_source_id,
        tracker_manual_status,
        customer:customers (
          id,
          customer_name,
          phone,
          email
        )
      `)
      .eq("business_id", businessId)
      .order("end_date", { ascending: true });

    if (error) throw error;
    if (syncId !== authSyncCounter || currentBusiness?.id !== businessId) return;
    records = (data || []).map(mapAgreementRow);
    render();
    setStatus("");
  } catch (err) {
    if (syncId !== authSyncCounter || currentBusiness?.id !== businessId) return;
    setStatus(`Could not load agreements: ${err.message || "Unknown error."}`, "error");
    render();
    throw err;
  } finally {
    setTrackerBusy(false);
  }
}

async function reloadAfterSave(successMessage) {
  try {
    await loadAgreements();
    setStatus(successMessage, "success");
  } catch (reloadErr) {
    setStatus(
      `${successMessage.replace(/\.$/, "")}, but could not refresh agreements: ${reloadErr.message || "Unknown error."}`,
      "error"
    );
  }
}

async function mark(record, value) {
  if (!currentBusiness || isBusy || isMigrating) return;
  setTrackerBusy(true);
  setStatus("Updating status…");
  try {
    const nextManual = value || null;
    const nextDbStatus = computeDbStatus(record.expiration, value);
    const { error } = await supabase
      .from("agreements")
      .update({
        tracker_manual_status: nextManual,
        status: nextDbStatus
      })
      .eq("id", record.id)
      .eq("business_id", currentBusiness.id);

    if (error) throw error;
    await reloadAfterSave("Status updated in your account.");
  } catch (err) {
    setStatus(`Could not update status: ${err.message || "Unknown error."}`, "error");
  } finally {
    setTrackerBusy(false);
  }
}

async function deleteAgreement(record) {
  if (!currentBusiness || isBusy || isMigrating) return;
  if (!confirm(`Delete the agreement for ${record.customer}?`)) return;

  setTrackerBusy(true);
  setStatus("Deleting agreement…");
  try {
    const { error } = await supabase
      .from("agreements")
      .delete()
      .eq("id", record.id)
      .eq("business_id", currentBusiness.id);

    if (error) throw error;
    if (editingId === record.id) resetForm();
    await reloadAfterSave("Agreement deleted from your account.");
  } catch (err) {
    setStatus(`Could not delete agreement: ${err.message || "Unknown error."}`, "error");
  } finally {
    setTrackerBusy(false);
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentBusiness || isBusy || isMigrating) return;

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

  setTrackerBusy(true);
  setStatus(editingId ? "Saving changes…" : "Adding agreement…");

  try {
    if (editingId) {
      const existing = records.find((r) => r.id === editingId);
      if (!existing) throw new Error("Selected agreement was not found.");

      const customerChanged =
        existing.customer !== data.customer ||
        existing.phone !== data.phone ||
        existing.email !== data.email;

      let customerId = existing.customerId;
      if (customerChanged) {
        const sharedCount = records.filter((r) => r.customerId === existing.customerId).length;
        if (sharedCount <= 1) {
          const { error: custErr } = await supabase
            .from("customers")
            .update({
              customer_name: data.customer,
              phone: data.phone || null,
              email: data.email || null
            })
            .eq("id", existing.customerId)
            .eq("business_id", currentBusiness.id);
          if (custErr) throw custErr;
        } else {
          const customersList = await fetchCustomers(currentBusiness.id);
          const resolved = await resolveOrCreateCustomer(currentBusiness.id, customersList, data);
          customerId = resolved.id;
        }
      }

      const { error: agrErr } = await supabase
        .from("agreements")
        .update({
          customer_id: customerId,
          agreement_name: data.name,
          start_date: data.start,
          end_date: data.expiration,
          amount: data.value,
          currency: data.currency,
          notes: data.notes || null,
          status: computeDbStatus(data.expiration, existing.manualStatus)
        })
        .eq("id", editingId)
        .eq("business_id", currentBusiness.id);

      if (agrErr) throw agrErr;
      resetForm();
      await reloadAfterSave("Changes saved to your account.");
    } else {
      const customersList = await fetchCustomers(currentBusiness.id);
      const customerRow = await resolveOrCreateCustomer(currentBusiness.id, customersList, data);
      const { error: insertErr } = await supabase
        .from("agreements")
        .insert({
          business_id: currentBusiness.id,
          customer_id: customerRow.id,
          agreement_name: data.name,
          start_date: data.start,
          end_date: data.expiration,
          amount: data.value,
          currency: data.currency,
          notes: data.notes || null,
          status: computeDbStatus(data.expiration, ""),
          tracker_manual_status: null
        });

      if (insertErr) throw insertErr;
      resetForm();
      await reloadAfterSave("Agreement saved to your account.");
    }
  } catch (err) {
    setStatus(`Could not save agreement: ${err.message || "Unknown error."}`, "error");
  } finally {
    setTrackerBusy(false);
  }
});

cancelEditButton.addEventListener("click", resetForm);
$("tracker-search").addEventListener("input", render);
$("status-filter").addEventListener("change", render);

deleteAllButton.addEventListener("click", async () => {
  if (!currentBusiness || isBusy || isMigrating || records.length === 0) return;
  if (!confirm("Permanently delete all agreements saved in your account?")) return;

  setTrackerBusy(true);
  setStatus("Deleting all agreements…");
  try {
    const { error } = await supabase
      .from("agreements")
      .delete()
      .eq("business_id", currentBusiness.id);
    if (error) throw error;
    resetForm();
    await reloadAfterSave("All agreements deleted from your account.");
  } catch (err) {
    setStatus(`Could not delete all agreements: ${err.message || "Unknown error."}`, "error");
  } finally {
    setTrackerBusy(false);
  }
});

exportCsvButton.addEventListener("click", () => {
  const headers = [
    "Customer",
    "Phone",
    "Email",
    "Agreement ID or name",
    "Start date",
    "Expiration date",
    "Annual value",
    "Currency",
    "Status",
    "Notes"
  ];
  const rows = records.map((r) => [
    r.customer,
    r.phone,
    r.email,
    r.name,
    r.start,
    r.expiration,
    r.value,
    r.currency,
    status(r),
    r.notes
  ]);
  const safe = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headers, ...rows].map((row) => row.map(safe).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "servicekeep-renewal-agreements.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$("close-details").addEventListener("click", () => $("details-dialog").close());

// ---------- Safe, idempotent localStorage migration ----------

function readLegacyRecords() {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getLegacySourceId(raw, index) {
  const existingId = String(raw?.id ?? "").trim();
  if (existingId) return existingId;
  return `legacy-${index}-${normalizeText(raw?.customer)}-${normalizeText(raw?.name)}-${raw?.start || ""}-${raw?.expiration || ""}`;
}

function renderMigrationNotice(message, actions = []) {
  if (!migrationNoticeEl) return;
  migrationNoticeEl.replaceChildren();
  if (!message) {
    migrationNoticeEl.hidden = true;
    return;
  }
  const textSpan = document.createElement("span");
  textSpan.textContent = message;
  migrationNoticeEl.append(textSpan);

  if (actions.length > 0) {
    const actionWrap = document.createElement("div");
    actionWrap.className = "migration-notice-actions";
    for (const { label, ghost, disabled, onClick } of actions) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = ghost ? "btn btn-ghost btn-small" : "btn btn-small";
      btn.textContent = label;
      btn.disabled = Boolean(disabled);
      btn.addEventListener("click", onClick);
      actionWrap.append(btn);
    }
    migrationNoticeEl.append(actionWrap);
  }
  migrationNoticeEl.hidden = false;
}

function evaluateLegacyMigration() {
  if (!currentBusiness || migrationDismissed) {
    renderMigrationNotice("");
    return;
  }

  const localRecords = readLegacyRecords();
  if (localRecords.length === 0) {
    renderMigrationNotice("");
    return;
  }

  const existingSourceIds = new Set(records.map((r) => r.trackerSourceId).filter(Boolean));
  const pendingCount = localRecords.filter((raw, idx) => !existingSourceIds.has(getLegacySourceId(raw, idx))).length;

  if (pendingCount === 0) {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    renderMigrationNotice(`All ${localRecords.length} browser-saved agreement(s) are already synced to your account.`);
    return;
  }

  renderMigrationNotice(
    `Found ${pendingCount} browser-saved agreement(s) on this device. Import them into your ${currentBusiness.business_name} account?`,
    [
      {
        label: isMigrating ? "Importing…" : "Import browser records",
        disabled: isMigrating,
        onClick: () => runLegacyMigration()
      },
      {
        label: "Keep in browser for now",
        ghost: true,
        disabled: isMigrating,
        onClick: () => {
          migrationDismissed = true;
          renderMigrationNotice("");
        }
      }
    ]
  );
}

async function runLegacyMigration() {
  if (!currentBusiness || isMigrating || isBusy) return;
  const localRecords = readLegacyRecords();
  if (localRecords.length === 0) {
    renderMigrationNotice("");
    return;
  }

  const businessId = currentBusiness.id;
  const syncId = authSyncCounter;
  isMigrating = true;
  setTrackerBusy(true);
  renderMigrationNotice("Importing browser-saved agreements into your account…", [
    { label: "Importing…", disabled: true, onClick: () => {} }
  ]);

  let importedCount = 0;
  let skippedExisting = 0;
  const failures = [];

  try {
    const customersList = await fetchCustomers(businessId);
    if (syncId !== authSyncCounter || currentBusiness?.id !== businessId) return;
    const existingSourceIds = new Set(records.map((r) => r.trackerSourceId).filter(Boolean));

    for (let idx = 0; idx < localRecords.length; idx++) {
      if (syncId !== authSyncCounter || currentBusiness?.id !== businessId) return;
      const raw = localRecords[idx];
      const sourceId = getLegacySourceId(raw, idx);

      if (existingSourceIds.has(sourceId)) {
        skippedExisting++;
        continue;
      }

      const customerName = String(raw?.customer ?? "").trim();
      const agreementName = String(raw?.name ?? "").trim();
      const startDate = String(raw?.start ?? "").trim();
      const endDate = String(raw?.expiration ?? "").trim();
      const amountNum = Number(raw?.value);
      const currencyCode = ALLOWED_CURRENCIES.has(raw?.currency) ? raw.currency : "USD";
      const manualStatus = ALLOWED_MANUAL_STATUSES.has(raw?.manualStatus) ? raw.manualStatus : "";

      if (!customerName || !agreementName || !startDate || !endDate || endDate < startDate || !Number.isFinite(amountNum) || amountNum < 0) {
        failures.push(agreementName || customerName || `Record #${idx + 1}`);
        continue;
      }

      try {
        const customerRow = await resolveOrCreateCustomer(businessId, customersList, {
          customer: customerName,
          phone: String(raw?.phone ?? "").trim(),
          email: String(raw?.email ?? "").trim()
        });

        const { error: insertErr } = await supabase
          .from("agreements")
          .insert({
            business_id: businessId,
            customer_id: customerRow.id,
            agreement_name: agreementName,
            start_date: startDate,
            end_date: endDate,
            amount: amountNum,
            currency: currencyCode,
            notes: String(raw?.notes ?? "").trim() || null,
            status: computeDbStatus(endDate, manualStatus),
            tracker_manual_status: manualStatus || null,
            tracker_source_id: sourceId
          });

        if (insertErr) {
          if (insertErr.code === "23505") {
            skippedExisting++;
            existingSourceIds.add(sourceId);
            continue;
          }
          throw insertErr;
        }

        existingSourceIds.add(sourceId);
        importedCount++;
      } catch (err) {
        failures.push(`${agreementName}: ${err.message || "Insert failed"}`);
      }
    }

    let reloadError = null;
    try {
      await loadAgreements();
    } catch (err) {
      reloadError = err;
    }
    if (syncId !== authSyncCounter || currentBusiness?.id !== businessId) return;

    if (reloadError) {
      const failureSummary = failures.length > 0
        ? ` ${failures.length} record(s) failed (${failures[0]}).`
        : "";
      renderMigrationNotice(
        `Imported ${importedCount} browser-saved agreement(s), but could not reload your account list (${reloadError.message || "Unknown error."}).${failureSummary} Browser-saved records were kept intact.`,
        [
          { label: "Retry import", onClick: () => runLegacyMigration() },
          {
            label: "Dismiss",
            ghost: true,
            onClick: () => {
              migrationDismissed = true;
              renderMigrationNotice("");
            }
          }
        ]
      );
      return;
    }

    const cloudSourceIds = new Set(records.map((r) => r.trackerSourceId).filter(Boolean));
    const allPresentInCloud =
      failures.length === 0 &&
      localRecords.every((raw, idx) => cloudSourceIds.has(getLegacySourceId(raw, idx)));

    if (allPresentInCloud) {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      const summary = importedCount > 0
        ? `Imported ${importedCount} browser-saved agreement(s) to your account${skippedExisting ? ` (${skippedExisting} already synced)` : ""}.`
        : `All ${skippedExisting} browser-saved agreement(s) were already synced to your account.`;
      renderMigrationNotice(summary);
    } else {
      const detail = failures.length > 0
        ? `${failures.length} could not be imported (${failures[0]}).`
        : "Not all records were confirmed in your account yet.";
      renderMigrationNotice(
        `Imported ${importedCount} agreement(s), but ${detail} Browser-saved records were kept intact.`,
        [
          { label: "Retry import", onClick: () => runLegacyMigration() },
          {
            label: "Dismiss",
            ghost: true,
            onClick: () => {
              migrationDismissed = true;
              renderMigrationNotice("");
            }
          }
        ]
      );
    }
  } catch (err) {
    if (syncId !== authSyncCounter || currentBusiness?.id !== businessId) return;
    renderMigrationNotice(
      `Import could not complete: ${err.message || "Unknown error."} Browser-saved records were kept intact.`,
      [{ label: "Retry import", onClick: () => runLegacyMigration() }]
    );
  } finally {
    isMigrating = false;
    setTrackerBusy(false);
  }
}

// ---------- Authentication & business setup ----------

async function fetchUserBusiness(userId) {
  const { data, error } = await supabase
    .from("businesses")
    .select("id, owner_id, business_name")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function createBusinessForUser(user, businessName) {
  const trimmed = String(businessName || "").trim();
  if (!trimmed) throw new Error("Enter your business name.");

  const { data, error } = await supabase
    .from("businesses")
    .insert({ owner_id: user.id, business_name: trimmed })
    .select("id, owner_id, business_name")
    .single();

  if (error) {
    if (error.code === "23505") {
      const existing = await fetchUserBusiness(user.id);
      if (existing) return existing;
    }
    throw error;
  }
  return data;
}

function showSignedOutView() {
  authSyncCounter += 1;
  inFlightSync = null;
  inFlightUserId = null;
  currentUser = null;
  currentBusiness = null;
  records = [];
  isMigrating = false;
  migrationDismissed = false;
  resetTrackerBusy();
  resetForm();
  render();

  authHeading.textContent = "Sign in to your tracker";
  authIntro.hidden = false;
  authForm.hidden = false;
  signedInControls.hidden = true;
  businessSetupForm.hidden = true;
  trackerContent.hidden = true;
  renderMigrationNotice("");
}

async function syncAuthState(session) {
  const userId = session?.user?.id || null;
  if (userId && inFlightSync && inFlightUserId === userId) {
    return inFlightSync;
  }

  if (!session?.user) {
    showSignedOutView();
    return;
  }

  const syncId = ++authSyncCounter;
  inFlightUserId = userId;
  inFlightSync = (async () => {
    currentUser = session.user;
    authHeading.textContent = "Your account";
    authIntro.hidden = true;
    authForm.hidden = true;
    signedInControls.hidden = false;
    signedInLabel.textContent = `Signed in as ${currentUser.email}`;
    setAuthStatus("Loading your business profile…");

    try {
      let business = await fetchUserBusiness(currentUser.id);
      if (syncId !== authSyncCounter) return;

      if (!business) {
        const metadataName = String(currentUser.user_metadata?.business_name || "").trim();
        if (metadataName) {
          try {
            business = await createBusinessForUser(currentUser, metadataName);
            if (syncId !== authSyncCounter) return;
          } catch {
            business = null;
          }
        }
      }

      if (!business) {
        currentBusiness = null;
        trackerContent.hidden = true;
        if (businessSetupForm.hidden) {
          setupBusinessInput.value = String(currentUser.user_metadata?.business_name || "").trim();
        }
        businessSetupForm.hidden = false;
        renderMigrationNotice("");
        setAuthStatus("");
        return;
      }

      currentBusiness = business;
      businessSetupForm.hidden = true;
      signedInLabel.textContent = `${business.business_name} (${currentUser.email})`;
      trackerContent.hidden = false;
      setAuthStatus("");

      try {
        await loadAgreements();
      } catch {
        return;
      }
      if (syncId !== authSyncCounter) return;
      evaluateLegacyMigration();
    } catch (err) {
      if (syncId !== authSyncCounter) return;
      currentBusiness = null;
      trackerContent.hidden = true;
      setAuthStatus(`Could not load your business account: ${err.message || "Unknown error."}`, "error");
    } finally {
      if (inFlightUserId === userId) {
        inFlightSync = null;
        inFlightUserId = null;
      }
    }
  })();

  return inFlightSync;
}

async function resendConfirmation(email) {
  if (!email) return;
  setAuthControlsDisabled(true);
  setAuthStatus("Sending confirmation email…");
  try {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: redirectTo }
    });
    if (error) throw error;
    setAuthStatus(`Confirmation email sent to ${email}. Check your inbox and spam folder.`, "success");
  } catch (err) {
    setAuthStatus(`Could not resend confirmation email: ${err.message || "Unknown error."}`, "error");
  } finally {
    setAuthControlsDisabled(false);
  }
}

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authBusinessInput.setCustomValidity("");
  if (!authForm.reportValidity()) return;

  const email = authEmailInput.value.trim();
  const password = authPasswordInput.value;

  setAuthControlsDisabled(true);
  setAuthStatus("Signing in…");
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      const msg = error.message || "Sign-in failed.";
      if (/email not confirmed/i.test(msg)) {
        setAuthStatus("Your email address is not confirmed yet. Check your inbox or resend the link.", "error", email);
      } else {
        setAuthStatus(msg, "error");
      }
      return;
    }
    authPasswordInput.value = "";
    await syncAuthState(data.session);
  } catch (err) {
    setAuthStatus(`Sign-in failed: ${err.message || "Unknown error."}`, "error");
  } finally {
    setAuthControlsDisabled(false);
  }
});

signUpButton.addEventListener("click", async () => {
  authBusinessInput.setCustomValidity("");
  const businessName = authBusinessInput.value.trim();
  if (!businessName) {
    authBusinessInput.setCustomValidity("Enter your business name to create an account.");
  }
  if (!authForm.reportValidity()) return;

  const email = authEmailInput.value.trim();
  const password = authPasswordInput.value;
  const redirectTo = `${window.location.origin}${window.location.pathname}`;

  setAuthControlsDisabled(true);
  setAuthStatus("Creating account…");
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { business_name: businessName },
        emailRedirectTo: redirectTo
      }
    });
    if (error) {
      setAuthStatus(error.message || "Could not create account.", "error");
      return;
    }

    authPasswordInput.value = "";
    if (data.session) {
      setAuthStatus("Account created. Setting up your business…", "success");
      await syncAuthState(data.session);
    } else if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setAuthStatus("An account with this email may already exist. Try signing in or check your inbox.", "error");
    } else {
      setAuthStatus(
        `Account created. Check ${email} for the confirmation link before signing in.`,
        "success",
        email
      );
    }
  } catch (err) {
    setAuthStatus(`Could not create account: ${err.message || "Unknown error."}`, "error");
  } finally {
    setAuthControlsDisabled(false);
  }
});

businessSetupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser || !businessSetupForm.reportValidity()) return;

  const businessName = setupBusinessInput.value.trim();
  setAuthControlsDisabled(true);
  setAuthStatus("Saving your business…");
  try {
    const business = await createBusinessForUser(currentUser, businessName);
    currentBusiness = business;
    businessSetupForm.hidden = true;
    signedInLabel.textContent = `${business.business_name} (${currentUser.email})`;
    trackerContent.hidden = false;
    setAuthStatus("Business setup complete.", "success");
    try {
      await loadAgreements();
      evaluateLegacyMigration();
    } catch {
      // loadAgreements() already surfaced the error in #tool-status
    }
  } catch (err) {
    setAuthStatus(`Could not save business: ${err.message || "Unknown error."}`, "error");
  } finally {
    setAuthControlsDisabled(false);
  }
});

signOutButton.addEventListener("click", async () => {
  setAuthControlsDisabled(true);
  setAuthStatus("Signing out…");
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    showSignedOutView();
    setAuthStatus("Signed out.", "success");
  } catch (err) {
    setAuthStatus(`Could not sign out: ${err.message || "Unknown error."}`, "error");
  } finally {
    setAuthControlsDisabled(false);
  }
});

async function initAuth() {
  setAuthControlsDisabled(true);
  setAuthStatus("Checking session…");
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    await syncAuthState(data.session);
    if (!data.session) setAuthStatus("");
  } catch (err) {
    showSignedOutView();
    setAuthStatus(`Could not check session: ${err.message || "Unknown error."}`, "error");
  } finally {
    setAuthControlsDisabled(false);
  }

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;
    if (event === "SIGNED_OUT") {
      showSignedOutView();
      return;
    }
    if (event === "SIGNED_IN" || event === "USER_UPDATED") {
      if (session?.user?.id !== currentUser?.id) {
        syncAuthState(session);
      }
    }
  });
}

initAuth();
