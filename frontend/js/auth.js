// Login, registration, logout and page protection
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");

// Every page except login.html needs a token
if (!loginForm && !getToken()) goToLogin();

document.getElementById("logout-button")?.addEventListener("click", goToLogin);

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearErrors(loginForm);
  const email = loginForm.elements.email.value.trim();
  const password = loginForm.elements.password.value;

  const errors = {};
  if (!email) errors.email = "Enter your email";
  if (!password) errors.password = "Enter your password";
  if (Object.keys(errors).length > 0) return showErrors(loginForm, errors);

  showStatus("Loading...");
  try {
    const data = await request("/auth/login", "POST", { email, password });
    localStorage.setItem("token", data.token);
    location.href = "dashboard.html";
  } catch (error) {
    showStatus("Wrong email or password");
  }
});

registerForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearErrors(registerForm);
  const email = registerForm.elements.email.value.trim();
  const password = registerForm.elements.password.value;

  const errors = {};
  if (!email) errors.email = "Enter your email";
  if (password.length < 8) errors.password = "Password must have at least 8 characters";
  if (Object.keys(errors).length > 0) return showErrors(registerForm, errors);

  showStatus("Loading...");
  try {
    await request("/auth/register", "POST", { email, password });
    registerForm.reset();
    showStatus("Account created. You can log in now.");
  } catch (error) {
    showStatus("");
    if (error.status === 409) showErrors(registerForm, { email: "This email is already registered" });
    else {
      showStatus(error.message);
      showErrors(registerForm, error.fields || {});
    }
  }
});

// ---------- Dashboard ----------
const upcomingList = document.getElementById("upcoming-list");

function dueTag(item) {
  if (item.status === "overdue") return createElement("span", "Overdue", "tag tag-overdue");
  if (item.status === "due_today") return createElement("span", "Due today", "tag tag-soon");
  const days = daysUntil(item.due_date);
  return createElement("span", days === 1 ? "In 1 day" : "In " + days + " days", "tag tag-soon");
}

function upcomingRow(item) {
  const row = createElement("li");
  row.dataset.id = item.id;
  const info = createElement("div", "", "grow");
  info.append(
    createElement("strong", item.name),
    document.createElement("br"),
    createElement("span", "Due " + formatDate(item.due_date) + ", " + formatMoney(item.cost), "muted")
  );
  const button = createElement("button", "Record payment", "btn btn-secondary");
  button.type = "button";
  button.setAttribute("aria-label", "Record payment for " + item.name);
  button.addEventListener("click", () => recordPayment(item.id, button, loadDashboard));
  row.append(info, dueTag(item), button);
  return row;
}

function categoryRow(item, biggest) {
  const row = createElement("li");
  const track = createElement("div", "", "track");
  track.setAttribute("aria-hidden", "true");
  const bar = document.createElement("span");
  bar.style.width = (biggest > 0 ? (item.total / biggest) * 100 : 0) + "%";
  track.append(bar);
  row.append(createElement("span", item.category), track, createElement("span", formatMoney(item.total), "amount"));
  return row;
}

async function recordPayment(id, button, reload) {
  button.disabled = true; // no double payment on double click
  try {
    await request("/subscriptions/" + id + "/payments", "POST", {});
    await reload("Payment recorded");
  } catch (error) {
    showStatus(error.message);
    button.disabled = false;
  }
}

async function loadDashboard(message = "") {
  showStatus("Loading...");
  try {
    const [summary, upcoming] = await Promise.all([
      request("/summary"),
      request("/subscriptions/upcoming?days=7"),
    ]);
    const overdue = upcoming.filter((item) => item.status === "overdue").length;
    document.getElementById("summary-total").textContent = formatMoney(summary.monthly_total);
    document.getElementById("summary-count").textContent = summary.subscription_count;
    document.getElementById("summary-due").textContent = upcoming.length;
    const overdueTag = document.getElementById("summary-overdue");
    overdueTag.textContent = overdue + " overdue";
    overdueTag.hidden = overdue === 0;
    overdueTag.style.display = overdue === 0 ? "none" : ""; // .tag sets display, which beats the hidden attribute

    upcomingList.replaceChildren(...upcoming.map(upcomingRow));
    document.getElementById("upcoming-empty").hidden = upcoming.length > 0;
    const biggest = Math.max(0, ...summary.by_category.map((item) => item.total));
    document.getElementById("category-list").replaceChildren(
      ...summary.by_category.map((item) => categoryRow(item, biggest))
    );
    showStatus(message);
  } catch (error) {
    showStatus(error.message);
  }
}

if (upcomingList && getToken()) loadDashboard();

// ---------- Subscriptions page ----------
const subList = document.getElementById("subscription-list");

if (subList && getToken()) {
  const form = document.getElementById("subscription-form");
  const formTitle = document.getElementById("form-title");
  const idInput = document.getElementById("subscription-id");
  const categoryFilter = document.getElementById("filter-category");
  const sortSelect = document.getElementById("sort-by");
  const dialog = document.getElementById("delete-dialog");
  const emptyText = document.getElementById("subscription-empty");
  let subscriptions = [];
  let idToDelete = null;

  const actionButton = (text, action, item, className = "btn btn-secondary") => {
    const button = createElement("button", text, className);
    button.type = "button";
    button.dataset.action = action;
    button.setAttribute("aria-label", (action === "pay" ? "Record payment for " : text + " ") + item.name);
    return button;
  };

  const tableRow = (item) => {
    const row = createElement("tr");
    row.dataset.id = item.id;
    const name = createElement("td");
    name.append(createElement("strong", item.name));
    const actions = createElement("div", "", "actions");
    actions.append(
      actionButton("Pay", "pay", item),
      actionButton("Edit", "edit", item),
      actionButton("Delete", "delete", item, "btn btn-danger")
    );
    const actionsCell = createElement("td");
    actionsCell.append(actions);
    row.append(name, createElement("td", item.category), createElement("td", formatMoney(item.cost)),
      createElement("td", formatDate(item.due_date)), actionsCell);
    return row;
  };

  async function loadSubscriptions(message = "") {
    showStatus("Loading...");
    emptyText.hidden = true;
    const query = new URLSearchParams({ sort: sortSelect.value });
    if (categoryFilter.value) query.set("category", categoryFilter.value);
    try {
      subscriptions = await request("/subscriptions?" + query);
      subList.replaceChildren(...subscriptions.map(tableRow));
      emptyText.textContent = categoryFilter.value
        ? "No subscriptions in this category."
        : "No subscriptions yet. Add your first one using the form.";
      emptyText.hidden = subscriptions.length > 0;
      showStatus(message);
    } catch (error) {
      showStatus(error.message);
    }
  }

  function startEdit(item) {
    clearErrors(form);
    idInput.value = item.id;
    form.elements.name.value = item.name;
    form.elements.category.value = item.category;
    form.elements.cost.value = item.cost;
    form.elements.due_date.value = item.due_date;
    formTitle.textContent = "Edit subscription";
    form.elements.name.focus();
  }

  // Cancel (type="reset") also lands here
  form.addEventListener("reset", () => {
    clearErrors(form);
    idInput.value = ""; // reset does not clear hidden inputs
    formTitle.textContent = "Add subscription";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors(form);
    const data = {
      name: form.elements.name.value.trim(),
      category: form.elements.category.value,
      cost: Number(form.elements.cost.value),
      due_date: form.elements.due_date.value,
    };
    const errors = {};
    if (!data.name) errors.name = "Enter a name";
    if (!data.category) errors.category = "Choose a category";
    if (!(data.cost > 0)) errors.cost = "Enter a cost greater than 0";
    if (!data.due_date) errors.due_date = "Choose a date";
    if (Object.keys(errors).length > 0) return showErrors(form, errors);

    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    showStatus("Loading...");
    try {
      if (idInput.value) await request("/subscriptions/" + idInput.value, "PUT", data);
      else await request("/subscriptions", "POST", data);
      form.reset();
      await loadSubscriptions("Saved");
    } catch (error) {
      showStatus(error.message);
      showErrors(form, error.fields || {});
    }
    button.disabled = false;
  });

  // One listener for all row buttons
  subList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = Number(button.closest("tr").dataset.id);
    const item = subscriptions.find((s) => s.id === id);
    if (button.dataset.action === "edit") startEdit(item);
    if (button.dataset.action === "pay") recordPayment(id, button, loadSubscriptions);
    if (button.dataset.action === "delete") {
      idToDelete = id;
      dialog.returnValue = ""; // Esc must not repeat the last answer
      dialog.showModal();
    }
  });

  dialog.addEventListener("close", async () => {
    if (dialog.returnValue !== "confirm") return;
    try {
      await request("/subscriptions/" + idToDelete, "DELETE");
      if (Number(idInput.value) === idToDelete) form.reset();
      await loadSubscriptions("Subscription deleted");
    } catch (error) {
      showStatus(error.message);
    }
  });

  categoryFilter.addEventListener("change", () => loadSubscriptions());
  sortSelect.addEventListener("change", () => loadSubscriptions());
  loadSubscriptions();
}

// ---------- History page ----------
const historySelect = document.getElementById("history-subscription");

if (historySelect && getToken()) {
  const historyList = document.getElementById("history-list");
  const historySummary = document.getElementById("history-summary");
  const historyEmpty = document.getElementById("history-empty");

  async function loadPayments() {
    showStatus("Loading...");
    historyList.replaceChildren();
    historySummary.textContent = "";
    historyEmpty.hidden = true;
    const id = historySelect.value;
    try {
      const payments = await request("/subscriptions/" + id + "/payments");
      if (id !== historySelect.value) return; // the user already chose another one
      const total = payments.reduce((sum, p) => sum + p.amount, 0);
      historyList.replaceChildren(...payments.map((p) => {
        const row = createElement("tr");
        row.append(createElement("td", formatDate(p.paid_on, true)), createElement("td", formatMoney(p.amount)));
        return row;
      }));
      historySummary.textContent = payments.length + " payments, " + formatMoney(total) + " total";
      historyEmpty.textContent = "No payments recorded yet for this subscription.";
      historyEmpty.hidden = payments.length > 0;
      showStatus("");
    } catch (error) {
      showStatus(error.message);
    }
  }

  (async () => {
    showStatus("Loading...");
    try {
      const subscriptions = await request("/subscriptions?sort=name");
      historySelect.replaceChildren(...subscriptions.map((item) => {
        const option = createElement("option", item.name);
        option.value = item.id;
        return option;
      }));
      if (subscriptions.length === 0) {
        historyList.replaceChildren();
        historySummary.textContent = "";
        historyEmpty.textContent = "You have no subscriptions yet.";
        historyEmpty.hidden = false;
        return showStatus("");
      }
      await loadPayments();
    } catch (error) {
      showStatus(error.message);
    }
  })();
  historySelect.addEventListener("change", loadPayments);
}
