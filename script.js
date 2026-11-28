/* ==========================================================
   LifeLink – Local Blood Donor Directory
   Plain JavaScript (no frameworks).
   Data is saved in the browser using localStorage.
   ========================================================== */
"use strict";

/* ---------- 1. Constants ---------- */
const KEY_DONORS = "lifelink_donors";
const KEY_REQUESTS = "lifelink_requests";
const KEY_MESSAGES = "lifelink_messages";

// Demo only. A real website would check admin login on a server.
const ADMIN_PASSWORD = "admin123";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

// Who can donate to whom: patient's group -> groups that can give to that patient
const COMPATIBLE_DONORS = {
  "A+":  ["A+", "A-", "O+", "O-"],
  "A-":  ["A-", "O-"],
  "B+":  ["B+", "B-", "O+", "O-"],
  "B-":  ["B-", "O-"],
  "AB+": ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
  "AB-": ["A-", "B-", "AB-", "O-"],
  "O+":  ["O+", "O-"],
  "O-":  ["O-"]
};

/* ---------- 2. Data (arrays kept in memory, saved to localStorage) ---------- */
let donors = [];
let requests = [];
let messages = [];

let loggedInDonorId = null;   // donor currently logged in
let contactDonorId = null;    // donor selected in the contact dialog
let lastRequest = null;       // most recent request posted (used to prefill the contact form)
let isAdmin = false;

function loadData(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function saveData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn("Could not save data:", e);
  }
}

function saveAll() {
  saveData(KEY_DONORS, donors);
  saveData(KEY_REQUESTS, requests);
  saveData(KEY_MESSAGES, messages);
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* Sample (fictional) data so the site is not empty the first time */
function seedSampleData() {
  const now = new Date().toISOString();
  donors = [
    { id: makeId(), name: "Rahul Sharma",  age: 22, group: "O+",  city: "Pune", area: "Pimpri",      phone: "9000000001", pin: "1234", available: true,  verified: true,  createdAt: now },
    { id: makeId(), name: "Priya Patil",   age: 28, group: "A+",  city: "Pune", area: "Hinjewadi",   phone: "9000000002", pin: "1234", available: true,  verified: true,  createdAt: now },
    { id: makeId(), name: "Aman Verma",    age: 31, group: "B+",  city: "Pune", area: "Chinchwad",   phone: "9000000003", pin: "1234", available: false, verified: true,  createdAt: now },
    { id: makeId(), name: "Sneha Kulkarni",age: 25, group: "O-",  city: "Pune", area: "Akurdi",      phone: "9000000004", pin: "1234", available: true,  verified: false, createdAt: now },
    { id: makeId(), name: "Imran Shaikh",  age: 35, group: "AB+", city: "Mumbai", area: "Andheri",   phone: "9000000005", pin: "1234", available: true,  verified: true,  createdAt: now },
    { id: makeId(), name: "Neha Joshi",    age: 24, group: "A-",  city: "Mumbai", area: "Thane",     phone: "9000000006", pin: "1234", available: true,  verified: false, createdAt: now }
  ];
  requests = [
    { id: makeId(), patient: "Sunita Deshmukh", group: "O+", units: 2, hospital: "City General Hospital", city: "Pune", urgency: "Urgent",
      contactName: "Ajay Deshmukh", contactPhone: "9111111111", note: "Needed within 24 hours", status: "Open", createdAt: now }
  ];
  messages = [];
  saveAll();
}

function initData() {
  const d = loadData(KEY_DONORS);
  if (d === null) {
    seedSampleData();
  } else {
    donors = d;
    requests = loadData(KEY_REQUESTS) || [];
    messages = loadData(KEY_MESSAGES) || [];
  }
}

/* ---------- 3. Small helper functions ---------- */
const $ = (id) => document.getElementById(id);

// Stops users from injecting HTML/JS through form fields (XSS protection)
function esc(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// "Rahul Sharma" -> "Rahul S."
function maskName(fullName) {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return parts[0] + " " + parts[parts.length - 1][0].toUpperCase() + ".";
}

// "Sunita Deshmukh" -> "S. D."
function initials(fullName) {
  return fullName.trim().split(/\s+/).map((p) => p[0].toUpperCase() + ".").join(" ");
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function isValidPhone(phone) {
  return /^[6-9]\d{9}$/.test(phone); // Indian 10-digit mobile number
}

function sameText(a, b) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

let toastTimer;
function toast(message, isError) {
  const box = $("toast");
  box.textContent = message;
  box.className = "toast show" + (isError ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.className = "toast"; }, 3500);
}

function fillBloodGroupSelect(selectId, withAnyOption) {
  const select = $(selectId);
  select.innerHTML = "";
  if (withAnyOption) {
    select.innerHTML += '<option value="">Any group</option>';
  } else {
    select.innerHTML += '<option value="">Select group</option>';
  }
  BLOOD_GROUPS.forEach((g) => { select.innerHTML += `<option value="${g}">${g}</option>`; });
}

/* ---------- 4. Page navigation ---------- */
function showPage(name) {
  document.querySelectorAll(".page").forEach((p) => { p.hidden = true; });
  $("page-" + name).hidden = false;

  document.querySelectorAll(".nav-link").forEach((b) => {
    b.classList.toggle("active", b.dataset.page === name);
  });
  $("nav").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });

  // Refresh the content of the page we are opening
  if (name === "home") renderStats();
  if (name === "find") renderDonors();
  if (name === "board") renderBoard();
  if (name === "admin") renderAdmin();
  if (name === "profile") renderProfileArea();
}

/* ---------- 5. Home: statistics ---------- */
function renderStats() {
  const available = donors.filter((d) => d.available).length;
  const verified = donors.filter((d) => d.verified).length;
  const open = requests.filter((r) => r.status === "Open").length;
  $("stats").innerHTML = `
    <div class="stat"><strong>${donors.length}</strong><span>Registered donors</span></div>
    <div class="stat"><strong>${available}</strong><span>Available now</span></div>
    <div class="stat"><strong>${verified}</strong><span>Verified donors</span></div>
    <div class="stat"><strong>${open}</strong><span>Open requests</span></div>`;
}

/* ---------- 6. Find donors (search + filters) ---------- */
function donorCardHTML(donor, extraTag) {
  const verifiedTag = donor.verified
    ? '<span class="tag verified">✔ Verified</span>'
    : '<span class="tag unverified">Not verified</span>';
  const statusTag = donor.available
    ? '<span class="tag available">● Available</span>'
    : '<span class="tag unavailable">● Not available</span>';
  const disabled = donor.available ? "" : "disabled";

  return `
    <article class="card donor-card">
      <div class="blood-badge">${esc(donor.group)}</div>
      <div class="card-body">
        <h3>${esc(maskName(donor.name))} ${verifiedTag}</h3>
        <p>📍 ${esc(donor.area)}, ${esc(donor.city)}</p>
        <p>${statusTag} ${extraTag || ""}</p>
        <button class="btn btn-primary btn-small" data-action="contact" data-id="${donor.id}" ${disabled}>Request contact</button>
      </div>
    </article>`;
}

function renderDonors() {
  const group = $("fGroup").value;
  const place = $("fCity").value.trim().toLowerCase();
  const onlyAvailable = $("fAvailable").checked;
  const onlyVerified = $("fVerified").checked;

  const results = donors.filter((d) => {
    if (group && d.group !== group) return false;
    if (place && !(d.city.toLowerCase().includes(place) || d.area.toLowerCase().includes(place))) return false;
    if (onlyAvailable && !d.available) return false;
    if (onlyVerified && !d.verified) return false;
    return true;
  });

  $("resultCount").textContent = results.length + " donor(s) found";
  $("donorList").innerHTML = results.length
    ? results.map((d) => donorCardHTML(d)).join("")
    : '<p class="empty">No donors match your search. Try removing a filter.</p>';
}

/* ---------- 7. Register as donor ---------- */
function handleRegister(event) {
  event.preventDefault();
  const error = $("registerError");
  error.textContent = "";

  const name = $("rName").value.trim();
  const age = Number($("rAge").value);
  const group = $("rGroup").value;
  const city = $("rCity").value.trim();
  const area = $("rArea").value.trim();
  const phone = $("rPhone").value.trim();
  const pin = $("rPin").value.trim();
  const consent = $("rConsent").checked;

  if (name.length < 2) { error.textContent = "Please enter your full name."; return; }
  if (!age || age < 18 || age > 65) { error.textContent = "Donors must be between 18 and 65 years old."; return; }
  if (!group) { error.textContent = "Please select your blood group."; return; }
  if (!city || !area) { error.textContent = "Please enter your city and area."; return; }
  if (!isValidPhone(phone)) { error.textContent = "Enter a valid 10-digit mobile number."; return; }
  if (!/^\d{4}$/.test(pin)) { error.textContent = "PIN must be exactly 4 digits."; return; }
  if (!consent) { error.textContent = "You must give consent to be listed."; return; }
  if (donors.some((d) => d.phone === phone)) { error.textContent = "This mobile number is already registered."; return; }

  donors.push({
    id: makeId(), name, age, group, city, area, phone, pin,
    available: true, verified: false, createdAt: new Date().toISOString()
  });
  saveAll();

  $("registerForm").reset();
  toast("Thank you! You are now listed. An admin will verify your details.");
  showPage("find");
}

/* ---------- 8. Blood requests + matching ---------- */
function findMatches(request) {
  const allowedGroups = COMPATIBLE_DONORS[request.group];

  return donors
    .filter((d) => d.available && allowedGroups.includes(d.group))
    .map((d) => {
      let score = 0;
      if (d.group === request.group) score += 3;      // exact group match
      if (sameText(d.city, request.city)) score += 3; // same city
      if (d.verified) score += 2;                     // verified donor
      return { donor: d, score: score };
    })
    .sort((a, b) => b.score - a.score);
}

function handleRequest(event) {
  event.preventDefault();
  const error = $("requestError");
  error.textContent = "";

  const req = {
    id: makeId(),
    patient: $("qPatient").value.trim(),
    group: $("qGroup").value,
    units: Number($("qUnits").value),
    hospital: $("qHospital").value.trim(),
    city: $("qCity").value.trim(),
    urgency: $("qUrgency").value,
    contactName: $("qContactName").value.trim(),
    contactPhone: $("qContactPhone").value.trim(),
    note: $("qNote").value.trim(),
    status: "Open",
    createdAt: new Date().toISOString()
  };

  if (req.patient.length < 2) { error.textContent = "Please enter the patient's name."; return; }
  if (!req.group) { error.textContent = "Please select the blood group needed."; return; }
  if (!req.units || req.units < 1 || req.units > 10) { error.textContent = "Units must be between 1 and 10."; return; }
  if (!req.hospital || !req.city) { error.textContent = "Please enter the hospital and city."; return; }
  if (req.contactName.length < 2) { error.textContent = "Please enter your name."; return; }
  if (!isValidPhone(req.contactPhone)) { error.textContent = "Enter a valid 10-digit mobile number."; return; }

  requests.push(req);
  lastRequest = req;
  saveAll();

  // Show matching donors under the form
  const matches = findMatches(req);
  $("matchBox").hidden = false;
  $("matchList").innerHTML = matches.length
    ? matches.map((m) => donorCardHTML(m.donor, m.donor.group === req.group ? '<span class="tag match">Exact match</span>' : '<span class="tag match">Compatible</span>')).join("")
    : '<p class="empty">No available donors found right now. Your request is on the board for donors to see.</p>';

  $("requestForm").reset();
  $("qUnits").value = 1;
  toast("Request posted. " + matches.length + " matching donor(s) found.");
  $("matchBox").scrollIntoView({ behavior: "smooth" });
}

function renderBoard() {
  const urgencyOrder = { Critical: 0, Urgent: 1, Normal: 2 };
  const open = requests
    .filter((r) => r.status === "Open")
    .sort((a, b) => urgencyOrder[a.urgency] - urgencyOrder[b.urgency] || new Date(b.createdAt) - new Date(a.createdAt));

  $("boardList").innerHTML = open.length
    ? open.map((r) => `
      <article class="card request-card">
        <div class="blood-badge">${esc(r.group)}</div>
        <div class="card-body">
          <h3>${esc(r.units)} unit(s) needed <span class="tag ${esc(r.urgency)}">${esc(r.urgency)}</span></h3>
          <p>🏥 ${esc(r.hospital)}, ${esc(r.city)}</p>
          <p>Patient: ${esc(initials(r.patient))}</p>
          ${r.note ? `<p>📝 ${esc(r.note)}</p>` : ""}
          <p>Posted: ${formatDate(r.createdAt)}</p>
          <button class="btn btn-outline btn-small" data-action="fulfil" data-id="${r.id}">Mark as fulfilled</button>
        </div>
      </article>`).join("")
    : '<p class="empty">No open requests right now.</p>';
}

function markFulfilled(id) {
  const req = requests.find((r) => r.id === id);
  if (!req) return;
  const phone = prompt("To confirm, enter the mobile number used to post this request:");
  if (phone === null) return;
  if (phone.trim() !== req.contactPhone) { toast("Number does not match this request.", true); return; }
  req.status = "Fulfilled";
  saveAll();
  renderBoard();
  toast("Request marked as fulfilled. Thank you!");
}

/* ---------- 9. Contact mediation (dialog) ---------- */
function openContactDialog(donorId) {
  const donor = donors.find((d) => d.id === donorId);
  if (!donor) return;
  contactDonorId = donorId;

  $("contactTitle").textContent = "Contact " + maskName(donor.name) + " (" + donor.group + ")";
  $("cName").value = lastRequest ? lastRequest.contactName : "";
  $("cPhone").value = lastRequest ? lastRequest.contactPhone : "";
  $("cMessage").value = lastRequest
    ? `Hello, ${lastRequest.units} unit(s) of ${lastRequest.group} blood are needed at ${lastRequest.hospital}, ${lastRequest.city} (${lastRequest.urgency}). Can you help?`
    : "";
  $("contactError").textContent = "";
  $("contactDialog").showModal();
}

function handleContactSubmit(event) {
  event.preventDefault();
  const error = $("contactError");
  const name = $("cName").value.trim();
  const phone = $("cPhone").value.trim();
  const text = $("cMessage").value.trim();

  if (name.length < 2) { error.textContent = "Please enter your name."; return; }
  if (!isValidPhone(phone)) { error.textContent = "Enter a valid 10-digit mobile number."; return; }
  if (text.length < 5) { error.textContent = "Please write a short message."; return; }

  messages.push({
    id: makeId(), donorId: contactDonorId,
    fromName: name, fromPhone: phone, text: text,
    createdAt: new Date().toISOString()
  });
  saveAll();

  $("contactDialog").close();
  toast("Request sent. The donor will decide whether to call you.");
}

/* ---------- 10. Donor login + dashboard (consent controls) ---------- */
function handleLogin(event) {
  event.preventDefault();
  const phone = $("lPhone").value.trim();
  const pin = $("lPin").value.trim();
  const donor = donors.find((d) => d.phone === phone && d.pin === pin);

  if (!donor) { $("loginError").textContent = "Wrong mobile number or PIN."; return; }

  $("loginError").textContent = "";
  $("loginForm").reset();
  loggedInDonorId = donor.id;
  renderProfileArea();
}

function renderProfileArea() {
  const donor = donors.find((d) => d.id === loggedInDonorId);

  if (!donor) {
    loggedInDonorId = null;
    $("loginForm").hidden = false;
    $("dashboard").hidden = true;
    return;
  }

  $("loginForm").hidden = true;
  $("dashboard").hidden = false;

  const myMessages = messages
    .filter((m) => m.donorId === donor.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Open requests whose patient group can receive this donor's blood
  const matchingRequests = requests.filter(
    (r) => r.status === "Open" && COMPATIBLE_DONORS[r.group].includes(donor.group)
  );

  $("dashboard").innerHTML = `
    <div class="card">
      <div class="dash-head">
        <h3>Hello, ${esc(donor.name.split(" ")[0])} (${esc(donor.group)})</h3>
        <button class="btn btn-outline btn-small" data-action="logout">Log out</button>
      </div>
      <p>📍 ${esc(donor.area)}, ${esc(donor.city)} &nbsp;|&nbsp;
         ${donor.verified ? '<span class="tag verified">✔ Verified</span>' : '<span class="tag unverified">Not verified yet</span>'}
         ${donor.available ? '<span class="tag available">● Available</span>' : '<span class="tag unavailable">● Not available</span>'}</p>
      <div class="card-actions">
        <button class="btn btn-primary btn-small" data-action="toggle-available">
          ${donor.available ? "Set as Not available" : "Set as Available"}
        </button>
        <button class="btn btn-danger btn-small" data-action="delete-profile">Delete my data</button>
      </div>
    </div>

    <div class="dash-grid">
      <div>
        <h3>Contact requests for you (${myMessages.length})</h3>
        ${myMessages.length ? myMessages.map((m) => `
          <div class="message">
            <strong>${esc(m.fromName)}</strong> – <a href="tel:${esc(m.fromPhone)}">${esc(m.fromPhone)}</a>
            <p>${esc(m.text)}</p>
            <small class="muted">${formatDate(m.createdAt)}</small>
          </div>`).join("") : '<p class="muted">No requests yet.</p>'}
      </div>
      <div>
        <h3>Open requests you can help with (${matchingRequests.length})</h3>
        ${matchingRequests.length ? matchingRequests.map((r) => `
          <div class="message">
            <strong>${esc(r.group)}</strong> – ${esc(r.units)} unit(s) <span class="tag ${esc(r.urgency)}">${esc(r.urgency)}</span>
            <p>${esc(r.hospital)}, ${esc(r.city)}</p>
          </div>`).join("") : '<p class="muted">No matching open requests.</p>'}
      </div>
    </div>`;
}

function toggleAvailability() {
  const donor = donors.find((d) => d.id === loggedInDonorId);
  if (!donor) return;
  donor.available = !donor.available;
  saveAll();
  renderProfileArea();
  toast(donor.available ? "You are now visible as Available." : "You are now hidden from searches.");
}

function deleteProfile() {
  const donor = donors.find((d) => d.id === loggedInDonorId);
  if (!donor) return;
  if (!confirm("This will permanently delete your donor profile and messages. Continue?")) return;

  donors = donors.filter((d) => d.id !== donor.id);
  messages = messages.filter((m) => m.donorId !== donor.id);
  saveAll();
  loggedInDonorId = null;
  renderProfileArea();
  toast("Your data has been deleted.");
}

function logout() {
  loggedInDonorId = null;
  renderProfileArea();
}

/* ---------- 11. Admin (demo verification) ---------- */
function openAdmin() {
  if (!isAdmin) {
    const pass = prompt("Admin password (demo: admin123):");
    if (pass === null) return;
    if (pass !== ADMIN_PASSWORD) { toast("Wrong password.", true); return; }
    isAdmin = true;
  }
  showPage("admin");
}

function renderAdmin() {
  $("adminBody").innerHTML = donors.map((d) => `
    <tr>
      <td>${esc(d.name)}</td>
      <td>${esc(d.group)}</td>
      <td>${esc(d.area)}, ${esc(d.city)}</td>
      <td>${esc(d.phone)}</td>
      <td>${d.verified ? '<span class="tag verified">Verified</span>' : '<span class="tag unverified">Pending</span>'}</td>
      <td>
        <button class="btn btn-outline btn-small" data-action="verify" data-id="${d.id}">${d.verified ? "Unverify" : "Verify"}</button>
        <button class="btn btn-danger btn-small" data-action="remove" data-id="${d.id}">Remove</button>
      </td>
    </tr>`).join("");
}

function toggleVerify(id) {
  const donor = donors.find((d) => d.id === id);
  if (!donor) return;
  donor.verified = !donor.verified;
  saveAll();
  renderAdmin();
}

function removeDonor(id) {
  if (!confirm("Remove this donor?")) return;
  donors = donors.filter((d) => d.id !== id);
  messages = messages.filter((m) => m.donorId !== id);
  saveAll();
  renderAdmin();
}

/* ---------- 12. Event listeners ---------- */
function setupEvents() {
  // One click listener handles every button with data-page or data-action
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-page], [data-action]");
    if (!el) return;

    if (el.dataset.page) { showPage(el.dataset.page); return; }

    const id = el.dataset.id;
    switch (el.dataset.action) {
      case "contact": openContactDialog(id); break;
      case "fulfil": markFulfilled(id); break;
      case "toggle-available": toggleAvailability(); break;
      case "delete-profile": deleteProfile(); break;
      case "logout": logout(); break;
      case "admin": openAdmin(); break;
      case "verify": toggleVerify(id); break;
      case "remove": removeDonor(id); break;
    }
  });

  $("menuBtn").addEventListener("click", () => $("nav").classList.toggle("open"));

  // Live search on the Find Donors page
  ["fGroup", "fCity", "fAvailable", "fVerified"].forEach((id) => {
    $(id).addEventListener("input", renderDonors);
  });

  $("registerForm").addEventListener("submit", handleRegister);
  $("requestForm").addEventListener("submit", handleRequest);
  $("loginForm").addEventListener("submit", handleLogin);
  $("contactForm").addEventListener("submit", handleContactSubmit);
  $("cancelContact").addEventListener("click", () => $("contactDialog").close());
}

/* ---------- 13. Start the app ---------- */
function init() {
  initData();
  fillBloodGroupSelect("fGroup", true);
  fillBloodGroupSelect("rGroup", false);
  fillBloodGroupSelect("qGroup", false);
  setupEvents();
  showPage("home");
}

init();
