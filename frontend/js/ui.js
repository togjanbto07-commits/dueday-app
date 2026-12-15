// Small helpers for messages, errors and formatting
function showStatus(message) {
  // An empty message hides the box (.status:empty in styles.css)
  document.querySelector("#status").textContent = message;
}

function formatMoney(value) {
  return "$" + Number(value).toFixed(2);
}

// "2026-12-12" -> "Dec 12" (withYear: "Dec 12, 2026"). Built from parts to avoid time zone shifts.
function formatDate(text, withYear = false) {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: withYear ? "numeric" : undefined,
  });
}

// Whole days from today to a "YYYY-MM-DD" date (negative = in the past)
function daysUntil(text) {
  const [year, month, day] = text.split("-").map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(year, month - 1, day) - today) / 86400000);
}

// textContent (not innerHTML) so user text is never run as HTML
function createElement(tag, text = "", className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function clearErrors(form) {
  form.querySelectorAll(".error").forEach((p) => (p.hidden = true));
  form.querySelectorAll("[aria-invalid]").forEach((i) => i.removeAttribute("aria-invalid"));
}

// fields looks like { cost: "Must be greater than 0" }
function showErrors(form, fields) {
  for (const name in fields) {
    const input = form.elements[name];
    if (!input) continue;
    const message = document.getElementById(input.getAttribute("aria-describedby"));
    input.setAttribute("aria-invalid", "true");
    message.textContent = fields[name];
    message.hidden = false;
  }
}
