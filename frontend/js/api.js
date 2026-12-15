// All requests to the backend go through this file (see docs/api-contract.md)
const API_URL = "http://localhost:3000/api";

function getToken() {
  return localStorage.getItem("token");
}

function goToLogin() {
  localStorage.removeItem("token");
  location.href = "login.html";
}

async function request(path, method = "GET", body) {
  const headers = {};
  if (getToken()) headers["Authorization"] = "Bearer " + getToken();
  if (body) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(API_URL + path, {
      method: method,
      headers: headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Check that the backend is running.");
  }

  // 204 means "done, nothing to return" (delete)
  if (response.status === 204) return null;

  const data = await response.json().catch(() => null);
  if (response.ok) return data;

  // The token is missing or expired (a wrong password on the login page is not this case)
  if (response.status === 401 && path !== "/auth/login") goToLogin();

  const error = new Error(data?.error?.message || "Something went wrong. Please try again.");
  error.fields = data?.error?.fields || {};
  error.status = response.status;
  throw error;
}
