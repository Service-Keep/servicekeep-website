const pilotForm = document.getElementById("pilot-form");

if (pilotForm) {
  const status = document.getElementById("form-status");

  pilotForm.addEventListener("submit", (event) => {
    if (pilotForm.elements._gotcha.value.trim()) {
      event.preventDefault();
      return;
    }

    status.textContent = "Your request is opening in a new tab. Check that tab for confirmation.";
    status.className = "form-status sending";
  });
}
