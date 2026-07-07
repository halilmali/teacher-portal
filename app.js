/* ========================================
   Teacher Portal — Homework & Parent Communication
   Firebase v9+ Modular SDK + Gmail API
   ======================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  onSnapshot,
  orderBy,
  where,
  limit,
  serverTimestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

/* ========================================
   🔧 CONFIGURATION
   Loaded from config.js — see config.example.js for setup.
   ======================================== */
const firebaseConfig = window.CONFIG?.firebaseConfig;
if (!firebaseConfig?.apiKey) {
  console.error("❌ Missing Firebase config. Copy config.example.js to config.js and fill in your values.");
  document.body.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;padding:40px;text-align:center;">
    <div>
      <h1 style="color:#ef4444;">⚠️ Configuration Missing</h1>
      <p style="color:#6b7280;font-size:1.1rem;max-width:500px;line-height:1.6;">
        Copy <code style="background:#f3f4f6;padding:2px 6px;border-radius:4px;">config.example.js</code> 
        to <code style="background:#f3f4f6;padding:2px 6px;border-radius:4px;">config.js</code> and fill in 
        your Firebase project credentials before using this app.
      </p>
    </div>
  </div>`;
  throw new Error("Missing Firebase config — app cannot start.");
}

/* ========================================
   INITIALIZE FIREBASE
   ======================================== */
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

// Request Gmail send scope so we can email parents
provider.addScope("https://www.googleapis.com/auth/gmail.send");

/* ========================================
   STATE
   ======================================== */
let currentUser = null;
let accessToken = null;
let tokenExpiresAt = 0;
let unsubscribeClasses = null;
let unsubscribeHomework = null;
let unsubscribeClassStudents = null;
let unsubscribeTeachers = null;
let unsubscribeEmailLog = null;
let allStudents = [];       // students for current class view
let currentClassId = null;
let currentClassName = "";
let parsedImportData = [];
let allCompletions = new Map();  // key: `${hwId}_${studentId}` → true if completed
let parsedHomeworkImportData = [];  // parsed homework rows for import preview
let expandedHomeworkId = null;   // currently expanded homework id
let unsubscribeCompletions = null;

/* ========================================
   DOM REFS
   ======================================== */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

/* General */
const loginScreen          = $("#loginScreen");
const dashboardScreen      = $("#dashboardScreen");
const googleSignInBtn      = $("#googleSignInBtn");
const logoutBtn            = $("#logoutBtn");
const logoutFromDeniedBtn  = $("#logoutFromDeniedBtn");
const userAvatar           = $("#userAvatar");
const userEmail            = $("#userEmail");
const toastContainer       = $("#toastContainer");
const homeLink             = $("#homeLink");
const accessDenied         = $("#accessDenied");

/* Dashboard */
const dashboardView       = $("#dashboardView");
const totalClassesEl      = $("#totalClasses");
const totalStudentsEl     = $("#totalStudents");
const pendingHomeworkEl   = $("#pendingHomework");
const overdueHomeworkEl   = $("#overdueHomework");
const classGrid           = $("#classGrid");
const classSection        = $("#classSection");
const loadingState        = $("#loadingState");
const emptyState          = $("#emptyState");
const errorState          = $("#errorState");
const errorMessage        = $("#errorMessage");
const retryBtn            = $("#retryBtn");
const emptyCreateClassBtn = $("#emptyCreateClassBtn");
const createClassBtn      = $("#createClassBtn");
const adminFilterBar      = $("#adminFilterBar");
const adminTeacherFilter  = $("#adminTeacherFilter");

/* Modal */
const modalOverlay        = $("#modalOverlay");
const modalTitle          = $("#modalTitle");
const modalClassName      = $("#modalClassName");
const modalClassDesc      = $("#modalClassDesc");
const modalSaveBtn        = $("#modalSaveBtn");
const modalCancelBtn      = $("#modalCancelBtn");
const modalCloseBtn       = $("#modalCloseBtn");

/* Teachers */
const teachersView         = $("#teachersView");
const adminToggleBtn       = $("#adminToggleBtn");
const adminView             = $("#adminView");
const backFromAdminBtn      = $("#backFromAdminBtn");
const adminTabs             = $$(".admin-tab");
const adminTabTemplates     = $("#adminTabTemplates");
const adminTabEmailTemplates = $("#adminTabEmailTemplates");
const adminTemplateName     = $("#adminTemplateName");
const adminTemplateDesc     = $("#adminTemplateDesc");
const adminCreateTemplateBtn = $("#adminCreateTemplateBtn");
const adminTemplateSelect   = $("#adminTemplateSelect");
const adminTemplateStudents = $("#adminTemplateStudents");
const adminStudentName      = $("#adminStudentName");
const adminParentName       = $("#adminParentName");
const adminParentEmail      = $("#adminParentEmail");
const adminAddStudentBtn    = $("#adminAddStudentBtn");
const adminBulkNames        = $("#adminBulkNames");
const adminBulkEmails       = $("#adminBulkEmails");
const adminBulkAddBtn       = $("#adminBulkAddBtn");
const adminUploadArea       = $("#adminUploadArea");
const adminFileInput        = $("#adminFileInput");
const adminTemplateNameDisplay = $("#adminTemplateNameDisplay");
const adminTemplateStudentCount = $("#adminTemplateStudentCount");
const adminStudentBody      = $("#adminStudentBody");
const adminTemplateCount    = $("#adminTemplateCount");
const adminTemplateList     = $("#adminTemplateList");
const modalTemplateSelect    = $("#modalTemplateSelect");
const modalTemplateInfo      = $("#modalTemplateInfo");

/* Admin Email Templates */
const adminEmailTemplateName    = $("#adminEmailTemplateName");
const adminEmailTemplateSubject = $("#adminEmailTemplateSubject");
const adminEmailTemplateBody    = $("#adminEmailTemplateBody");
const adminSaveEmailTemplateBtn = $("#adminSaveEmailTemplateBtn");
const adminCancelEmailTemplateEdit = $("#adminCancelEmailTemplateEdit");
const adminEmailTemplateEditHint = $("#adminEmailTemplateEditHint");
const adminEmailTemplateCount   = $("#adminEmailTemplateCount");
const adminEmailTemplateList    = $("#adminEmailTemplateList");

/* Admin Tab - Admins */
const adminTabAdmins         = $("#adminTabAdmins");
const adminEmailInput        = $("#adminEmailInput");
const adminAddAdminBtn       = $("#adminAddAdminBtn");
const adminBulkAdminEmails   = $("#adminBulkAdminEmails");
const adminAddAdminsBulkBtn  = $("#adminAddAdminsBulkBtn");
const adminAdminCount        = $("#adminAdminCount");
const adminAdminBody         = $("#adminAdminBody");
const adminPrimaryAdminDisplay = $("#adminPrimaryAdminDisplay");

const teachersToggleBtn    = $("#teachersToggleBtn");
const backFromTeachersBtn  = $("#backFromTeachersBtn");
const teacherAddSection    = $("#teacherAddSection");
const teacherEmailInput    = $("#teacherEmailInput");
const addTeacherBtn        = $("#addTeacherBtn");
const teacherBulkInput     = $("#teacherBulkInput");
const addTeachersBulkBtn   = $("#addTeachersBulkBtn");
const teacherTableBody     = $("#teacherTableBody");
const teacherCount         = $("#teacherCount");

/* Email Log */
const logView              = $("#logView");
const logToggleBtn         = $("#logToggleBtn");
const backFromLogBtn       = $("#backFromLogBtn");
const logTableBody         = $("#logTableBody");
const logCount             = $("#logCount");

/* Class Detail */
const classDetailView      = $("#classDetailView");
const backFromClassBtn     = $("#backFromClassBtn");
const classNameDisplay     = $("#classNameDisplay");
const classDescDisplay     = $("#classDescDisplay");
const deleteClassBtn       = $("#deleteClassBtn");

/* Tabs */
const tabs                 = $$(".tab");
const tabHomework           = $("#tabHomework");
const tabStudents           = $("#tabStudents");
const tabEmail              = $("#tabEmail");

/* Homework Tab */
const hwTitleInput         = $("#hwTitleInput");
const hwDueDateInput       = $("#hwDueDateInput");
const hwDescInput          = $("#hwDescInput");
const addHomeworkBtn       = $("#addHomeworkBtn");
const homeworkList         = $("#homeworkList");
const hwCount              = $("#hwCount");
const hwUploadArea         = $("#hwUploadArea");
const hwFileInput          = $("#hwFileInput");
const hwUploadPreview      = $("#hwUploadPreview");
const hwPreviewBody        = $("#hwPreviewBody");
const hwPreviewCount       = $("#hwPreviewCount");
const hwImportBtn          = $("#hwImportBtn");
const hwCancelPreviewBtn   = $("#hwCancelPreviewBtn");
const exportHomeworkBtn    = $("#exportHomeworkBtn");
const deleteAllHomeworkBtn = $("#deleteAllHomeworkBtn");

/* Students Tab */
const studentNameInput     = $("#studentNameInput");
const parentNameInput      = $("#parentNameInput");
const parentEmailInput     = $("#parentEmailInput");
const addStudentBtn        = $("#addStudentBtn");
const studentBulkInput     = $("#studentBulkInput");
const parentEmailBulkInput = $("#parentEmailBulkInput");
const addStudentsBulkBtn   = $("#addStudentsBulkBtn");
const uploadArea           = $("#uploadArea");
const fileInput            = $("#fileInput");
const uploadPreview        = $("#uploadPreview");
const previewBody          = $("#previewBody");
const previewCount         = $("#previewCount");
const importBtn            = $("#importBtn");
const cancelPreviewBtn     = $("#cancelPreviewBtn");
const classStudentBody     = $("#classStudentBody");
const classStudentCount    = $("#classStudentCount");

/* Email Tab */
const emailHomeworkSelect  = $("#emailHomeworkSelect");
const emailSubjectInput    = $("#emailSubjectInput");
const emailBodyInput       = $("#emailBodyInput");
const sendEmailBtn         = $("#sendEmailBtn");
const emailSenderDisplay   = $("#emailSenderDisplay");
const previewRecipients    = $("#previewRecipients");
const previewSubject       = $("#previewSubject");
const previewMessage       = $("#previewMessage");
const emailRecipientCount  = $("#emailRecipientCount");
const emailStudentSelection = $("#emailStudentSelection");
const emailStudentList     = $("#emailStudentList");
const emailSelectAllBtn    = $("#emailSelectAllBtn");
const emailSelectIncompleteBtn = $("#emailSelectIncompleteBtn");

// Track selected student IDs for email
let emailSelectedStudents = new Set();

/* Admin */
let isAdmin = false;
let adminFilterTeacher = ""; // selected teacher email for dashboard filter
let adminTemplateStudentList = [];  // students for selected admin template
let adminTemplateId = null;      // currently selected admin template id
let adminAllTemplates = [];
let adminEditingEmailTemplateId = null; // id of email template being edited
let allEmailTemplates = []; // cached email templates from Firestore

// Set the primary admin display once
const primaryAdminEmail = window.CONFIG?.adminEmail || "";
if (primaryAdminEmail && adminPrimaryAdminDisplay) {
  adminPrimaryAdminDisplay.textContent = primaryAdminEmail;
}


/* Progress Tab */
const tabProgress          = $("#tabProgress");
const progressMatrix       = $("#progressMatrix");
const progressEmpty        = $("#progressEmpty");
const progressCount        = $("#progressCount");
const exportProgressBtn    = $("#exportProgressBtn");

/* ========================================
   TOAST SYSTEM
   ======================================== */
function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.classList.add("toast-out");
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

/* ========================================
   AUTH STATE MANAGEMENT
   ======================================== */
onAuthStateChanged(auth, async (user) => {
  console.log("Auth state changed:", user ? user.email : "null");
  if (user) {
    currentUser = user;

    const authorized = await checkIfAllowed(user.email);
    if (authorized) {
      // Check if user is admin
      isAdmin = await checkIfAdmin(user.email);
      showDashboardView();
      setupClassListener();
      // Set default due date to 7 days from now if input exists
      if (hwDueDateInput) {
        const future = new Date();
        future.setDate(future.getDate() + 7);
        hwDueDateInput.value = future.toISOString().split("T")[0];
      }
    } else {
      showAccessDenied();
    }
  } else {
    currentUser = null;
    accessToken = null;
    isAdmin = false;
    showLogin();
    cleanupListeners();
  }
});

function cleanupListeners() {
  if (unsubscribeClasses) { unsubscribeClasses(); unsubscribeClasses = null; }
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeCompletions) { unsubscribeCompletions(); unsubscribeCompletions = null; }
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
  if (unsubscribeAdmins) { unsubscribeAdmins(); unsubscribeAdmins = null; }
}

/* ========================================
   ADMIN VIEW
   ======================================== */
adminToggleBtn.addEventListener("click", () => {
  dashboardView.style.display = "none";
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  logView.style.display = "none";
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
  adminView.style.display = "block";
  activateAdminTab("templates");
  loadAdminTemplates();
});

backFromAdminBtn.addEventListener("click", () => {
  adminView.style.display = "none";
  dashboardView.style.display = "block";
});

function activateAdminTab(tabName) {
  adminTabs.forEach((t) => t.classList.toggle("active", t.dataset.adminTab === tabName));
  adminTabTemplates.classList.toggle("active", tabName === "templates");
  adminTabEmailTemplates.classList.toggle("active", tabName === "emailtemplates");
  adminTabAdmins.classList.toggle("active", tabName === "admins");
  if (tabName === "emailtemplates") {
    loadAdminEmailTemplates();
  }
  if (tabName === "admins") {
    setupAdminsListener();
  }
}

adminTabs.forEach((tab) => {
  tab.addEventListener("click", () => activateAdminTab(tab.dataset.adminTab));
});

/* ========================================
   ADMIN — CLASS TEMPLATES
   ======================================== */

// Load admin templates
async function loadAdminTemplates() {
  try {
    const templatesRef = collection(db, "adminClasses");
    const q = query(templatesRef, orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    adminAllTemplates = [];
    snap.forEach((d) => adminAllTemplates.push({ id: d.id, ...d.data() }));
    renderAdminTemplateList();
    updateAdminTemplateSelect();
  } catch (error) {
    console.error("Error loading admin templates:", error);
    showToast("Failed to load templates.", "error");
  }
}

function renderAdminTemplateList() {
  adminTemplateCount.textContent = adminAllTemplates.length;

  if (adminAllTemplates.length === 0) {
    adminTemplateList.innerHTML = `
      <div class="empty-state" style="display:flex;padding:40px 20px;">
        <p style="font-size:0.9rem;color:var(--color-text-tertiary);">No templates created yet. Create one above!</p>
      </div>`;
    return;
  }

  adminTemplateList.innerHTML = adminAllTemplates
    .map(
      (t) => `
      <div class="admin-template-card">
        <div class="admin-template-info">
          <h4>${escapeHtml(t.name)}</h4>
          ${t.description ? `<p>${escapeHtml(t.description)}</p>` : ""}
          <div class="student-count">${(t.students && t.students.length) || 0} students</div>
        </div>
        <div class="admin-template-actions">
          <button class="btn btn-small btn-outline" onclick="document.querySelector('#adminTemplateSelect').value='${t.id}'; document.querySelector('#adminTemplateSelect').dispatchEvent(new Event('change'))">Edit Students</button>
          <button class="btn btn-small btn-outline delete-template-btn" data-template-id="${t.id}" data-template-name="${escapeHtml(t.name)}" style="color:var(--color-error);">Delete</button>
        </div>
      </div>`
    )
    .join("");

  document.querySelectorAll(".delete-template-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.templateId;
      const name = btn.dataset.templateName;
      if (confirm(`Delete template "${name}" and all its students?`)) {
        try {
          await deleteDoc(doc(db, "adminClasses", id));
          showToast(`Deleted "${name}".`, "info");
          loadAdminTemplates();
          if (adminTemplateId === id) {
            adminTemplateId = null;
            adminTemplateStudentList = [];
            adminTemplateStudents.style.display = "none";
          }
        } catch (error) {
          console.error("Error deleting template:", error);
          showToast("Failed to delete template.", "error");
        }
      }
    });
  });
}

function updateAdminTemplateSelect() {
  const currentVal = adminTemplateSelect.value;
  adminTemplateSelect.innerHTML = `
    <option value="">— Select a template —</option>
    ${adminAllTemplates
      .map((t) => `<option value="${t.id}">${escapeHtml(t.name)} (${(t.students && t.students.length) || 0} students)</option>`)
      .join("")}
  `;
  if (currentVal && adminAllTemplates.find((t) => t.id === currentVal)) {
    adminTemplateSelect.value = currentVal;
  }
}

// Create template
adminCreateTemplateBtn.addEventListener("click", async () => {
  const name = adminTemplateName.value.trim();
  if (!name) { showToast("Please enter a template name.", "error"); return; }

  adminCreateTemplateBtn.disabled = true;
  adminCreateTemplateBtn.textContent = "Creating...";

  try {
    await addDoc(collection(db, "adminClasses"), {
      name,
      description: adminTemplateDesc.value.trim(),
      students: [],
      createdBy: currentUser.email,
      createdAt: serverTimestamp()
    });
    showToast(`Template "${name}" created! ✅`, "success");
    adminTemplateName.value = "";
    adminTemplateDesc.value = "";
    loadAdminTemplates();
  } catch (error) {
    console.error("Error creating template:", error);
    showToast("Failed to create template.", "error");
  }

  adminCreateTemplateBtn.disabled = false;
  adminCreateTemplateBtn.textContent = "Create Template";
});

/* ========================================
   ADMIN — MANAGE ADMINS
   ======================================== */
let unsubscribeAdmins = null;

function setupAdminsListener() {
  if (unsubscribeAdmins) unsubscribeAdmins();

  const adminsRef = collection(db, "admins");

  unsubscribeAdmins = onSnapshot(
    adminsRef,
    (snapshot) => {
      const admins = [];
      snapshot.forEach((d) => admins.push({ id: d.id, email: d.data().email || d.id }));
      renderAdminList(admins);
    },
    (error) => {
      console.error("Admins listener error:", error);
      showToast("Failed to load admin list.", "error");
    }
  );

  // Primary admin display is set once from config
  // (the info card visibility is handled by the HTML's inline styles)
}

function renderAdminList(admins) {
  adminAdminCount.textContent = admins.length;

  if (admins.length === 0) {
    adminAdminBody.innerHTML = `<tr><td colspan="2" class="student-table-empty">No additional admins added yet.</td></tr>`;
    return;
  }

  adminAdminBody.innerHTML = admins
    .map(
      (a) => `
      <tr>
        <td>${escapeHtml(a.email)}${a.email.toLowerCase() === (currentUser?.email || "").toLowerCase() ? ' <span class="badge badge-primary" style="font-size:0.72rem;padding:1px 6px;border-radius:4px;">You</span>' : ""}</td>
        <td style="width:60px;">
          <button class="btn-icon delete-admin-btn" data-admin-id="${escapeHtml(a.id)}" data-admin-email="${escapeHtml(a.email)}" title="Remove ${escapeHtml(a.email)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </td>
      </tr>`
    )
    .join("");

  document.querySelectorAll(".delete-admin-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.adminId;
      const email = btn.dataset.adminEmail;
      if (email.toLowerCase() === currentUser?.email?.toLowerCase()) {
        showToast("You cannot remove yourself!", "error");
        return;
      }
      if (confirm(`Remove ${email} from admins?`)) {
        try {
          await deleteDoc(doc(db, "admins", id));
          showToast(`Removed ${email} from admins.`, "info");
        } catch (error) {
          console.error("Error removing admin:", error);
          showToast("Failed to remove admin.", "error");
        }
      }
    });
  });
}

// Add single admin
adminAddAdminBtn.addEventListener("click", async () => {
  const email = adminEmailInput.value.trim().toLowerCase();
  if (!email) { showToast("Please enter an email.", "error"); return; }
  if (!email.includes("@")) { showToast("Please enter a valid email.", "error"); return; }

  adminAddAdminBtn.disabled = true;
  adminAddAdminBtn.textContent = "Adding...";

  try {
    await setDoc(doc(db, "admins", email), { email });
    showToast(`Added ${email} as admin! ✅`, "success");
    adminEmailInput.value = "";
  } catch (error) {
    console.error("Error adding admin:", error);
    showToast("Failed to add admin.", "error");
  }

  adminAddAdminBtn.disabled = false;
  adminAddAdminBtn.textContent = "Add Admin";
});

// Bulk add admins
adminAddAdminsBulkBtn.addEventListener("click", async () => {
  const rawEmails = adminBulkAdminEmails.value;
  const emails = rawEmails
    .split(/\n|,/)
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l.length > 0 && l.includes("@"));

  if (emails.length === 0) { showToast("Please enter at least one valid email.", "error"); return; }

  adminAddAdminsBulkBtn.disabled = true;
  adminAddAdminsBulkBtn.textContent = `Adding ${emails.length}...`;

  try {
    const batch = writeBatch(db);
    emails.forEach((email) => {
      const ref = doc(db, "admins", email);
      batch.set(ref, { email });
    });
    await batch.commit();
    showToast(`Added ${emails.length} admins! ✅`, "success");
    adminBulkAdminEmails.value = "";
  } catch (error) {
    console.error("Error adding admins (bulk):", error);
    showToast("Failed to add admins.", "error");
  }

  adminAddAdminsBulkBtn.disabled = false;
  adminAddAdminsBulkBtn.textContent = "Add Admins";
});

/* ========================================
   ADMIN — EMAIL TEMPLATES
   ======================================== */

async function loadAdminEmailTemplates() {
  try {
    const templatesRef = collection(db, "emailTemplates");
    const q = query(templatesRef, orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    allEmailTemplates = [];
    snap.forEach((d) => allEmailTemplates.push({ id: d.id, ...d.data() }));
    renderAdminEmailTemplateList();
  } catch (error) {
    console.error("Error loading email templates:", error);
    showToast("Failed to load email templates.", "error");
  }
}

function renderAdminEmailTemplateList() {
  adminEmailTemplateCount.textContent = allEmailTemplates.length;

  if (allEmailTemplates.length === 0) {
    adminEmailTemplateList.innerHTML = `
      <div class="empty-state" style="display:flex;padding:40px 20px;">
        <p style="font-size:0.9rem;color:var(--color-text-tertiary);">No email templates created yet. Create one above!</p>
      </div>`;
    return;
  }

  adminEmailTemplateList.innerHTML = allEmailTemplates
    .map(
      (t) => `
      <div class="admin-template-card">
        <div class="admin-template-info">
          <h4>${escapeHtml(t.name)}</h4>
          <p style="font-size:0.75rem;color:var(--color-text-tertiary);">Subject: ${escapeHtml(t.subject || "—")}</p>
          <p style="font-size:0.72rem;color:var(--color-text-tertiary);margin-top:2px;">Body: ${escapeHtml((t.body || "").substring(0, 80))}${(t.body || "").length > 80 ? "…" : ""}</p>
        </div>
        <div class="admin-template-actions">
          <button class="btn btn-small btn-outline edit-email-template-btn" data-template-id="${t.id}">Edit</button>
          <button class="btn btn-small btn-outline delete-email-template-btn" data-template-id="${t.id}" data-template-name="${escapeHtml(t.name)}" style="color:var(--color-error);">Delete</button>
        </div>
      </div>`
    )
    .join("");

  // Edit buttons
  document.querySelectorAll(".edit-email-template-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.templateId;
      const template = allEmailTemplates.find((t) => t.id === id);
      if (!template) return;
      adminEditingEmailTemplateId = id;
      adminEmailTemplateName.value = template.name || "";
      adminEmailTemplateSubject.value = template.subject || "";
      adminEmailTemplateBody.value = template.body || "";
      adminSaveEmailTemplateBtn.textContent = "Update Template";
      adminCancelEmailTemplateEdit.style.display = "";
      adminEmailTemplateEditHint.style.display = "block";
      adminEmailTemplateName.focus();
    });
  });

  // Delete buttons
  document.querySelectorAll(".delete-email-template-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.templateId;
      const name = btn.dataset.templateName;
      if (confirm(`Delete email template "${name}"?`)) {
        try {
          await deleteDoc(doc(db, "emailTemplates", id));
          showToast(`Deleted "${name}".`, "info");
          loadAdminEmailTemplates();
        } catch (error) {
          console.error("Error deleting email template:", error);
          showToast("Failed to delete template.", "error");
        }
      }
    });
  });
}

// Cancel edit
adminCancelEmailTemplateEdit.addEventListener("click", () => {
  adminEditingEmailTemplateId = null;
  adminEmailTemplateName.value = "";
  adminEmailTemplateSubject.value = "";
  adminEmailTemplateBody.value = "";
  adminSaveEmailTemplateBtn.textContent = "Save Template";
  adminCancelEmailTemplateEdit.style.display = "none";
  adminEmailTemplateEditHint.style.display = "none";
});

// Save / Update email template
adminSaveEmailTemplateBtn.addEventListener("click", async () => {
  const name = adminEmailTemplateName.value.trim();
  const subject = adminEmailTemplateSubject.value.trim();
  const body = adminEmailTemplateBody.value.trim();

  if (!name) { showToast("Please enter a template name.", "error"); return; }
  if (!subject) { showToast("Please enter a subject.", "error"); return; }
  if (!body) { showToast("Please enter a body.", "error"); return; }

  adminSaveEmailTemplateBtn.disabled = true;
  adminSaveEmailTemplateBtn.textContent = "Saving...";

  try {
    if (adminEditingEmailTemplateId) {
      // Update existing
      await updateDoc(doc(db, "emailTemplates", adminEditingEmailTemplateId), {
        name,
        subject,
        body
      });
      showToast(`Updated "${name}"! ✅`, "success");
    } else {
      // Create new
      await addDoc(collection(db, "emailTemplates"), {
        name,
        subject,
        body,
        createdBy: currentUser.email,
        createdAt: serverTimestamp()
      });
      showToast(`Template "${name}" created! ✅`, "success");
    }

    // Reset form
    adminEditingEmailTemplateId = null;
    adminEmailTemplateName.value = "";
    adminEmailTemplateSubject.value = "";
    adminEmailTemplateBody.value = "";
    adminSaveEmailTemplateBtn.textContent = "Save Template";
    adminCancelEmailTemplateEdit.style.display = "none";
    adminEmailTemplateEditHint.style.display = "none";
    loadAdminEmailTemplates();
  } catch (error) {
    console.error("Error saving email template:", error);
    showToast("Failed to save template.", "error");
  }

  adminSaveEmailTemplateBtn.disabled = false;
});

// Select template to manage students
adminTemplateSelect.addEventListener("change", async () => {
  const tId = adminTemplateSelect.value;
  adminTemplateId = tId;

  if (!tId) {
    adminTemplateStudents.style.display = "none";
    adminTemplateNameDisplay.textContent = "this template";
    adminTemplateStudentCount.textContent = "0";
    adminStudentBody.innerHTML = `<tr><td colspan="4" class="student-table-empty">Select a template above to view and manage students.</td></tr>`;
    return;
  }

  const template = adminAllTemplates.find((t) => t.id === tId);
  if (!template) return;

  adminTemplateNameDisplay.textContent = template.name;
  adminTemplateStudentList = template.students || [];
  adminTemplateStudents.style.display = "block";
  renderAdminStudents();
});

function renderAdminStudents() {
  const students = adminTemplateStudentList || [];
  adminTemplateStudentCount.textContent = students.length;

  if (students.length === 0) {
    adminStudentBody.innerHTML = `<tr><td colspan="4" class="student-table-empty">No students in this template yet.</td></tr>`;
    return;
  }

  adminStudentBody.innerHTML = students
    .map(
      (s, i) => `
      <tr data-index="${i}" data-parent-name="${escapeHtml(s.parentName || "")}" data-parent-email="${escapeHtml(s.parentEmail || "")}">
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td class="admin-edit-name-cell">${s.parentName ? escapeHtml(s.parentName) : '<span style="color:var(--color-text-tertiary);">—</span>'}</td>
        <td class="admin-edit-email-cell">${s.parentEmail ? escapeHtml(s.parentEmail) : '<span style="color:var(--color-text-tertiary);">—</span>'}</td>
        <td style="width:70px;">
          <button class="btn-icon edit-admin-student-btn" data-index="${i}" title="Edit parent info">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="btn-icon delete-admin-student-btn" data-index="${i}" data-name="${escapeHtml(s.name)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </td>
      </tr>`
    )
    .join("");

  document.querySelectorAll(".delete-admin-student-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const index = parseInt(btn.dataset.index);
      const name = btn.dataset.name;
      if (confirm(`Remove ${name} from this template?`)) {
        try {
          const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
          if (!template) return;
          const students = template.students || [];
          students.splice(index, 1);
          await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
          adminTemplateStudentList = students;
          template.students = students;
          renderAdminStudents();
          updateAdminTemplateSelect();
          renderAdminTemplateList();
          showToast(`Removed ${name}.`, "info");
        } catch (error) {
          console.error("Error removing student:", error);
          showToast("Failed to remove student.", "error");
        }
      }
    });
  });

  // Inline edit for admin template students — event delegation on adminStudentBody
}

adminStudentBody.addEventListener("click", async (e) => {
  const editBtn = e.target.closest(".edit-admin-student-btn");
  if (editBtn) {
    e.preventDefault();
    const row = editBtn.closest("tr");
    if (!row) return;
    
    const index = parseInt(row.dataset.index);
    const nameCell = row.querySelector(".admin-edit-name-cell");
    const emailCell = row.querySelector(".admin-edit-email-cell");
    if (!nameCell || !emailCell) return;
    
    const currentName = row.dataset.parentName || "";
    const currentEmail = row.dataset.parentEmail || "";
    
    nameCell.innerHTML = `<input type="text" class="form-input form-input-inline" value="${escapeHtml(currentName)}" placeholder="Parent name">`;
    emailCell.innerHTML = `<input type="email" class="form-input form-input-inline" value="${escapeHtml(currentEmail)}" placeholder="Parent email">`;
    
    const actionsCell = editBtn.closest("td");
    const saveBtn = document.createElement("button");
    saveBtn.className = "btn btn-small btn-primary save-admin-student-btn";
    saveBtn.textContent = "Save";
    saveBtn.dataset.index = index;
    
    const cancelBtn = document.createElement("button");
    cancelBtn.className = "btn btn-small btn-outline cancel-admin-student-edit-btn";
    cancelBtn.textContent = "Cancel";
    cancelBtn.style.marginLeft = "6px";
    
    actionsCell.innerHTML = "";
    actionsCell.appendChild(saveBtn);
    actionsCell.appendChild(cancelBtn);
    return;
  }
  
  const saveBtn = e.target.closest(".save-admin-student-btn");
  if (saveBtn) {
    const row = saveBtn.closest("tr");
    if (!row) return;
    
    const index = parseInt(row.dataset.index);
    const nameInput = row.querySelector(".admin-edit-name-cell input");
    const emailInput = row.querySelector(".admin-edit-email-cell input");
    if (!nameInput || !emailInput) return;
    
    const newName = nameInput.value.trim();
    const newEmail = emailInput.value.trim();
    
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";
    
    try {
      const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
      if (!template) throw new Error("Template not found");
      const students = [...(template.students || [])];
      if (index < 0 || index >= students.length) throw new Error("Invalid index");
      students[index] = { ...students[index], parentName: newName, parentEmail: newEmail };
      await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
      adminTemplateStudentList = students;
      template.students = students;
      showToast("Parent info updated! ✅", "success");
    } catch (error) {
      console.error("Error updating student:", error);
      showToast("Failed to update parent info.", "error");
    }
    
    renderAdminStudents();
    updateAdminTemplateSelect();
    renderAdminTemplateList();
    return;
  }
  
  const cancelBtn = e.target.closest(".cancel-admin-student-edit-btn");
  if (cancelBtn) {
    renderAdminStudents();
  }
});

// Add single student to template
adminAddStudentBtn.addEventListener("click", async () => {
  const name = adminStudentName.value.trim();
  const parentName = adminParentName.value.trim();
  const parentEmail = adminParentEmail.value.trim();

  if (!name) { showToast("Please enter the student's name.", "error"); return; }
  if (!adminTemplateId) { showToast("Please select a template first.", "error"); return; }

  adminAddStudentBtn.disabled = true;
  adminAddStudentBtn.textContent = "Adding...";

  try {
    const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
    if (!template) { showToast("Template not found.", "error"); return; }
    const students = template.students || [];
    students.push({ name, parentName: parentName || "", parentEmail: parentEmail || "" });
    await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
    template.students = students;
    adminTemplateStudentList = students;
    renderAdminStudents();
    updateAdminTemplateSelect();
    renderAdminTemplateList();
    showToast(`Added ${name}! ✅`, "success");
    adminStudentName.value = "";
    adminParentName.value = "";
    adminParentEmail.value = "";
  } catch (error) {
    console.error("Error adding student:", error);
    showToast("Failed to add student.", "error");
  }

  adminAddStudentBtn.disabled = false;
  adminAddStudentBtn.textContent = "Add";
});

// Bulk add students to template
adminBulkAddBtn.addEventListener("click", async () => {
  const rawNames = adminBulkNames.value;
  const rawEmails = adminBulkEmails.value;
  const names = rawNames.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  if (names.length === 0) { showToast("Please enter at least one student name.", "error"); return; }
  if (!adminTemplateId) { showToast("Please select a template first.", "error"); return; }

  const emails = rawEmails.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  adminBulkAddBtn.disabled = true;
  adminBulkAddBtn.textContent = `Adding ${names.length}...`;

  try {
    const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
    if (!template) { showToast("Template not found.", "error"); return; }
    const students = template.students || [];
    names.forEach((name, i) => {
      students.push({ name, parentName: "", parentEmail: emails[i] || "" });
    });
    await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
    template.students = students;
    adminTemplateStudentList = students;
    renderAdminStudents();
    updateAdminTemplateSelect();
    renderAdminTemplateList();
    showToast(`Added ${names.length} students! ✅`, "success");
    adminBulkNames.value = "";
    adminBulkEmails.value = "";
  } catch (error) {
    console.error("Error adding students (bulk):", error);
    showToast("Failed to add students.", "error");
  }

  adminBulkAddBtn.disabled = false;
  adminBulkAddBtn.textContent = "Add All";
});

// Excel import for admin template
adminUploadArea.addEventListener("click", () => adminFileInput.click());
adminUploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  adminUploadArea.classList.add("drag-over");
});
adminUploadArea.addEventListener("dragleave", () => {
  adminUploadArea.classList.remove("drag-over");
});
adminUploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  adminUploadArea.classList.remove("drag-over");
  if (e.dataTransfer.files.length > 0) {
    handleAdminFile(e.dataTransfer.files[0]);
  }
});
adminFileInput.addEventListener("change", () => {
  if (adminFileInput.files.length > 0) {
    handleAdminFile(adminFileInput.files[0]);
    adminFileInput.value = "";
  }
});

function handleAdminFile(file) {
  if (!adminTemplateId) { showToast("Please select a template first.", "error"); return; }
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["xlsx", "xls", "csv"].includes(ext)) {
    showToast("Unsupported file format. Use .xlsx, .xls, or .csv", "error");
    return;
  }

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (json.length === 0) {
        showToast("No data found in file.", "error");
        return;
      }

      const headers = Object.keys(json[0]);
      const nameKey = headers.find((h) => h.toLowerCase().trim() === "name");
      const parentNameKey = headers.find((h) => h.toLowerCase().trim() === "parent name" || h.toLowerCase().trim() === "parentname" || h.toLowerCase().trim() === "parent");
      const parentEmailKey = headers.find((h) => h.toLowerCase().trim() === "parent email" || h.toLowerCase().trim() === "parentemail" || h.toLowerCase().trim() === "email");

      if (!nameKey) {
        showToast("File must have a 'Name' column.", "error");
        return;
      }

      const newStudents = [];
      json.forEach((row) => {
        const rawName = String(row[nameKey]).trim();
        const rawParentName = parentNameKey ? String(row[parentNameKey]).trim() : "";
        const rawParentEmail = parentEmailKey ? String(row[parentEmailKey]).trim() : "";
        if (rawName) newStudents.push({ name: rawName, parentName: rawParentName, parentEmail: rawParentEmail });
      });

      if (newStudents.length === 0) {
        showToast("No valid rows found to import.", "error");
        return;
      }

      if (!confirm(`Import ${newStudents.length} student${newStudents.length > 1 ? "s" : ""} into this template?`)) return;

      const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
      if (!template) return;
      const students = template.students || [];
      newStudents.forEach((s) => students.push(s));
      await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
      template.students = students;
      adminTemplateStudentList = students;
      renderAdminStudents();
      updateAdminTemplateSelect();
      renderAdminTemplateList();
      showToast(`Imported ${newStudents.length} students! ✅`, "success");
    } catch (error) {
      console.error("Error parsing file:", error);
      showToast("Failed to parse file.", "error");
    }
  };
  reader.readAsArrayBuffer(file);
}

/* ========================================
   CUSTOM EMAIL TEMPLATES FOR COMPOSE TAB
   ======================================== */

// Load custom email templates from Firestore and render buttons in the email compose tab
async function loadCustomEmailTemplates() {
  const container = document.getElementById("customEmailTemplateButtons");
  if (!container) return;

  try {
    const templatesRef = collection(db, "emailTemplates");
    const q = query(templatesRef, orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const templates = [];
    snap.forEach((d) => templates.push({ id: d.id, ...d.data() }));
    allEmailTemplates = templates;

    if (templates.length === 0) {
      container.innerHTML = "";
      return;
    }

    container.innerHTML = templates
      .map(
        (t) =>
          `<button type="button" class="btn btn-small btn-outline email-template-btn" data-template="custom-${t.id}" title="${escapeHtml(t.name)}: ${escapeHtml((t.subject || "").substring(0, 60))}">${escapeHtml(t.name)}</button>`
      )
      .join("");
  } catch (error) {
    console.error("Error loading custom email templates:", error);
  }
}

/* ========================================
   GOOGLE SIGN-IN
   ======================================== */
googleSignInBtn.addEventListener("click", async () => {
  try {
    googleSignInBtn.disabled = true;
    googleSignInBtn.textContent = "Signing in...";
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      accessToken = credential.accessToken;
      tokenExpiresAt = Date.now() + 3500 * 1000;
    }
  } catch (error) {
    console.error("Sign-in error:", error);
    showToast("Failed to sign in. Please try again.", "error");
    googleSignInBtn.disabled = false;
    resetGoogleBtn();
  }
});

function resetGoogleBtn() {
  googleSignInBtn.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M19.6 10.227C19.6 9.518 19.536 8.837 19.418 8.182H10V12.05H15.382C15.1506 13.3 14.4458 14.359 13.386 15.068V17.578H16.618C18.509 15.836 19.6 13.273 19.6 10.227Z" fill="#4285F4"/>
      <path d="M10 20C12.7 20 14.964 19.104 16.618 17.578L13.386 15.068C12.491 15.668 11.346 16.023 10 16.023C7.395 16.023 5.191 14.263 4.404 11.9H1.064V14.491C2.709 17.759 6.092 20 10 20Z" fill="#34A853"/>
      <path d="M4.404 11.9C4.204 11.3 4.091 10.659 4.091 10C4.091 9.341 4.204 8.7 4.404 8.1V5.509H1.064C0.384 6.859 0 8.386 0 10C0 11.614 0.384 13.141 1.064 14.491L4.404 11.9Z" fill="#FBBC05"/>
      <path d="M10 3.977C11.468 3.977 12.786 4.482 13.823 5.473L16.691 2.605C14.959 0.991 12.7 0 10 0C6.092 0 2.709 2.241 1.064 5.509L4.404 8.1C5.191 5.737 7.395 3.977 10 3.977Z" fill="#E94235"/>
    </svg>
    Sign in with Google`;
}

/* ========================================
   GET GMAIL ACCESS TOKEN (with re-auth if needed)
   ======================================== */
async function getGmailAccessToken() {
  // If we have a valid token, use it
  if (accessToken && Date.now() < tokenExpiresAt) {
    return accessToken;
  }

  // Token is expired or missing — re-authenticate to get a new one
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      accessToken = credential.accessToken;
      tokenExpiresAt = Date.now() + 3500 * 1000;
      return accessToken;
    }
  } catch (error) {
    console.error("Failed to get Gmail token:", error);
    showToast("Please grant permission to send emails via Gmail.", "error");
    return null;
  }
  return null;
}

/* ========================================
   SIGN OUT
   ======================================== */
logoutBtn.addEventListener("click", () => signOut(auth));
logoutFromDeniedBtn.addEventListener("click", () => signOut(auth));

/* Copy UID helper */
const copyUidBtn = document.getElementById("copyUidBtn");
if (copyUidBtn) {
  copyUidBtn.addEventListener("click", async () => {
    const uid = document.getElementById("userUidDisplay")?.textContent;
    if (uid && uid !== "Loading...") {
      try {
        await navigator.clipboard.writeText(uid);
        showToast("UID copied to clipboard!", "success");
      } catch {
        const ta = document.createElement("textarea");
        ta.value = uid;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        showToast("UID copied to clipboard!", "success");
      }
    }
  });
}

/* ========================================
   CHECK IF USER IS ALLOWED
   ======================================== */
async function checkIfAllowed(email) {
  try {
    const userRef = doc(db, "allowedUsers", email.toLowerCase());
    const userSnap = await getDoc(userRef);
    return userSnap.exists();
  } catch (error) {
    console.error("Error checking allowed users:", error);
    return false;
  }
}

/* ========================================
   CHECK IF USER IS ADMIN
   ======================================== */
async function checkIfAdmin(email) {
  try {
    // First admin is set in config.js
    const configuredAdmin = (window.CONFIG?.adminEmail || "").toLowerCase();
    if (configuredAdmin && email.toLowerCase() === configuredAdmin) return true;
    const adminRef = doc(db, "admins", email.toLowerCase());
    const adminSnap = await getDoc(adminRef);
    return adminSnap.exists();
  } catch (error) {
    console.error("Error checking admin:", error);
    return false;
  }
}

/* ========================================
   UI STATE HELPERS
   ======================================== */
function showLogin() {
  loginScreen.style.display = "flex";
  dashboardScreen.style.display = "none";
  googleSignInBtn.disabled = false;
  resetGoogleBtn();
}

function showDashboardView() {
  loginScreen.style.display = "none";
  dashboardScreen.style.display = "flex";
  dashboardView.style.display = "block";
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  logView.style.display = "none";
  adminView.style.display = "none";
  accessDenied.style.display = "none";
  userAvatar.src = currentUser?.photoURL || "";
  userAvatar.style.display = currentUser?.photoURL ? "block" : "none";
  userEmail.textContent = currentUser?.email || "";

  teachersToggleBtn.style.display = "flex";
  logToggleBtn.style.display = isAdmin ? "flex" : "none";
  adminToggleBtn.style.display = isAdmin ? "flex" : "none";
  adminFilterBar.style.display = isAdmin ? "flex" : "none";
  if (!isAdmin) adminTeacherFilter.value = "";
  showClassesLoading();
}

function showClassesLoading() {
  loadingState.style.display = "flex";
  emptyState.style.display = "none";
  errorState.style.display = "none";
  classSection.style.display = "none";
}

function showAccessDenied() {
  loginScreen.style.display = "none";
  dashboardScreen.style.display = "flex";
  dashboardView.style.display = "none";
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  logView.style.display = "none";
  loadingState.style.display = "none";
  emptyState.style.display = "none";
  errorState.style.display = "none";
  classSection.style.display = "none";
  accessDenied.style.display = "flex";
  userAvatar.src = currentUser?.photoURL || "";
  userAvatar.style.display = currentUser?.photoURL ? "block" : "none";
  userEmail.textContent = currentUser?.email || "";

  teachersToggleBtn.style.display = "none";
  logToggleBtn.style.display = "none";
  adminToggleBtn.style.display = "none";
  adminFilterBar.style.display = "none";

  const uidDisplay = document.getElementById("userUidDisplay");
  if (uidDisplay && currentUser) {
    uidDisplay.textContent = currentUser.uid;
  }
}

function showError(msg) {
  loadingState.style.display = "none";
  emptyState.style.display = "none";
  errorState.style.display = "flex";
  errorMessage.textContent = msg;
  classSection.style.display = "none";
}

retryBtn.addEventListener("click", () => {
  showClassesLoading();
  setupClassListener();
});

/* ========================================
   CLASS LISTENER — REAL-TIME
   ======================================== */
let allClasses = [];

function setupClassListener() {
  if (unsubscribeClasses) unsubscribeClasses();

  const classesRef = collection(db, "classes");
  // Teachers see only their own classes; admins see all classes
  // Sort client-side to avoid needing a composite Firestore index
  const constraints = [];
  if (!isAdmin && currentUser) {
    constraints.push(where("teacherEmail", "==", currentUser.email));
  }
  const q = query(classesRef, ...constraints);

  unsubscribeClasses = onSnapshot(
    q,
    async (snapshot) => {
      const classes = [];
      snapshot.forEach((d) => classes.push({ id: d.id, ...d.data() }));
      // Sort by createdAt descending client-side
      classes.sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      });
      allClasses = classes;

      // Populate the admin teacher filter dropdown
      if (isAdmin) populateAdminTeacherFilter(classes);

      // Apply optional filter for admins
      const filteredClasses = getFilteredClasses();

      // Compute stats: count students and homework per class
      await computeClassStats(filteredClasses);

      if (filteredClasses.length === 0) {
        updateClassStats(filteredClasses);
        if (isAdmin && adminFilterTeacher) {
          // Show a filter-specific empty state
          loadingState.style.display = "none";
          emptyState.style.display = "flex";
          emptyState.querySelector("h3").textContent = "No Classes Found";
          emptyState.querySelector("p").textContent = `No classes match the selected teacher (${adminFilterTeacher}). Try a different teacher or select "All Teachers".`;
          emptyState.querySelector("button").style.display = "none";
          errorState.style.display = "none";
          classSection.style.display = "none";
        } else {
          showEmptyClasses();
        }
        return;
      }

      renderClasses(filteredClasses);
      updateClassStats(filteredClasses);
      resetEmptyStateDefaults();
      loadingState.style.display = "none";
      emptyState.style.display = "none";
      errorState.style.display = "none";
      classSection.style.display = "block";
    },
    (error) => {
      console.error("Class listener error:", error);
      showError("Failed to load classes. Check your network connection.");
    }
  );
}

async function computeClassStats(classes) {
  for (const cls of classes) {
    try {
      // Student count
      const studentsRef = collection(db, "students");
      const studentQ = query(studentsRef, where("classId", "==", cls.id));
      const studentSnap = await getDocs(studentQ);
      cls._studentCount = studentSnap.size;

      // Homework counts
      const hwRef = collection(db, "homework");
      const hwQ = query(hwRef, where("classId", "==", cls.id));
      const hwSnap = await getDocs(hwQ);
      let pending = 0, overdue = 0, total = 0;
      const today = new Date().toISOString().split("T")[0];
      hwSnap.forEach((d) => {
        total++;
        const data = d.data();
        if (data.status === "pending") {
          pending++;
          if (data.dueDate && data.dueDate < today) {
            overdue++;
          }
        }
      });
      cls._homeworkTotal = total;
      cls._homeworkPending = pending;
      cls._homeworkOverdue = overdue;
    } catch (e) {
      cls._studentCount = 0;
      cls._homeworkTotal = 0;
      cls._homeworkPending = 0;
      cls._homeworkOverdue = 0;
    }
  }
}

function showEmptyClasses() {
  loadingState.style.display = "none";
  emptyState.style.display = "flex";
  errorState.style.display = "none";
  classSection.style.display = "none";
}

/* ========================================
   ADMIN DASHBOARD FILTER
   ======================================== */
function resetEmptyStateDefaults() {
  emptyState.querySelector("h3").textContent = "No Classes Yet";
  emptyState.querySelector("p").textContent = "Create your first class to start tracking homework and communicating with parents.";
  emptyState.querySelector("button").style.display = "";
}
function populateAdminTeacherFilter(classes) {
  // Build a map of email → display name from class data
  const teacherMap = {};
  classes.forEach((c) => {
    if (c.teacherEmail && !teacherMap[c.teacherEmail]) {
      teacherMap[c.teacherEmail] = c.teacherName || "";
    }
  });
  const emails = Object.keys(teacherMap).sort();
  const currentVal = adminTeacherFilter.value;
  adminTeacherFilter.innerHTML = `
    <option value="">All Teachers</option>
    ${emails.map((email) => {
      const name = teacherMap[email];
      const label = name ? `${name} (${email})` : email;
      return `<option value="${escapeHtml(email)}">${escapeHtml(label)}</option>`;
    }).join("")}
  `;
  if (currentVal && teacherMap[currentVal] !== undefined) {
    adminTeacherFilter.value = currentVal;
  }
}

function getFilteredClasses() {
  if (!isAdmin || !adminFilterTeacher) return allClasses;
  return allClasses.filter((c) => c.teacherEmail === adminFilterTeacher);
}

adminTeacherFilter.addEventListener("change", () => {
  adminFilterTeacher = adminTeacherFilter.value;
  // Re-render with the new filter
  const filtered = getFilteredClasses();
  if (filtered.length === 0) {
    updateClassStats(filtered);
    if (adminFilterTeacher) {
      loadingState.style.display = "none";
      emptyState.style.display = "flex";
      emptyState.querySelector("h3").textContent = "No Classes Found";
      emptyState.querySelector("p").textContent = `No classes match the selected teacher (${adminFilterTeacher}). Try a different teacher or select "All Teachers".`;
      emptyState.querySelector("button").style.display = "none";
      errorState.style.display = "none";
      classSection.style.display = "none";
    } else {
      showEmptyClasses();
    }
    return;
  }
  computeClassStats(filtered).then(() => {
    renderClasses(filtered);
    updateClassStats(filtered);
    resetEmptyStateDefaults();
    loadingState.style.display = "none";
    emptyState.style.display = "none";
    errorState.style.display = "none";
    classSection.style.display = "block";
  });
});

/* ========================================
   RENDER CLASSES
   ======================================== */
function renderClasses(classes) {
  classGrid.innerHTML = classes
    .map(
      (cls) => `
      <div class="class-card" data-class-id="${cls.id}">
        <div class="class-card-title">${escapeHtml(cls.name)}</div>
        ${cls.description ? `<div class="class-card-desc">${escapeHtml(cls.description)}</div>` : '<div class="class-card-desc" style="color:var(--color-text-tertiary);font-style:italic;">No description</div>'}
        ${isAdmin && cls.teacherEmail ? `<div class="class-card-teacher">👩‍🏫 ${escapeHtml(cls.teacherName ? `${cls.teacherName} (${cls.teacherEmail})` : cls.teacherEmail)}</div>` : ""}
        <div class="class-card-stats">
          <span class="class-card-stat">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
            <strong>${cls._studentCount || 0}</strong> students
          </span>
          <span class="class-card-stat">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <strong>${cls._homeworkTotal || 0}</strong> homework
          </span>
          ${cls._homeworkOverdue > 0 ? `<span class="class-card-stat" style="color:var(--color-error);">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <strong>${cls._homeworkOverdue}</strong> overdue
          </span>` : ""}
        </div>
      </div>`
    )
    .join("");

  // Click to open class detail
  classGrid.querySelectorAll(".class-card").forEach((card) => {
    card.addEventListener("click", () => {
      const id = card.dataset.classId;
      const cls = allClasses.find((c) => c.id === id);
      if (cls) openClassDetail(cls);
    });
  });
}

/* ========================================
   UPDATE CLASS STATS
   ======================================== */
function updateClassStats(classes) {
  totalClassesEl.textContent = classes.length;

  let totalStudents = 0;
  let totalPending = 0;
  let totalOverdue = 0;

  for (const cls of classes) {
    totalStudents += cls._studentCount || 0;
    totalPending += cls._homeworkPending || 0;
    totalOverdue += cls._homeworkOverdue || 0;
  }

  totalStudentsEl.textContent = totalStudents;
  pendingHomeworkEl.textContent = totalPending;
  overdueHomeworkEl.textContent = totalOverdue;
}

/* ========================================
   CREATE / EDIT CLASS MODAL
   ======================================== */
function openCreateModal() {
  modalTitle.textContent = "Create Class";
  modalClassName.value = "";
  modalClassDesc.value = "";
  modalSaveBtn.textContent = "Create Class";
  modalSaveBtn.dataset.mode = "create";
  modalTemplateInfo.style.display = "none";
  
  // Load admin templates into the dropdown
  loadAdminTemplateOptions();
  
  modalOverlay.style.display = "flex";
  modalClassName.focus();
}

async function loadAdminTemplateOptions() {
  try {
    const templatesRef = collection(db, "adminClasses");
    const q = query(templatesRef, orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const templates = [];
    snap.forEach((d) => templates.push({ id: d.id, ...d.data() }));
    
    modalTemplateSelect.innerHTML = `
      <option value="">— Create from scratch —</option>
      ${templates.map((t) => 
        `<option value="${t.id}">${escapeHtml(t.name)} (${(t.students && t.students.length) || 0} students)</option>`
      ).join("")}
    `;
  } catch (error) {
    console.error("Error loading templates:", error);
  }
}

// When a template is selected, pre-fill name and show info
modalTemplateSelect.addEventListener("change", async () => {
  const tId = modalTemplateSelect.value;
  if (!tId) {
    modalTemplateInfo.style.display = "none";
    return;
  }
  
  try {
    const templateRef = doc(db, "adminClasses", tId);
    const snap = await getDoc(templateRef);
    if (snap.exists()) {
      const data = snap.data();
      modalClassName.value = data.name || "";
      const students = data.students || [];
      modalTemplateInfo.textContent = `This template has ${students.length} student${students.length !== 1 ? "s" : ""}. They will be added to your new class.`;
      modalTemplateInfo.style.display = "block";
    }
  } catch (error) {
    console.error("Error loading template:", error);
  }
});

emptyCreateClassBtn.addEventListener("click", openCreateModal);
createClassBtn.addEventListener("click", openCreateModal);

modalCancelBtn.addEventListener("click", () => {
  modalOverlay.style.display = "none";
});
modalCloseBtn.addEventListener("click", () => {
  modalOverlay.style.display = "none";
});
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) modalOverlay.style.display = "none";
});

modalSaveBtn.addEventListener("click", async () => {
  const name = modalClassName.value.trim();
  if (!name) { showToast("Please enter a class name.", "error"); return; }

  const description = modalClassDesc.value.trim();
  const mode = modalSaveBtn.dataset.mode;
  const templateId = modalTemplateSelect.value;

  modalSaveBtn.disabled = true;
  modalSaveBtn.textContent = "Saving...";

  try {
    if (mode === "create") {
      // Create the class
      const classRef = await addDoc(collection(db, "classes"), {
        name,
        description,
        teacherEmail: currentUser.email,
        teacherName: currentUser.displayName || "",
        createdAt: serverTimestamp()
      });

      // If a template was selected, copy students from template
      if (templateId) {
        const templateRef = doc(db, "adminClasses", templateId);
        const templateSnap = await getDoc(templateRef);
        if (templateSnap.exists()) {
          const templateData = templateSnap.data();
          const templateStudents = templateData.students || [];
          if (templateStudents.length > 0) {
            const batch = writeBatch(db);
            for (const student of templateStudents) {
              const ref = doc(collection(db, "students"));
              batch.set(ref, {
                classId: classRef.id,
                name: student.name,
                parentName: student.parentName || "",
                parentEmail: student.parentEmail || "",
                createdAt: serverTimestamp()
              });
            }
            await batch.commit();
            showToast(`Class created with ${templateStudents.length} students from template! ✅`, "success");
          } else {
            showToast(`Class "${name}" created! ✅`, "success");
          }
        } else {
          showToast(`Class "${name}" created! ✅`, "success");
        }
      } else {
        showToast(`Class "${name}" created! ✅`, "success");
      }
    }
    modalOverlay.style.display = "none";
    modalTemplateSelect.value = "";
    modalTemplateInfo.style.display = "none";
  } catch (error) {
    console.error("Error saving class:", error);
    showToast("Failed to save class. Please try again.", "error");
  }

  modalSaveBtn.disabled = false;
  modalSaveBtn.textContent = "Create Class";
});

/* ========================================
   OPEN CLASS DETAIL
   ======================================== */
function openClassDetail(cls) {
  currentClassId = cls.id;
  currentClassName = cls.name;

  dashboardView.style.display = "none";
  classDetailView.style.display = "block";

  classNameDisplay.textContent = cls.name;
  classDescDisplay.textContent = cls.description || "No description";
  emailSenderDisplay.textContent = currentUser?.displayName
    ? `${currentUser.displayName} <${currentUser.email}>`
    : currentUser?.email || "your Gmail account";

  // Activate Homework tab by default
  activateTab("homework");

  // Load homework
  setupHomeworkListener(cls.id);

  // Load students
  setupClassStudentsListener(cls.id);

  // Load completions
  setupCompletionsListener(cls.id);

  // Load custom email templates from Firestore
  loadCustomEmailTemplates();

}

/* ========================================
   BACK FROM CLASS DETAIL
   ========================================

/* ========================================
   BACK FROM CLASS DETAIL
   ======================================== */
backFromClassBtn.addEventListener("click", () => {
  classDetailView.style.display = "none";
  dashboardView.style.display = "block";
  currentClassId = null;
  expandedHomeworkId = null;
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeCompletions) { unsubscribeCompletions(); unsubscribeCompletions = null; }
});

homeLink.addEventListener("click", (e) => {
  e.preventDefault();
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  logView.style.display = "none";
  adminView.style.display = "none";
  dashboardView.style.display = "block";
  currentClassId = null;
  expandedHomeworkId = null;
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeCompletions) { unsubscribeCompletions(); unsubscribeCompletions = null; }
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
});

/* ========================================
   DELETE CLASS
   ======================================== */
deleteClassBtn.addEventListener("click", async () => {
  if (!currentClassId) return;
  if (!confirm(`Delete "${currentClassName}" and ALL its homework and student data? This cannot be undone.`)) return;

  deleteClassBtn.disabled = true;
  deleteClassBtn.textContent = "Deleting...";

  try {
    // Delete all homework for this class
    const hwRef = collection(db, "homework");
    const hwQ = query(hwRef, where("classId", "==", currentClassId));
    const hwSnap = await getDocs(hwQ);
    const batch = writeBatch(db);
    hwSnap.forEach((d) => batch.delete(doc(db, "homework", d.id)));

    // Delete all students for this class
    const stuRef = collection(db, "students");
    const stuQ = query(stuRef, where("classId", "==", currentClassId));
    const stuSnap = await getDocs(stuQ);
    stuSnap.forEach((d) => batch.delete(doc(db, "students", d.id)));

    // Delete all homework completions for this class
    const compRef = collection(db, "homeworkCompletion");
    const compQ = query(compRef, where("classId", "==", currentClassId));
    const compSnap = await getDocs(compQ);
    compSnap.forEach((d) => batch.delete(doc(db, "homeworkCompletion", d.id)));

    // Commit all deletes at once
    await batch.commit();

    // Delete the class itself
    await deleteDoc(doc(db, "classes", currentClassId));

    showToast(`"${currentClassName}" deleted.`, "info");
    backFromClassBtn.click();
  } catch (error) {
    console.error("Error deleting class:", error);
    showToast("Failed to delete class.", "error");
  }

  deleteClassBtn.disabled = false;
  deleteClassBtn.textContent = "Delete Class";
});

/* ========================================
   TABS
   ======================================== */
function activateTab(tabName) {
  tabs.forEach((t) => t.classList.toggle("active", t.dataset.tab === tabName));
  tabHomework.classList.toggle("active", tabName === "homework");
  tabStudents.classList.toggle("active", tabName === "students");
  tabEmail.classList.toggle("active", tabName === "email");
  tabProgress.classList.toggle("active", tabName === "progress");

  // Render progress matrix when tab is activated
  if (tabName === "progress") {
    renderProgressMatrix();
  }
  
  // Show student selection when email tab is activated
  if (tabName === "email") {
    renderEmailStudentSelection(emailHomeworkSelect.value);
    updateEmailPreview();
  }
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => activateTab(tab.dataset.tab));
});

/* ========================================
   HOMEWORK COMPLETIONS — REAL-TIME LISTENER
   ======================================== */
function setupCompletionsListener(classId) {
  if (unsubscribeCompletions) unsubscribeCompletions();

  const compRef = collection(db, "homeworkCompletion");
  const q = query(compRef, where("classId", "==", classId));

  unsubscribeCompletions = onSnapshot(
    q,
    (snapshot) => {
      allCompletions = new Map();
      snapshot.forEach((d) => {
        const data = d.data();
        const key = `${data.homeworkId}_${data.studentId}`;
        allCompletions.set(key, true);
      });
      // Re-render homework (if showing) and progress (if active)
      renderHomework(allHomework);
      const activeTab = document.querySelector(".tab.active");
      if (activeTab && activeTab.dataset.tab === "progress") {
        renderProgressMatrix();
      }
    },
    (error) => {
      console.error("Completions listener error:", error);
    }
  );
}

/* ========================================
   TOGGLE HOMEWORK COMPLETION
   ======================================== */
async function toggleHomeworkCompletion(homeworkId, studentId, completed) {
  try {
    if (completed) {
      // Add completion
      await addDoc(collection(db, "homeworkCompletion"), {
        homeworkId,
        studentId,
        classId: currentClassId,
        completedAt: serverTimestamp()
      });
    } else {
      // Find and delete the matching completion doc
      const compRef = collection(db, "homeworkCompletion");
      const q = query(compRef,
        where("homeworkId", "==", homeworkId),
        where("studentId", "==", studentId)
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        await deleteDoc(doc(db, "homeworkCompletion", d.id));
      }
    }
  } catch (error) {
    console.error("Error toggling completion:", error);
    showToast("Failed to update completion status.", "error");
  }
}

/* ========================================
   HOMEWORK — REAL-TIME LISTENER
   ======================================== */
let allHomework = [];

function setupHomeworkListener(classId) {
  if (unsubscribeHomework) unsubscribeHomework();

  const hwRef = collection(db, "homework");
  const q = query(hwRef, where("classId", "==", classId));

  unsubscribeHomework = onSnapshot(
    q,
    (snapshot) => {
      allHomework = [];
      snapshot.forEach((d) => allHomework.push({ id: d.id, ...d.data() }));
      // Sort by createdAt descending client-side (avoids needing a composite index)
      allHomework.sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      });
      renderHomework(allHomework);
      updateHomeworkEmailSelect(allHomework);
    },
    (error) => {
      console.error("Homework listener error:", error);
      showToast("Failed to load homework.", "error");
    }
  );
}

function renderHomework(homework) {
  hwCount.textContent = homework.length;
  const today = new Date().toISOString().split("T")[0];
  const isExpanded = (hwId) => hwId === expandedHomeworkId;

  if (homework.length === 0) {
    homeworkList.innerHTML = `
      <div class="empty-state" style="display:flex;padding:40px 20px;">
        <p style="font-size:0.9rem;color:var(--color-text-tertiary);">No homework assigned yet.</p>
      </div>`;
    return;
  }

  homeworkList.innerHTML = homework
    .map((hw) => {
      const isOverdue = hw.status === "pending" && hw.dueDate && hw.dueDate < today;
      const status = isOverdue ? "overdue" : (hw.status || "pending");
      const statusIcon = status === "completed" ? "✅" : status === "overdue" ? "⏰" : "📝";
      const expanded = isExpanded(hw.id);

      const dueDateStr = hw.dueDate
        ? new Date(hw.dueDate + "T00:00:00").toLocaleDateString("en-US", {
            weekday: "short", month: "short", day: "numeric"
          })
        : "No due date";

      // Build student checklist
      const completedCount = allStudents.filter((s) => allCompletions.has(`${hw.id}_${s.id}`)).length;
      const checklistHtml = expanded && allStudents.length > 0
        ? `
          <div class="homework-checklist">
            <div class="checklist-header">Students — check who completed this homework</div>
            ${allStudents
              .map((s) => {
                const done = allCompletions.has(`${hw.id}_${s.id}`);
                return `
                  <label class="checklist-student" data-hw-id="${hw.id}" data-student-id="${s.id}">
                    <input type="checkbox" ${done ? "checked" : ""}>
                    <span class="checklist-name ${done ? "done" : ""}">${escapeHtml(s.name)}</span>
                    ${done ? '<span class="checklist-badge">✅ Done</span>' : ""}
                  </label>`;
              })
              .join("")}
          </div>`
        : "";

      return `
        <div class="homework-item ${expanded ? "expanded" : ""}" data-hw-id="${hw.id}">
          <div class="homework-summary">
            <div class="homework-expand-icon">▶</div>
            <div class="homework-status homework-status-${status}">${statusIcon}</div>
            <div class="homework-info">
              <div class="homework-title ${status === "completed" ? "completed" : ""}">${escapeHtml(hw.title)}</div>
              ${hw.description ? `<div class="homework-desc">${escapeHtml(hw.description)}</div>` : ""}
              <div class="homework-meta">
                <span class="homework-meta-item">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  ${escapeHtml(dueDateStr)}
                </span>
                <span class="homework-meta-item ${status === "overdue" ? "homework-meta-overdue" : status === "completed" ? "homework-meta-done" : ""}">
                  ${status === "completed" ? "✅ Completed" : status === "overdue" ? "⚠️ Overdue" : "⏳ Pending"}
                </span>
                ${allStudents.length > 0 ? `<span class="homework-meta-item">📋 ${completedCount}/${allStudents.length} students done</span>` : ""}
              </div>
            </div>
            <div class="homework-actions">
              ${status !== "completed" ? `
                <button class="homework-complete-btn" data-hw-id="${hw.id}" title="Mark as completed">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </button>
              ` : ""}
              <button class="homework-delete-btn" data-hw-id="${hw.id}" data-hw-title="${escapeHtml(hw.title)}" title="Delete homework">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>
            </div>
          </div>
          ${checklistHtml}
        </div>`;
    })
    .join("");

  // Click on homework summary to expand/collapse
  homeworkList.querySelectorAll(".homework-summary").forEach((summary) => {
    summary.addEventListener("click", (e) => {
      // Don't toggle if clicking a button
      if (e.target.closest(".homework-actions") || e.target.closest("button")) return;
      const item = summary.closest(".homework-item");
      const hwId = item.dataset.hwId;
      expandedHomeworkId = expandedHomeworkId === hwId ? null : hwId;
      renderHomework(allHomework);
    });
  });

  // Complete homework
  homeworkList.querySelectorAll(".homework-complete-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const hwId = btn.dataset.hwId;
      try {
        await updateDoc(doc(db, "homework", hwId), { status: "completed" });
        showToast("Homework marked as completed! ✅", "success");
      } catch (error) {
        console.error("Error completing homework:", error);
        showToast("Failed to update homework.", "error");
      }
    });
  });

  // Delete homework
  homeworkList.querySelectorAll(".homework-delete-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const hwId = btn.dataset.hwId;
      const hwTitle = btn.dataset.hwTitle;
      if (!confirm(`Delete homework "${hwTitle}"?`)) return;
      try {
        await deleteDoc(doc(db, "homework", hwId));
        // Also clean up completion records for this homework
        const compRef = collection(db, "homeworkCompletion");
        const compQ = query(compRef, where("homeworkId", "==", hwId));
        const compSnap = await getDocs(compQ);
        const compBatch = writeBatch(db);
        compSnap.forEach((d) => compBatch.delete(doc(db, "homeworkCompletion", d.id)));
        if (compSnap.size > 0) await compBatch.commit();
        showToast(`Deleted "${hwTitle}".`, "info");
      } catch (error) {
        console.error("Error deleting homework:", error);
        showToast("Failed to delete homework.", "error");
      }
    });
  });

  // Checkbox toggles
  homeworkList.querySelectorAll(".checklist-student input[type='checkbox']").forEach((cb) => {
    cb.addEventListener("change", async (e) => {
      e.stopPropagation();
      const label = cb.closest(".checklist-student");
      const hwId = label.dataset.hwId;
      const studentId = label.dataset.studentId;
      await toggleHomeworkCompletion(hwId, studentId, cb.checked);
    });
  });
}

/* ========================================
   ADD HOMEWORK
   ======================================== */
addHomeworkBtn.addEventListener("click", async () => {
  const title = hwTitleInput.value.trim();
  const dueDate = hwDueDateInput.value;
  const description = hwDescInput.value.trim();

  if (!title) { showToast("Please enter a homework title.", "error"); return; }
  if (!dueDate) { showToast("Please select a due date.", "error"); return; }
  if (!currentClassId) return;

  addHomeworkBtn.disabled = true;
  addHomeworkBtn.textContent = "Adding...";

  try {
    await addDoc(collection(db, "homework"), {
      classId: currentClassId,
      title,
      description,
      dueDate,
      status: "pending",
      teacherEmail: currentUser.email,
      createdAt: serverTimestamp()
    });
    showToast(`Homework "${title}" added! ✅`, "success");
    hwTitleInput.value = "";
    hwDueDateInput.value = "";
    hwDescInput.value = "";
  } catch (error) {
    console.error("Error adding homework:", error);
    showToast("Failed to add homework.", "error");
  }

  addHomeworkBtn.disabled = false;
  addHomeworkBtn.textContent = "Add Homework";
});

/* ========================================
   HOMEWORK — IMPORT (EXCEL / CSV)
   ======================================== */
hwUploadArea.addEventListener("click", () => hwFileInput.click());
hwUploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  hwUploadArea.classList.add("drag-over");
});
hwUploadArea.addEventListener("dragleave", () => {
  hwUploadArea.classList.remove("drag-over");
});
hwUploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  hwUploadArea.classList.remove("drag-over");
  if (e.dataTransfer.files.length > 0) {
    handleHomeworkFile(e.dataTransfer.files[0]);
  }
});
hwFileInput.addEventListener("change", () => {
  if (hwFileInput.files.length > 0) {
    handleHomeworkFile(hwFileInput.files[0]);
    hwFileInput.value = "";
  }
});

function handleHomeworkFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["xlsx", "xls", "csv"].includes(ext)) {
    showToast("Unsupported file format. Use .xlsx, .xls, or .csv", "error");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (json.length === 0) {
        showToast("No data found in file.", "error");
        return;
      }

      const headers = Object.keys(json[0]);
      const titleKey = headers.find((h) => h.toLowerCase().trim() === "title");
      const dueDateKey = headers.find((h) => h.toLowerCase().trim() === "due date" || h.toLowerCase().trim() === "duedate" || h.toLowerCase().trim() === "due");
      const descKey = headers.find((h) => h.toLowerCase().trim() === "description" || h.toLowerCase().trim() === "desc");

      if (!titleKey) {
        showToast("File must have a 'Title' column.", "error");
        return;
      }

      parsedHomeworkImportData = [];
      const errors = [];

      json.forEach((row, i) => {
        const rawTitle = String(row[titleKey]).trim();
        const rawDueDate = dueDateKey ? String(row[dueDateKey]).trim() : "";
        const rawDesc = descKey ? String(row[descKey]).trim() : "";

        if (!rawTitle) {
          errors.push(`Row ${i + 2}: missing title`);
          return;
        }
        parsedHomeworkImportData.push({ title: rawTitle, dueDate: rawDueDate, description: rawDesc });
      });

      if (parsedHomeworkImportData.length === 0) {
        showToast("No valid rows found to import.", "error");
        return;
      }

      hwPreviewBody.innerHTML = parsedHomeworkImportData
        .map((hw, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(hw.title)}</td><td>${escapeHtml(hw.dueDate)}</td><td>${escapeHtml(hw.description)}</td></tr>`)
        .join("");
      hwPreviewCount.textContent = `${parsedHomeworkImportData.length} homework${parsedHomeworkImportData.length > 1 ? "s" : ""}`;
      hwUploadPreview.classList.add("visible");

      if (errors.length > 0) {
        showToast(`${parsedHomeworkImportData.length} valid rows. ${errors.length} skipped.`, "info");
        console.warn("Homework import errors:", errors);
      }
    } catch (error) {
      console.error("Error parsing homework file:", error);
      showToast("Failed to parse file. Ensure it's a valid Excel/CSV file.", "error");
    }
  };
  reader.readAsArrayBuffer(file);
}

hwImportBtn.addEventListener("click", async () => {
  if (parsedHomeworkImportData.length === 0 || !currentClassId) return;

  hwImportBtn.disabled = true;
  hwImportBtn.textContent = `Importing ${parsedHomeworkImportData.length}...`;

  try {
    const batch = writeBatch(db);
    for (const hw of parsedHomeworkImportData) {
      const ref = doc(collection(db, "homework"));
      batch.set(ref, {
        classId: currentClassId,
        title: hw.title,
        description: hw.description || "",
        dueDate: hw.dueDate || "",
        status: "pending",
        teacherEmail: currentUser.email,
        createdAt: serverTimestamp()
      });
    }
    await batch.commit();

    showToast(`Imported ${parsedHomeworkImportData.length} homework assignments! ✅`, "success");
    hwUploadPreview.classList.remove("visible");
    parsedHomeworkImportData = [];
  } catch (error) {
    console.error("Error importing homework:", error);
    showToast("Failed to import homework.", "error");
  }

  hwImportBtn.disabled = false;
  hwImportBtn.textContent = "Import All";
});

hwCancelPreviewBtn.addEventListener("click", () => {
  hwUploadPreview.classList.remove("visible");
  parsedHomeworkImportData = [];
});

/* ========================================
   HOMEWORK — EXPORT AS EXCEL
   ======================================== */
exportHomeworkBtn.addEventListener("click", () => {
  if (allHomework.length === 0) {
    showToast("No homework to export.", "info");
    return;
  }

  try {
    const data = allHomework.map((hw) => ({
      Title: hw.title,
      "Due Date": hw.dueDate || "",
      Description: hw.description || "",
      Status: hw.status || "pending"
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Homework");

    // Generate filename
    const classSlug = (currentClassName || "class").replace(/[^a-zA-Z0-9]/g, "_").toLowerCase().replace(/_+/g, "_").replace(/^_|_$/g, "") || "class";
    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `${classSlug}_homework_${dateStr}.xlsx`;

    XLSX.writeFile(wb, filename);
    showToast(`Exported ${allHomework.length} homework assignments! 📥`, "success");
  } catch (error) {
    console.error("Error exporting homework:", error);
    showToast("Failed to export homework.", "error");
  }
});

/* ========================================
   HOMEWORK — DELETE ALL
   ======================================== */
deleteAllHomeworkBtn.addEventListener("click", async () => {
  if (allHomework.length === 0) {
    showToast("No homework to delete.", "info");
    return;
  }

  if (!confirm(`Delete ALL ${allHomework.length} homework assignment${allHomework.length > 1 ? "s" : ""} for "${currentClassName}"? This will also remove all completion records. This cannot be undone.`)) return;

  deleteAllHomeworkBtn.disabled = true;
  deleteAllHomeworkBtn.textContent = `Deleting ${allHomework.length}...`;

  try {
    const batch = writeBatch(db);

    // Delete all homework for this class
    const hwRef = collection(db, "homework");
    const hwQ = query(hwRef, where("classId", "==", currentClassId));
    const hwSnap = await getDocs(hwQ);
    hwSnap.forEach((d) => batch.delete(doc(db, "homework", d.id)));

    // Delete all completion records for this class
    const compRef = collection(db, "homeworkCompletion");
    const compQ = query(compRef, where("classId", "==", currentClassId));
    const compSnap = await getDocs(compQ);
    compSnap.forEach((d) => batch.delete(doc(db, "homeworkCompletion", d.id)));

    await batch.commit();

    showToast(`Deleted all ${allHomework.length} homework assignments.`, "info");
    expandedHomeworkId = null;
  } catch (error) {
    console.error("Error deleting all homework:", error);
    showToast("Failed to delete homework.", "error");
  }

  deleteAllHomeworkBtn.disabled = false;
  deleteAllHomeworkBtn.textContent = "Delete All";
});

/* ========================================
   STUDENTS — REAL-TIME LISTENER
   ======================================== */
function setupClassStudentsListener(classId) {
  if (unsubscribeClassStudents) unsubscribeClassStudents();

  const stuRef = collection(db, "students");
  const q = query(stuRef, where("classId", "==", classId));

  unsubscribeClassStudents = onSnapshot(
    q,
    (snapshot) => {
      allStudents = [];
      snapshot.forEach((d) => allStudents.push({ id: d.id, ...d.data() }));
      // Sort by name client-side (avoids needing a composite index)
      allStudents.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      renderClassStudents(allStudents);
      updateEmailRecipientCount();
    },
    (error) => {
      console.error("Students listener error:", error);
      showToast("Failed to load students.", "error");
    }
  );
}

function renderClassStudents(students) {
  classStudentCount.textContent = students.length;

  if (students.length === 0) {
    classStudentBody.innerHTML = `<tr><td colspan="4" class="student-table-empty">No students enrolled yet.</td></tr>`;
    return;
  }

  classStudentBody.innerHTML = students
    .map(
      (s) => `
      <tr data-student-id="${s.id}" data-parent-name="${escapeHtml(s.parentName || "")}" data-parent-email="${escapeHtml(s.parentEmail || "")}">
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td class="editable-cell parent-name-cell">${s.parentName ? escapeHtml(s.parentName) : '<span style="color:var(--color-text-tertiary);">—</span>'}</td>
        <td class="editable-cell parent-email-cell">${s.parentEmail ? escapeHtml(s.parentEmail) : '<span style="color:var(--color-text-tertiary);">—</span>'}</td>
        <td style="width:70px;">
          <button class="btn-icon edit-student-btn" data-student-id="${s.id}" title="Edit parent info">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="delete-btn" data-student-id="${s.id}" data-student-name="${escapeHtml(s.name)}" title="Remove ${escapeHtml(s.name)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </td>
      </tr>`
    )
    .join("");

  classStudentBody.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.studentId;
      const name = btn.dataset.studentName;
      if (confirm(`Remove ${name} from this class?`)) {
        try {
          await deleteDoc(doc(db, "students", id));
          showToast(`Removed ${name}.`, "info");
        } catch (error) {
          console.error("Error deleting student:", error);
          showToast("Failed to remove student.", "error");
        }
      }
    });
  });
}

// Inline edit for class student parent info — using event delegation on classStudentBody
classStudentBody.addEventListener("click", async (e) => {
  const editBtn = e.target.closest(".edit-student-btn");
  if (!editBtn) return;
  
  const row = editBtn.closest("tr");
  if (!row) return;
  
  const studentId = row.dataset.studentId;
  const nameCell = row.querySelector(".parent-name-cell");
  const emailCell = row.querySelector(".parent-email-cell");
  if (!nameCell || !emailCell) return;
  
  // Get current values from data attributes
  const currentName = row.dataset.parentName || "";
  const currentEmail = row.dataset.parentEmail || "";
  
  // Replace cells with input fields
  nameCell.innerHTML = `<input type="text" class="form-input form-input-inline" value="${escapeHtml(currentName)}" placeholder="Parent name">`;
  emailCell.innerHTML = `<input type="email" class="form-input form-input-inline" value="${escapeHtml(currentEmail)}" placeholder="Parent email">`;
  
  // Replace actions with save/cancel
  const actionsCell = editBtn.closest("td");
  const saveBtn = document.createElement("button");
  saveBtn.className = "btn btn-small btn-primary save-student-btn";
  saveBtn.textContent = "Save";
  saveBtn.dataset.studentId = studentId;
  
  const cancelBtn = document.createElement("button");
  cancelBtn.className = "btn btn-small btn-outline cancel-student-edit-btn";
  cancelBtn.textContent = "Cancel";
  cancelBtn.style.marginLeft = "6px";
  
  actionsCell.innerHTML = "";
  actionsCell.appendChild(saveBtn);
  actionsCell.appendChild(cancelBtn);
});

// Save edited student
classStudentBody.addEventListener("click", async (e) => {
  const saveBtn = e.target.closest(".save-student-btn");
  if (!saveBtn) return;
  
  const row = saveBtn.closest("tr");
  if (!row) return;
  
  const studentId = saveBtn.dataset.studentId;
  const nameInput = row.querySelector(".parent-name-cell input");
  const emailInput = row.querySelector(".parent-email-cell input");
  
  const newName = nameInput ? nameInput.value.trim() : "";
  const newEmail = emailInput ? emailInput.value.trim() : "";
  
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";
  
  try {
    await updateDoc(doc(db, "students", studentId), {
      parentName: newName,
      parentEmail: newEmail
    });
    showToast("Parent info updated! ✅", "success");
  } catch (error) {
    console.error("Error updating student:", error);
    showToast("Failed to update parent info.", "error");
  }
  
  // Re-render will happen via the Firestore onSnapshot listener
});

// Cancel edit
classStudentBody.addEventListener("click", (e) => {
  const cancelBtn = e.target.closest(".cancel-student-edit-btn");
  if (!cancelBtn) return;
  
  const row = cancelBtn.closest("tr");
  if (!row) return;
  
  // Just re-render will revert via onSnapshot
  // But trigger a quick revert by reloading from current students
  renderClassStudents(allStudents);
});

/* ========================================
   ADD SINGLE STUDENT
   ======================================== */
addStudentBtn.addEventListener("click", async () => {
  const name = studentNameInput.value.trim();
  const parentName = parentNameInput.value.trim();
  const parentEmail = parentEmailInput.value.trim();

  if (!name) { showToast("Please enter the student's name.", "error"); return; }
  if (!currentClassId) return;

  addStudentBtn.disabled = true;
  addStudentBtn.textContent = "Adding...";

  try {
    await addDoc(collection(db, "students"), {
      classId: currentClassId,
      name,
      parentName: parentName || "",
      parentEmail: parentEmail || "",
      createdAt: serverTimestamp()
    });
    showToast(`Added ${name}! ✅`, "success");
    studentNameInput.value = "";
    parentNameInput.value = "";
    parentEmailInput.value = "";
  } catch (error) {
    console.error("Error adding student:", error);
    showToast("Failed to add student.", "error");
  }

  addStudentBtn.disabled = false;
  addStudentBtn.textContent = "Add";
});

/* ========================================
   BULK ADD STUDENTS
   ======================================== */
addStudentsBulkBtn.addEventListener("click", async () => {
  const rawNames = studentBulkInput.value;
  const rawEmails = parentEmailBulkInput.value;

  const names = rawNames.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  if (names.length === 0) { showToast("Please enter at least one student name.", "error"); return; }
  if (!currentClassId) return;

  // Parse emails — one per line, matching names
  const emails = rawEmails.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  addStudentsBulkBtn.disabled = true;
  addStudentsBulkBtn.textContent = `Adding ${names.length}...`;

  try {
    const batch = writeBatch(db);
    names.forEach((name, i) => {
      const ref = doc(collection(db, "students"));
      batch.set(ref, {
        classId: currentClassId,
        name,
        parentName: "",
        parentEmail: emails[i] || "",
        createdAt: serverTimestamp()
      });
    });
    await batch.commit();

    showToast(`Added ${names.length} students! ✅`, "success");
    studentBulkInput.value = "";
    parentEmailBulkInput.value = "";
  } catch (error) {
    console.error("Error adding students (bulk):", error);
    showToast("Failed to add students.", "error");
  }

  addStudentsBulkBtn.disabled = false;
  addStudentsBulkBtn.textContent = "Add All";
});

/* ========================================
   EXCEL / CSV IMPORT
   ======================================== */
uploadArea.addEventListener("click", () => fileInput.click());

uploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadArea.classList.add("drag-over");
});
uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("drag-over");
});
uploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadArea.classList.remove("drag-over");
  if (e.dataTransfer.files.length > 0) {
    handleFile(e.dataTransfer.files[0]);
  }
});

fileInput.addEventListener("change", () => {
  if (fileInput.files.length > 0) {
    handleFile(fileInput.files[0]);
    fileInput.value = "";
  }
});

function handleFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["xlsx", "xls", "csv"].includes(ext)) {
    showToast("Unsupported file format. Use .xlsx, .xls, or .csv", "error");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (json.length === 0) {
        showToast("No data found in file.", "error");
        return;
      }

      const headers = Object.keys(json[0]);
      const nameKey = headers.find((h) => h.toLowerCase().trim() === "name");
      const parentNameKey = headers.find((h) => h.toLowerCase().trim() === "parent name" || h.toLowerCase().trim() === "parentname" || h.toLowerCase().trim() === "parent");
      const parentEmailKey = headers.find((h) => h.toLowerCase().trim() === "parent email" || h.toLowerCase().trim() === "parentemail" || h.toLowerCase().trim() === "email");

      if (!nameKey) {
        showToast("File must have a 'Name' column.", "error");
        return;
      }

      parsedImportData = [];
      const errors = [];

      json.forEach((row, i) => {
        const rawName = String(row[nameKey]).trim();
        const rawParentName = parentNameKey ? String(row[parentNameKey]).trim() : "";
        const rawParentEmail = parentEmailKey ? String(row[parentEmailKey]).trim() : "";

        if (!rawName) {
          errors.push(`Row ${i + 2}: missing name`);
          return;
        }
        parsedImportData.push({ name: rawName, parentName: rawParentName, parentEmail: rawParentEmail });
      });

      if (parsedImportData.length === 0) {
        showToast("No valid rows found to import.", "error");
        return;
      }

      previewBody.innerHTML = parsedImportData
        .map((s, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.parentName)}</td><td>${escapeHtml(s.parentEmail)}</td></tr>`)
        .join("");
      previewCount.textContent = `${parsedImportData.length} student${parsedImportData.length > 1 ? "s" : ""}`;
      uploadPreview.classList.add("visible");

      if (errors.length > 0) {
        showToast(`${parsedImportData.length} valid rows. ${errors.length} skipped.`, "info");
        console.warn("Import errors:", errors);
      }
    } catch (error) {
      console.error("Error parsing file:", error);
      showToast("Failed to parse file. Ensure it's a valid Excel/CSV file.", "error");
    }
  };
  reader.readAsArrayBuffer(file);
}

importBtn.addEventListener("click", async () => {
  if (parsedImportData.length === 0 || !currentClassId) return;

  importBtn.disabled = true;
  importBtn.textContent = `Importing ${parsedImportData.length}...`;

  try {
    const batch = writeBatch(db);
    for (const student of parsedImportData) {
      const ref = doc(collection(db, "students"));
      batch.set(ref, {
        classId: currentClassId,
        name: student.name,
        parentName: student.parentName || "",
        parentEmail: student.parentEmail || "",
        createdAt: serverTimestamp()
      });
    }
    await batch.commit();

    showToast(`Imported ${parsedImportData.length} students! ✅`, "success");
    uploadPreview.classList.remove("visible");
    parsedImportData = [];
  } catch (error) {
    console.error("Error importing students:", error);
    showToast("Failed to import students.", "error");
  }

  importBtn.disabled = false;
  importBtn.textContent = "Import All";
});

cancelPreviewBtn.addEventListener("click", () => {
  uploadPreview.classList.remove("visible");
  parsedImportData = [];
});

function updateHomeworkEmailSelect(homework) {
  emailHomeworkSelect.innerHTML = `
    <option value="">— Select homework —</option>
    ${homework
      .map((hw) => `<option value="${hw.id}">${escapeHtml(hw.title)} ${hw.dueDate ? "(Due: " + hw.dueDate + ")" : ""}</option>`)
      .join("")}
  `;

  updateEmailPreview();
}

/* ========================================
   EMAIL — STUDENT SELECTION
   ======================================== */
function renderEmailStudentSelection(hwId) {
  if (allStudents.length === 0) {
    emailStudentSelection.style.display = "none";
    return;
  }

  emailStudentSelection.style.display = "block";
  const hw = hwId ? allHomework.find((h) => h.id === hwId) : null;

  let html = "";
  allStudents.forEach((student) => {
    const hasEmail = student.parentEmail && student.parentEmail.trim().length > 0;      const completed = hwId ? allCompletions.has(`${hwId}_${student.id}`) : false;
      const selected = emailSelectedStudents.has(student.id);
      const statusText = !hasEmail ? "No email" : completed ? "Done" : "Not done";
      const statusClass = !hasEmail ? "status-no-email" : completed ? "status-done" : "status-not-done";

    html += `
      <label class="email-student-item" data-student-id="${student.id}">
        <input type="checkbox" ${selected ? "checked" : ""} ${!hasEmail ? "disabled" : ""}>
        <span class="student-name">${escapeHtml(student.name)}</span>
        <span class="student-email-label">${escapeHtml(student.parentEmail || "No email")}</span>
        <span class="student-status-badge ${statusClass}">${statusText}</span>
      </label>`;
  });

  emailStudentList.innerHTML = html;

  // Checkbox change handlers
  emailStudentList.querySelectorAll("input[type='checkbox']:not([disabled])").forEach((cb) => {
    cb.addEventListener("change", () => {
      const label = cb.closest(".email-student-item");
      const studentId = label.dataset.studentId;
      if (cb.checked) {
        emailSelectedStudents.add(studentId);
      } else {
        emailSelectedStudents.delete(studentId);
      }
      updateEmailPreview();
    });
  });

  updateEmailPreview();
}

// Select All button
emailSelectAllBtn.addEventListener("click", () => {
  allStudents.forEach((s) => {
    if (s.parentEmail && s.parentEmail.trim().length > 0) {
      emailSelectedStudents.add(s.id);
    }
  });
  renderEmailStudentSelection(emailHomeworkSelect.value);
});

// Incomplete Only button
emailSelectIncompleteBtn.addEventListener("click", () => {
  const hwId = emailHomeworkSelect.value;
  if (!hwId) return;
  allStudents.forEach((s) => {
    const completed = allCompletions.has(`${hwId}_${s.id}`);
    const hasEmail = s.parentEmail && s.parentEmail.trim().length > 0;
    if (!completed && hasEmail) {
      emailSelectedStudents.add(s.id);
    } else {
      emailSelectedStudents.delete(s.id);
    }
  });
  renderEmailStudentSelection(hwId);
});

/* ========================================
   EMAIL — PREVIEW & SEND
   ======================================== */
function updateEmailRecipientCount() {
  const withEmail = allStudents.filter((s) => s.parentEmail && s.parentEmail.trim().length > 0);
  emailRecipientCount.textContent = `${withEmail.length} parent${withEmail.length !== 1 ? "s" : ""} with email on file`;
}

// Update preview on any input change
emailHomeworkSelect.addEventListener("change", () => {
  const hwId = emailHomeworkSelect.value;
  
  // Auto-select incomplete students when a new homework is chosen
  if (hwId) {
    emailSelectedStudents.clear();
    allStudents.forEach((s) => {
      const completed = allCompletions.has(`${hwId}_${s.id}`);
      const hasEmail = s.parentEmail && s.parentEmail.trim().length > 0;
      if (!completed && hasEmail) {
        emailSelectedStudents.add(s.id);
      }
    });
  } else {
    emailSelectedStudents.clear();
  }
  
  renderEmailStudentSelection(hwId);
  updateEmailPreview();
});

emailSubjectInput.addEventListener("input", updateEmailPreview);
emailBodyInput.addEventListener("input", updateEmailPreview);

function updateEmailPreview() {
  const hwId = emailHomeworkSelect.value;
  const subject = emailSubjectInput.value.trim();
  const body = emailBodyInput.value.trim();

  // Get selected students with emails
  const selectedWithEmail = allStudents.filter(
    (s) => emailSelectedStudents.has(s.id) && s.parentEmail && s.parentEmail.trim().length > 0
  );

  previewRecipients.textContent = `${selectedWithEmail.length} parent${selectedWithEmail.length !== 1 ? "s" : ""}`;
  previewSubject.textContent = subject || "—";
  previewMessage.textContent = body || "Your message will appear here...";

  sendEmailBtn.disabled = !(subject && body && selectedWithEmail.length > 0);

  // Auto-generate subject if homework is selected and subject is empty
  if (hwId && !subject) {
    const hw = allHomework.find((h) => h.id === hwId);
    if (hw) {
      const suggested = `Homework Update: ${hw.title}`;
      emailSubjectInput.value = suggested;
      previewSubject.textContent = suggested;
    }
  }

  // Auto-generate body if homework is selected and body is empty
  if (hwId && !body) {
    const hw = allHomework.find((h) => h.id === hwId);
    if (hw) {
      const dueDateStr = hw.dueDate
        ? new Date(hw.dueDate + "T00:00:00").toLocaleDateString("en-US", {
            weekday: "long", month: "long", day: "numeric"
          })
        : "TBD";
      const suggested = `Dear Parents,

I hope this message finds you well. I am writing to inform you about an upcoming homework assignment for ${currentClassName}:

📝 ${hw.title}
📅 Due: ${dueDateStr}

${hw.description ? `Description: ${hw.description}

` : ""}Please encourage your child to complete this assignment on time. If you have any questions or concerns, please don't hesitate to reach out.

Best regards,
${currentUser?.displayName || "Your Teacher"}
${currentUser?.email || ""}`;
      emailBodyInput.value = suggested;
      previewMessage.textContent = suggested;
    }
  }

  // Re-check disabled after auto-fill
  const newSubject = emailSubjectInput.value.trim();
  const newBody = emailBodyInput.value.trim();
  const newSelected = allStudents.filter(
    (s) => emailSelectedStudents.has(s.id) && s.parentEmail && s.parentEmail.trim().length > 0
  );
  sendEmailBtn.disabled = !(newSubject && newBody && newSelected.length > 0);
}

/* ========================================
   SEND EMAIL VIA GMAIL API
   ======================================== */
/* ========================================
   EMAIL QUICK TEMPLATES
   ======================================== */
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".email-template-btn");
  if (!btn) return;
  
  const key = btn.dataset.template;
  const teacherName = currentUser?.displayName || "Your Teacher";
  const className = currentClassName || "our class";
  const classNameTitle = currentClassName || "Class";
  
  // Get selected homework details if any
  const hwId = emailHomeworkSelect.value;
  const selectedHw = hwId ? allHomework.find((h) => h.id === hwId) : null;
  let hwDetails = "";
  if (selectedHw) {
    const dueStr = selectedHw.dueDate
      ? new Date(selectedHw.dueDate + "T00:00:00").toLocaleDateString("en-US", {
          weekday: "long", month: "long", day: "numeric"
        })
      : "TBD";
    hwDetails = `\n\n📝 Homework: ${selectedHw.title}\n📅 Due: ${dueStr}`;
    if (selectedHw.description) {
      hwDetails += `\n📄 ${selectedHw.description}`;
    }
  }
  
  let subject, body;
  
  switch (key) {
    case "general":
      subject = `General Update - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nI hope this message finds you well. I wanted to share a quick update about our class.\n\n${currentClassName ? `In ${currentClassName}, we have been working hard and making great progress. ` : ""}${hwDetails ? `Here are the latest homework details:${hwDetails}\n\n` : ""}Please feel free to reach out if you have any questions or concerns.\n\nBest regards,\n${teacherName}`;
      break;
    case "meeting":
      subject = `Parent-Teacher Meeting Request - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nI hope this message finds you well. I would like to schedule a parent-teacher meeting to discuss your child's progress in ${className}.${hwDetails ? ` We can also go over the latest homework:${hwDetails}` : ""}\n\nPlease let me know some convenient times, and I will do my best to accommodate. The meeting can be in person or via video call.\n\nLooking forward to speaking with you.\n\nBest regards,\n${teacherName}`;
      break;
    case "reminder":
      subject = `Reminder - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nThis is a friendly reminder about ${currentClassName ? `our ${currentClassName} class` : "upcoming class activities"}.${hwDetails ? ` Please take note of the following:${hwDetails}` : ""}\n\nPlease ensure your child comes prepared with the necessary materials. If you have any questions, please don't hesitate to reach out.\n\nThank you for your continued support.\n\nBest regards,\n${teacherName}`;
      break;
    case "praise":
      subject = `Great News - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nI am delighted to share some positive news about your child's progress in ${className}.\n\nYour child has been doing an excellent job and I wanted to let you know how proud I am of their efforts. Keep up the great work!\n\nBest regards,\n${teacherName}`;
      break;
    case "hwreminder":
      subject = `Homework Reminder - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nThis is a friendly reminder that your child has a homework assignment due soon for ${className}.${hwDetails}${!hwDetails ? `\n\nPlease check the homework section in the portal for more details.` : ""}\n\nPlease encourage your child to complete and submit the assignment on time. If there are any difficulties or questions, please don't hesitate to reach out.\n\nThank you for your support.\n\nBest regards,\n${teacherName}`;
      break;
    case "failing":
      subject = `Missing Homework Submission - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nI am writing to inform you that your child has not submitted the following homework assignment for ${className}:${hwDetails}${!hwDetails ? `\n\nPlease check the homework section in the portal for more details.` : ""}\n\nIt is important that all assignments are completed on time to ensure your child keeps up with the class. Please speak with your child about this and encourage them to submit the missing work as soon as possible.\n\nIf you have any questions or need support, please feel free to contact me.\n\nBest regards,\n${teacherName}`;
      break;
    default:
      // Check if this is a custom Firestore template
      if (key && key.startsWith("custom-")) {
        const templateId = key.replace("custom-", "");
        const customTemplate = allEmailTemplates.find((t) => t.id === templateId);
        if (!customTemplate) return;
        subject = customTemplate.subject || "";
        body = customTemplate.body || "";
      } else {
        return;
      }
      break;
  }
  
  emailSubjectInput.value = subject;
  emailBodyInput.value = body;
  
  // Trigger input events for preview update (also triggers updateEmailPreview)
  emailSubjectInput.dispatchEvent(new Event("input", { bubbles: true }));
  emailBodyInput.dispatchEvent(new Event("input", { bubbles: true }));
});

/* ========================================
   INSERT PLACEHOLDER HELPERS
   ======================================== */
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".insert-placeholder-btn") || e.target.closest(".admin-insert-ph-btn");
  if (!btn) return;
  const targetId = btn.dataset.target;
  const input = document.getElementById(targetId);
  if (!input) return;
  
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const text = input.value;
  const before = text.substring(0, start);
  const after = text.substring(end);
  input.value = before + "{{" + "name}}" + after;
  
  // Move cursor to after the inserted placeholder
  const newPos = start + 7; // length of "{{name}}"
  input.selectionStart = newPos;
  input.selectionEnd = newPos;
  input.focus();
  
  // Trigger input event for preview update
  input.dispatchEvent(new Event("input", { bubbles: true }));
});

/* ========================================
   SEND EMAIL VIA GMAIL API
   ======================================== */
sendEmailBtn.addEventListener("click", async () => {
  const hwId = emailHomeworkSelect.value;
  const subject = emailSubjectInput.value.trim();
  const body = emailBodyInput.value.trim();

  if (!subject || !body) return;

  const parentsToEmail = allStudents.filter(
    (s) => emailSelectedStudents.has(s.id) && s.parentEmail && s.parentEmail.trim().length > 0
  );
  if (parentsToEmail.length === 0) { showToast("No parents selected or have email addresses on file.", "error"); return; }

  if (!confirm(`Send this email to ${parentsToEmail.length} parent${parentsToEmail.length !== 1 ? "s" : ""}?`)) return;

  sendEmailBtn.disabled = true;
  sendEmailBtn.textContent = `Sending to ${parentsToEmail.length}...`;

  // Get fresh Gmail access token
  const token = await getGmailAccessToken();
  if (!token) {
    showToast("Failed to get Gmail access. Please sign in again.", "error");
    sendEmailBtn.disabled = false;
    sendEmailBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>
      </svg>
      Send to Selected Parents`;
    return;
  }

  let sentCount = 0;
  let failCount = 0;

  // Send emails concurrently to all parents
  const results = await Promise.allSettled(
    parentsToEmail.map(async (parent) => {
      // Use the student's name for {{name}} replacement
      const studentName = parent.name || "";
      
      // Replace {{name}} placeholders with the actual student name
      const personalizedSubject = subject.replace(/\{\{name\}\}/gi, studentName);
      const personalizedBody = body.replace(/\{\{name\}\}/gi, studentName);
      
      // Ensure body uses CRLF line endings as required by RFC 2822
      const bodyWithCRLF = personalizedBody.replace(/\r?\n/g, "\r\n");
      const emailContent = [
        `From: ${currentUser?.displayName || currentUser.email} <${currentUser.email}>`,
        `To: ${parent.parentEmail}`,
        `Subject: ${personalizedSubject}`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "",
        bodyWithCRLF
      ].join("\r\n");

      // Base64url encode the email content
      const encoded = btoa(unescape(encodeURIComponent(emailContent)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ raw: encoded })
      });

      if (!response.ok) {
        throw new Error(`Gmail API responded with ${response.status}`);
      }
    })
  );

  sentCount = results.filter((r) => r.status === "fulfilled").length;
  failCount = results.filter((r) => r.status === "rejected").length;
  results.filter((r) => r.status === "rejected").forEach((r) => {
    console.error("Email send failed:", r.reason);
  });

  // Log to Firestore
  try {
    const hw = hwId ? allHomework.find((h) => h.id === hwId) : null;
    await addDoc(collection(db, "emailLog"), {
      classId: currentClassId,
      className: currentClassName,
      homeworkId: hwId || "",
      homeworkTitle: hw?.title || "",
      subject,
      body,
      recipientCount: sentCount,
      failCount,
      sentAt: serverTimestamp(),
      teacherEmail: currentUser.email
    });
  } catch (logError) {
    console.error("Error logging email:", logError);
  }

  if (sentCount > 0) {
    showToast(`Sent ${sentCount} email${sentCount > 1 ? "s" : ""}! ✅`, "success");
  }
  if (failCount > 0) {
    showToast(`${failCount} email${failCount > 1 ? "s" : ""} failed to send.`, "error");
  }

  sendEmailBtn.disabled = false;
  sendEmailBtn.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>
    </svg>
    Send to Selected Parents`;
});

/* ========================================
   PROGRESS MATRIX
   ======================================== */
function renderProgressMatrix() {
  if (allHomework.length === 0 || allStudents.length === 0) {
    progressMatrix.style.display = "none";
    progressEmpty.style.display = "flex";
    progressCount.textContent = "0%";
    return;
  }

  progressEmpty.style.display = "none";
  progressMatrix.style.display = "block";

  // Calculate overall completion percentage
  const totalCells = allHomework.length * allStudents.length;
  let completedCells = 0;
  allHomework.forEach((hw) => {
    allStudents.forEach((s) => {
      if (allCompletions.has(`${hw.id}_${s.id}`)) completedCells++;
    });
  });
  const overallPct = totalCells > 0 ? Math.round((completedCells / totalCells) * 100) : 0;
  progressCount.textContent = `${overallPct}%`;

  // Build the table
  let html = `<table class="progress-table">
    <thead>
      <tr>
        <th>Student</th>
        ${allHomework
          .map((hw) => {
            // Count completed for this homework
            const hwDone = allStudents.filter((s) => allCompletions.has(`${hw.id}_${s.id}`)).length;
            return `<th>${escapeHtml(hw.title.length > 12 ? hw.title.slice(0, 12) + "…" : hw.title)}<br><span style="font-weight:400;font-size:0.65rem;text-transform:none;">${hwDone}/${allStudents.length}</span></th>`;
          })
          .join("")}
        <th style="font-size:0.7rem;">%</th>
      </tr>
    </thead>
    <tbody>`;

  // Rows: students
  allStudents.forEach((student) => {
    let studentDone = 0;
    html += `<tr>
      <td>${escapeHtml(student.name)}</td>`;

    allHomework.forEach((hw) => {
      const done = allCompletions.has(`${hw.id}_${student.id}`);
      if (done) studentDone++;
      html += `<td>
        <div class="progress-cell ${done ? "done" : "pending"}" data-hw-id="${hw.id}" data-student-id="${student.id}" title="${done ? "Completed" : "Not completed"}: ${escapeHtml(hw.title)}">
          ${done ? "✅" : "➕"}
        </div>
      </td>`;
    });

    const studentPct = allHomework.length > 0 ? Math.round((studentDone / allHomework.length) * 100) : 0;
    const pctClass = studentPct >= 80 ? "high" : studentPct >= 50 ? "mid" : "low";
    html += `<td><span class="progress-pct ${pctClass}">${studentPct}%</span></td>`;
    html += `</tr>`;
  });

  // Summary row
  html += `<tr class="progress-summary-row">
    <td><strong>Completed</strong></td>`;
  allHomework.forEach((hw) => {
    const hwDone = allStudents.filter((s) => allCompletions.has(`${hw.id}_${s.id}`)).length;
    const pct = allStudents.length > 0 ? Math.round((hwDone / allStudents.length) * 100) : 0;
    const pctClass = pct >= 80 ? "high" : pct >= 50 ? "mid" : "low";
    html += `<td><span class="progress-pct ${pctClass}">${hwDone}/${allStudents.length}</span></td>`;
  });
  html += `<td><span class="progress-pct ${overallPct >= 80 ? "high" : overallPct >= 50 ? "mid" : "low"}">${overallPct}%</span></td>`;
  html += `</tr>`;

  html += `</tbody></table>`;

  progressMatrix.innerHTML = html;

  // Click handlers on progress cells
  progressMatrix.querySelectorAll(".progress-cell").forEach((cell) => {
    cell.addEventListener("click", async () => {
      const hwId = cell.dataset.hwId;
      const studentId = cell.dataset.studentId;
      const isDone = cell.classList.contains("done");
      await toggleHomeworkCompletion(hwId, studentId, !isDone);
    });
  });
}

/* ========================================
   PROGRESS — EXPORT AS EXCEL
   ======================================== */
exportProgressBtn.addEventListener("click", () => {
  if (allHomework.length === 0 || allStudents.length === 0) {
    showToast("No progress data to export. Add homework and students first.", "info");
    return;
  }

  try {
    const headers = ["Student Name"];
    allHomework.forEach((hw) => {
      headers.push(hw.title);
    });
    headers.push("Completion %");

    const rows = [headers];
    allStudents.forEach((student) => {
      const row = [student.name];
      let studentDone = 0;
      allHomework.forEach((hw) => {
        const done = allCompletions.has(`${hw.id}_${student.id}`);
        if (done) studentDone++;
        row.push(done ? "✓ Completed" : "✗ Not Completed");
      });
      const pct = allHomework.length > 0 ? Math.round((studentDone / allHomework.length) * 100) : 0;
      row.push(`${pct}%`);
      rows.push(row);
    });

    const summaryRow = [`Completed (out of ${allStudents.length} students)`];
    let totalDone = 0;
    const totalCells = allHomework.length * allStudents.length;
    allHomework.forEach((hw) => {
      const hwDone = allStudents.filter((s) => allCompletions.has(`${hw.id}_${s.id}`)).length;
      totalDone += hwDone;
      const pct = allStudents.length > 0 ? Math.round((hwDone / allStudents.length) * 100) : 0;
      summaryRow.push(`${hwDone}/${allStudents.length} (${pct}%)`);
    });
    const overallPct = totalCells > 0 ? Math.round((totalDone / totalCells) * 100) : 0;
    summaryRow.push(`${overallPct}%`);
    rows.push(summaryRow);

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 25 }, ...allHomework.map(() => ({ wch: 18 })), { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Progress");

    const classSlug = (currentClassName || "class").replace(/[^a-zA-Z0-9]/g, "_").toLowerCase().replace(/_+/g, "_").replace(/^_|_$/g, "") || "class";
    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `${classSlug}_progress_${dateStr}.xlsx`;

    XLSX.writeFile(wb, filename);
    showToast(`Exported progress for ${allStudents.length} students across ${allHomework.length} assignments! 📥`, "success");
  } catch (error) {
    console.error("Error exporting progress:", error);
    showToast("Failed to export progress.", "error");
  }
});
/* ========================================
   TEACHERS VIEW
   ======================================== */
teachersToggleBtn.addEventListener("click", () => {
  dashboardView.style.display = "none";
  classDetailView.style.display = "none";
  logView.style.display = "none";
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
  teachersView.style.display = "block";
  // Only admins can add or remove teachers
  teacherAddSection.style.display = isAdmin ? "block" : "none";
  setupTeachersListener();
});

backFromTeachersBtn.addEventListener("click", () => {
  teachersView.style.display = "none";
  dashboardView.style.display = "block";
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
});

function setupTeachersListener() {
  if (unsubscribeTeachers) unsubscribeTeachers();

  const teachersRef = collection(db, "allowedUsers");

  unsubscribeTeachers = onSnapshot(
    teachersRef,
    (snapshot) => {
      const teachers = [];
      snapshot.forEach((d) => teachers.push({ id: d.id, email: d.data().email || "—" }));
      renderTeacherList(teachers);
    },
    (error) => {
      console.error("Teachers listener error:", error);
      showToast("Failed to load teacher list.", "error");
    }
  );
}

function renderTeacherList(teachers) {
  teacherCount.textContent = teachers.length;

  if (teachers.length === 0) {
    teacherTableBody.innerHTML = `<tr><td colspan="${isAdmin ? 2 : 1}" class="student-table-empty">No teachers added yet.</td></tr>`;
    return;
  }

  teacherTableBody.innerHTML = teachers
    .map(
      (t) => `
      <tr>
        <td>${escapeHtml(t.email)}</td>
        ${isAdmin ? `
        <td style="width:60px;">
          <button class="btn-icon delete-teacher-btn" data-teacher-email="${escapeHtml(t.id)}" title="Remove ${escapeHtml(t.email)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </td>` : ""}
      </tr>`
    )
    .join("");

  document.querySelectorAll(".delete-teacher-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!isAdmin) { showToast("Only admins can remove teachers.", "error"); return; }
      const email = btn.dataset.teacherEmail;
      if (email.toLowerCase() === currentUser?.email?.toLowerCase()) {
        showToast("You cannot remove yourself!", "error");
        return;
      }
      if (confirm(`Remove ${email} from authorized teachers?`)) {
        try {
          await deleteDoc(doc(db, "allowedUsers", email));
          showToast(`Removed ${email}.`, "info");
        } catch (error) {
          console.error("Error removing teacher:", error);
          showToast("Failed to remove teacher.", "error");
        }
      }
    });
  });
}

addTeacherBtn.addEventListener("click", async () => {
  if (!isAdmin) { showToast("Only admins can add teachers.", "error"); return; }
  const email = teacherEmailInput.value.trim().toLowerCase();
  if (!email) { showToast("Please enter the teacher's email.", "error"); return; }
  if (!email.includes("@")) { showToast("Please enter a valid email.", "error"); return; }

  addTeacherBtn.disabled = true;
  addTeacherBtn.textContent = "Adding...";

  try {
    const ref = doc(db, "allowedUsers", email);
    await setDoc(ref, { email });
    showToast(`Added ${email}! ✅`, "success");
    teacherEmailInput.value = "";
  } catch (error) {
    console.error("Error adding teacher:", error);
    showToast("Failed to add teacher.", "error");
  }

  addTeacherBtn.disabled = false;
  addTeacherBtn.textContent = "Add Teacher";
});

addTeachersBulkBtn.addEventListener("click", async () => {
  if (!isAdmin) { showToast("Only admins can add teachers.", "error"); return; }
  const raw = teacherBulkInput.value;
  const emails = raw.split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l.includes("@"));

  if (emails.length === 0) { showToast("Please enter at least one valid email.", "error"); return; }

  addTeachersBulkBtn.disabled = true;
  addTeachersBulkBtn.textContent = `Adding ${emails.length}...`;

  try {
    const batch = writeBatch(db);
    for (const email of emails) {
      const ref = doc(db, "allowedUsers", email);
      batch.set(ref, { email });
    }
    await batch.commit();
    showToast(`Added ${emails.length} teacher${emails.length > 1 ? "s" : ""}! ✅`, "success");
    teacherBulkInput.value = "";
  } catch (error) {
    console.error("Error adding teachers (bulk):", error);
    showToast("Failed to add teachers.", "error");
  }

  addTeachersBulkBtn.disabled = false;
  addTeachersBulkBtn.textContent = "Add Teachers";
});

/* ========================================
   EMAIL LOG VIEW
   ======================================== */
logToggleBtn.addEventListener("click", () => {
  dashboardView.style.display = "none";
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
  logView.style.display = "block";
  setupEmailLogListener();
});

backFromLogBtn.addEventListener("click", () => {
  logView.style.display = "none";
  dashboardView.style.display = "block";
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
});

function setupEmailLogListener() {
  if (unsubscribeEmailLog) unsubscribeEmailLog();

  const logRef = collection(db, "emailLog");
  const q = query(logRef, orderBy("sentAt", "desc"), limit(100));

  unsubscribeEmailLog = onSnapshot(
    q,
    (snapshot) => {
      const entries = [];
      snapshot.forEach((d) => entries.push({ id: d.id, ...d.data() }));
      renderEmailLog(entries);
    },
    (error) => {
      console.error("Email log listener error:", error);
      showToast("Failed to load email log.", "error");
    }
  );
}

function formatTime(timestamp) {
  if (!timestamp) return "—";
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  const now = new Date();
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function renderEmailLog(entries) {
  logCount.textContent = entries.length;

  if (entries.length === 0) {
    logTableBody.innerHTML = `<tr><td colspan="4" class="student-table-empty">No emails sent yet.</td></tr>`;
    return;
  }

  logTableBody.innerHTML = entries
    .map(
      (e) => `
      <tr>
        <td><strong>${escapeHtml(e.subject || "—")}</strong></td>
        <td>${escapeHtml(e.className || "—")}</td>
        <td>${e.recipientCount || 0} parent${e.recipientCount !== 1 ? "s" : ""}${e.failCount > 0 ? ` (${e.failCount} failed)` : ""}</td>
        <td style="white-space:nowrap;color:var(--color-text-tertiary);font-size:0.8rem;">${formatTime(e.sentAt)}</td>
      </tr>`
    )
    .join("");
}

/* ========================================
   UTILITY
   ======================================== */
function escapeHtml(text) {
  const d = document.createElement("div");
  d.textContent = text;
  return d.innerHTML;
}
n
=======
/* ========================================
   Teacher Portal — Homework & Parent Communication
   Firebase v9+ Modular SDK + Gmail API
   ======================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  onSnapshot,
  orderBy,
  where,
  limit,
  serverTimestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

/* ========================================
   🔧 CONFIGURATION
   Loaded from config.js — see config.example.js for setup.
   ======================================== */
const firebaseConfig = window.CONFIG?.firebaseConfig;
if (!firebaseConfig?.apiKey) {
  console.error("❌ Missing Firebase config. Copy config.example.js to config.js and fill in your values.");
  document.body.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;padding:40px;text-align:center;">
    <div>
      <h1 style="color:#ef4444;">⚠️ Configuration Missing</h1>
      <p style="color:#6b7280;font-size:1.1rem;max-width:500px;line-height:1.6;">
        Copy <code style="background:#f3f4f6;padding:2px 6px;border-radius:4px;">config.example.js</code> 
        to <code style="background:#f3f4f6;padding:2px 6px;border-radius:4px;">config.js</code> and fill in 
        your Firebase project credentials before using this app.
      </p>
    </div>
  </div>`;
  throw new Error("Missing Firebase config — app cannot start.");
}

/* ========================================
   INITIALIZE FIREBASE
   ======================================== */
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

// Request Gmail send scope so we can email parents
provider.addScope("https://www.googleapis.com/auth/gmail.send");

/* ========================================
   STATE
   ======================================== */
let currentUser = null;
let accessToken = null;
let tokenExpiresAt = 0;
let unsubscribeClasses = null;
let unsubscribeHomework = null;
let unsubscribeClassStudents = null;
let unsubscribeTeachers = null;
let unsubscribeEmailLog = null;
let allStudents = [];       // students for current class view
let currentClassId = null;
let currentClassName = "";
let parsedImportData = [];
let allCompletions = new Map();  // key: `${hwId}_${studentId}` → true if completed
let parsedHomeworkImportData = [];  // parsed homework rows for import preview
let expandedHomeworkId = null;   // currently expanded homework id
let unsubscribeCompletions = null;

/* ========================================
   DOM REFS
   ======================================== */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

/* General */
const loginScreen          = $("#loginScreen");
const dashboardScreen      = $("#dashboardScreen");
const googleSignInBtn      = $("#googleSignInBtn");
const logoutBtn            = $("#logoutBtn");
const logoutFromDeniedBtn  = $("#logoutFromDeniedBtn");
const userAvatar           = $("#userAvatar");
const userEmail            = $("#userEmail");
const toastContainer       = $("#toastContainer");
const homeLink             = $("#homeLink");
const accessDenied         = $("#accessDenied");

/* Dashboard */
const dashboardView       = $("#dashboardView");
const totalClassesEl      = $("#totalClasses");
const totalStudentsEl     = $("#totalStudents");
const pendingHomeworkEl   = $("#pendingHomework");
const overdueHomeworkEl   = $("#overdueHomework");
const classGrid           = $("#classGrid");
const classSection        = $("#classSection");
const loadingState        = $("#loadingState");
const emptyState          = $("#emptyState");
const errorState          = $("#errorState");
const errorMessage        = $("#errorMessage");
const retryBtn            = $("#retryBtn");
const emptyCreateClassBtn = $("#emptyCreateClassBtn");
const createClassBtn      = $("#createClassBtn");
const adminFilterBar      = $("#adminFilterBar");
const adminTeacherFilter  = $("#adminTeacherFilter");

/* Modal */
const modalOverlay        = $("#modalOverlay");
const modalTitle          = $("#modalTitle");
const modalClassName      = $("#modalClassName");
const modalClassDesc      = $("#modalClassDesc");
const modalSaveBtn        = $("#modalSaveBtn");
const modalCancelBtn      = $("#modalCancelBtn");
const modalCloseBtn       = $("#modalCloseBtn");

/* Teachers */
const teachersView         = $("#teachersView");
const adminToggleBtn       = $("#adminToggleBtn");
const adminView             = $("#adminView");
const backFromAdminBtn      = $("#backFromAdminBtn");
const adminTabs             = $$(".admin-tab");
const adminTabTemplates     = $("#adminTabTemplates");
const adminTabEmailTemplates = $("#adminTabEmailTemplates");
const adminTemplateName     = $("#adminTemplateName");
const adminTemplateDesc     = $("#adminTemplateDesc");
const adminCreateTemplateBtn = $("#adminCreateTemplateBtn");
const adminTemplateSelect   = $("#adminTemplateSelect");
const adminTemplateStudents = $("#adminTemplateStudents");
const adminStudentName      = $("#adminStudentName");
const adminParentName       = $("#adminParentName");
const adminParentEmail      = $("#adminParentEmail");
const adminAddStudentBtn    = $("#adminAddStudentBtn");
const adminBulkNames        = $("#adminBulkNames");
const adminBulkEmails       = $("#adminBulkEmails");
const adminBulkAddBtn       = $("#adminBulkAddBtn");
const adminUploadArea       = $("#adminUploadArea");
const adminFileInput        = $("#adminFileInput");
const adminTemplateNameDisplay = $("#adminTemplateNameDisplay");
const adminTemplateStudentCount = $("#adminTemplateStudentCount");
const adminStudentBody      = $("#adminStudentBody");
const adminTemplateCount    = $("#adminTemplateCount");
const adminTemplateList     = $("#adminTemplateList");
const modalTemplateSelect    = $("#modalTemplateSelect");
const modalTemplateInfo      = $("#modalTemplateInfo");

/* Admin Email Templates */
const adminEmailTemplateName    = $("#adminEmailTemplateName");
const adminEmailTemplateSubject = $("#adminEmailTemplateSubject");
const adminEmailTemplateBody    = $("#adminEmailTemplateBody");
const adminSaveEmailTemplateBtn = $("#adminSaveEmailTemplateBtn");
const adminCancelEmailTemplateEdit = $("#adminCancelEmailTemplateEdit");
const adminEmailTemplateEditHint = $("#adminEmailTemplateEditHint");
const adminEmailTemplateCount   = $("#adminEmailTemplateCount");
const adminEmailTemplateList    = $("#adminEmailTemplateList");

/* Admin Tab - Admins */
const adminTabAdmins         = $("#adminTabAdmins");
const adminEmailInput        = $("#adminEmailInput");
const adminAddAdminBtn       = $("#adminAddAdminBtn");
const adminBulkAdminEmails   = $("#adminBulkAdminEmails");
const adminAddAdminsBulkBtn  = $("#adminAddAdminsBulkBtn");
const adminAdminCount        = $("#adminAdminCount");
const adminAdminBody         = $("#adminAdminBody");
const adminPrimaryAdminDisplay = $("#adminPrimaryAdminDisplay");

const teachersToggleBtn    = $("#teachersToggleBtn");
const backFromTeachersBtn  = $("#backFromTeachersBtn");
const teacherAddSection    = $("#teacherAddSection");
const teacherEmailInput    = $("#teacherEmailInput");
const addTeacherBtn        = $("#addTeacherBtn");
const teacherBulkInput     = $("#teacherBulkInput");
const addTeachersBulkBtn   = $("#addTeachersBulkBtn");
const teacherTableBody     = $("#teacherTableBody");
const teacherCount         = $("#teacherCount");

/* Email Log */
const logView              = $("#logView");
const logToggleBtn         = $("#logToggleBtn");
const backFromLogBtn       = $("#backFromLogBtn");
const logTableBody         = $("#logTableBody");
const logCount             = $("#logCount");

/* Class Detail */
const classDetailView      = $("#classDetailView");
const backFromClassBtn     = $("#backFromClassBtn");
const classNameDisplay     = $("#classNameDisplay");
const classDescDisplay     = $("#classDescDisplay");
const deleteClassBtn       = $("#deleteClassBtn");

/* Tabs */
const tabs                 = $$(".tab");
const tabHomework           = $("#tabHomework");
const tabStudents           = $("#tabStudents");
const tabEmail              = $("#tabEmail");

/* Homework Tab */
const hwTitleInput         = $("#hwTitleInput");
const hwDueDateInput       = $("#hwDueDateInput");
const hwDescInput          = $("#hwDescInput");
const addHomeworkBtn       = $("#addHomeworkBtn");
const homeworkList         = $("#homeworkList");
const hwCount              = $("#hwCount");
const hwUploadArea         = $("#hwUploadArea");
const hwFileInput          = $("#hwFileInput");
const hwUploadPreview      = $("#hwUploadPreview");
const hwPreviewBody        = $("#hwPreviewBody");
const hwPreviewCount       = $("#hwPreviewCount");
const hwImportBtn          = $("#hwImportBtn");
const hwCancelPreviewBtn   = $("#hwCancelPreviewBtn");
const exportHomeworkBtn    = $("#exportHomeworkBtn");
const deleteAllHomeworkBtn = $("#deleteAllHomeworkBtn");

/* Students Tab */
const studentNameInput     = $("#studentNameInput");
const parentNameInput      = $("#parentNameInput");
const parentEmailInput     = $("#parentEmailInput");
const addStudentBtn        = $("#addStudentBtn");
const studentBulkInput     = $("#studentBulkInput");
const parentEmailBulkInput = $("#parentEmailBulkInput");
const addStudentsBulkBtn   = $("#addStudentsBulkBtn");
const uploadArea           = $("#uploadArea");
const fileInput            = $("#fileInput");
const uploadPreview        = $("#uploadPreview");
const previewBody          = $("#previewBody");
const previewCount         = $("#previewCount");
const importBtn            = $("#importBtn");
const cancelPreviewBtn     = $("#cancelPreviewBtn");
const classStudentBody     = $("#classStudentBody");
const classStudentCount    = $("#classStudentCount");

/* Email Tab */
const emailHomeworkSelect  = $("#emailHomeworkSelect");
const emailSubjectInput    = $("#emailSubjectInput");
const emailBodyInput       = $("#emailBodyInput");
const sendEmailBtn         = $("#sendEmailBtn");
const emailSenderDisplay   = $("#emailSenderDisplay");
const previewRecipients    = $("#previewRecipients");
const previewSubject       = $("#previewSubject");
const previewMessage       = $("#previewMessage");
const emailRecipientCount  = $("#emailRecipientCount");
const emailStudentSelection = $("#emailStudentSelection");
const emailStudentList     = $("#emailStudentList");
const emailSelectAllBtn    = $("#emailSelectAllBtn");
const emailSelectIncompleteBtn = $("#emailSelectIncompleteBtn");

// Track selected student IDs for email
let emailSelectedStudents = new Set();

/* Admin */
let isAdmin = false;
let adminFilterTeacher = ""; // selected teacher email for dashboard filter
let adminTemplateStudentList = [];  // students for selected admin template
let adminTemplateId = null;      // currently selected admin template id
let adminAllTemplates = [];
let adminEditingEmailTemplateId = null; // id of email template being edited
let allEmailTemplates = []; // cached email templates from Firestore

// Set the primary admin display once
const primaryAdminEmail = window.CONFIG?.adminEmail || "";
if (primaryAdminEmail && adminPrimaryAdminDisplay) {
  adminPrimaryAdminDisplay.textContent = primaryAdminEmail;
}


/* Progress Tab */
const tabProgress          = $("#tabProgress");
const progressMatrix       = $("#progressMatrix");
const progressEmpty        = $("#progressEmpty");
const progressCount        = $("#progressCount");
const exportProgressBtn    = $("#exportProgressBtn");

/* ========================================
   TOAST SYSTEM
   ======================================== */
function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.classList.add("toast-out");
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

/* ========================================
   AUTH STATE MANAGEMENT
   ======================================== */
onAuthStateChanged(auth, async (user) => {
  console.log("Auth state changed:", user ? user.email : "null");
  if (user) {
    currentUser = user;

    const authorized = await checkIfAllowed(user.email);
    if (authorized) {
      // Check if user is admin
      isAdmin = await checkIfAdmin(user.email);
      showDashboardView();
      setupClassListener();
      // Set default due date to 7 days from now if input exists
      if (hwDueDateInput) {
        const future = new Date();
        future.setDate(future.getDate() + 7);
        hwDueDateInput.value = future.toISOString().split("T")[0];
      }
    } else {
      showAccessDenied();
    }
  } else {
    currentUser = null;
    accessToken = null;
    isAdmin = false;
    showLogin();
    cleanupListeners();
  }
});

function cleanupListeners() {
  if (unsubscribeClasses) { unsubscribeClasses(); unsubscribeClasses = null; }
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeCompletions) { unsubscribeCompletions(); unsubscribeCompletions = null; }
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
  if (unsubscribeAdmins) { unsubscribeAdmins(); unsubscribeAdmins = null; }
}

/* ========================================
   ADMIN VIEW
   ======================================== */
adminToggleBtn.addEventListener("click", () => {
  dashboardView.style.display = "none";
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  logView.style.display = "none";
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
  adminView.style.display = "block";
  activateAdminTab("templates");
  loadAdminTemplates();
});

backFromAdminBtn.addEventListener("click", () => {
  adminView.style.display = "none";
  dashboardView.style.display = "block";
});

function activateAdminTab(tabName) {
  adminTabs.forEach((t) => t.classList.toggle("active", t.dataset.adminTab === tabName));
  adminTabTemplates.classList.toggle("active", tabName === "templates");
  adminTabEmailTemplates.classList.toggle("active", tabName === "emailtemplates");
  adminTabAdmins.classList.toggle("active", tabName === "admins");
  if (tabName === "emailtemplates") {
    loadAdminEmailTemplates();
  }
  if (tabName === "admins") {
    setupAdminsListener();
  }
}

adminTabs.forEach((tab) => {
  tab.addEventListener("click", () => activateAdminTab(tab.dataset.adminTab));
});

/* ========================================
   ADMIN — CLASS TEMPLATES
   ======================================== */

// Load admin templates
async function loadAdminTemplates() {
  try {
    const templatesRef = collection(db, "adminClasses");
    const q = query(templatesRef, orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    adminAllTemplates = [];
    snap.forEach((d) => adminAllTemplates.push({ id: d.id, ...d.data() }));
    renderAdminTemplateList();
    updateAdminTemplateSelect();
  } catch (error) {
    console.error("Error loading admin templates:", error);
    showToast("Failed to load templates.", "error");
  }
}

function renderAdminTemplateList() {
  adminTemplateCount.textContent = adminAllTemplates.length;

  if (adminAllTemplates.length === 0) {
    adminTemplateList.innerHTML = `
      <div class="empty-state" style="display:flex;padding:40px 20px;">
        <p style="font-size:0.9rem;color:var(--color-text-tertiary);">No templates created yet. Create one above!</p>
      </div>`;
    return;
  }

  adminTemplateList.innerHTML = adminAllTemplates
    .map(
      (t) => `
      <div class="admin-template-card">
        <div class="admin-template-info">
          <h4>${escapeHtml(t.name)}</h4>
          ${t.description ? `<p>${escapeHtml(t.description)}</p>` : ""}
          <div class="student-count">${(t.students && t.students.length) || 0} students</div>
        </div>
        <div class="admin-template-actions">
          <button class="btn btn-small btn-outline" onclick="document.querySelector('#adminTemplateSelect').value='${t.id}'; document.querySelector('#adminTemplateSelect').dispatchEvent(new Event('change'))">Edit Students</button>
          <button class="btn btn-small btn-outline delete-template-btn" data-template-id="${t.id}" data-template-name="${escapeHtml(t.name)}" style="color:var(--color-error);">Delete</button>
        </div>
      </div>`
    )
    .join("");

  document.querySelectorAll(".delete-template-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.templateId;
      const name = btn.dataset.templateName;
      if (confirm(`Delete template "${name}" and all its students?`)) {
        try {
          await deleteDoc(doc(db, "adminClasses", id));
          showToast(`Deleted "${name}".`, "info");
          loadAdminTemplates();
          if (adminTemplateId === id) {
            adminTemplateId = null;
            adminTemplateStudentList = [];
            adminTemplateStudents.style.display = "none";
          }
        } catch (error) {
          console.error("Error deleting template:", error);
          showToast("Failed to delete template.", "error");
        }
      }
    });
  });
}

function updateAdminTemplateSelect() {
  const currentVal = adminTemplateSelect.value;
  adminTemplateSelect.innerHTML = `
    <option value="">— Select a template —</option>
    ${adminAllTemplates
      .map((t) => `<option value="${t.id}">${escapeHtml(t.name)} (${(t.students && t.students.length) || 0} students)</option>`)
      .join("")}
  `;
  if (currentVal && adminAllTemplates.find((t) => t.id === currentVal)) {
    adminTemplateSelect.value = currentVal;
  }
}

// Create template
adminCreateTemplateBtn.addEventListener("click", async () => {
  const name = adminTemplateName.value.trim();
  if (!name) { showToast("Please enter a template name.", "error"); return; }

  adminCreateTemplateBtn.disabled = true;
  adminCreateTemplateBtn.textContent = "Creating...";

  try {
    await addDoc(collection(db, "adminClasses"), {
      name,
      description: adminTemplateDesc.value.trim(),
      students: [],
      createdBy: currentUser.email,
      createdAt: serverTimestamp()
    });
    showToast(`Template "${name}" created! ✅`, "success");
    adminTemplateName.value = "";
    adminTemplateDesc.value = "";
    loadAdminTemplates();
  } catch (error) {
    console.error("Error creating template:", error);
    showToast("Failed to create template.", "error");
  }

  adminCreateTemplateBtn.disabled = false;
  adminCreateTemplateBtn.textContent = "Create Template";
});

/* ========================================
   ADMIN — MANAGE ADMINS
   ======================================== */
let unsubscribeAdmins = null;

function setupAdminsListener() {
  if (unsubscribeAdmins) unsubscribeAdmins();

  const adminsRef = collection(db, "admins");

  unsubscribeAdmins = onSnapshot(
    adminsRef,
    (snapshot) => {
      const admins = [];
      snapshot.forEach((d) => admins.push({ id: d.id, email: d.data().email || d.id }));
      renderAdminList(admins);
    },
    (error) => {
      console.error("Admins listener error:", error);
      showToast("Failed to load admin list.", "error");
    }
  );

  // Primary admin display is set once from config
  // (the info card visibility is handled by the HTML's inline styles)
}

function renderAdminList(admins) {
  adminAdminCount.textContent = admins.length;

  if (admins.length === 0) {
    adminAdminBody.innerHTML = `<tr><td colspan="2" class="student-table-empty">No additional admins added yet.</td></tr>`;
    return;
  }

  adminAdminBody.innerHTML = admins
    .map(
      (a) => `
      <tr>
        <td>${escapeHtml(a.email)}${a.email.toLowerCase() === (currentUser?.email || "").toLowerCase() ? ' <span class="badge badge-primary" style="font-size:0.72rem;padding:1px 6px;border-radius:4px;">You</span>' : ""}</td>
        <td style="width:60px;">
          <button class="btn-icon delete-admin-btn" data-admin-id="${escapeHtml(a.id)}" data-admin-email="${escapeHtml(a.email)}" title="Remove ${escapeHtml(a.email)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </td>
      </tr>`
    )
    .join("");

  document.querySelectorAll(".delete-admin-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.adminId;
      const email = btn.dataset.adminEmail;
      if (email.toLowerCase() === currentUser?.email?.toLowerCase()) {
        showToast("You cannot remove yourself!", "error");
        return;
      }
      if (confirm(`Remove ${email} from admins?`)) {
        try {
          await deleteDoc(doc(db, "admins", id));
          showToast(`Removed ${email} from admins.`, "info");
        } catch (error) {
          console.error("Error removing admin:", error);
          showToast("Failed to remove admin.", "error");
        }
      }
    });
  });
}

// Add single admin
adminAddAdminBtn.addEventListener("click", async () => {
  const email = adminEmailInput.value.trim().toLowerCase();
  if (!email) { showToast("Please enter an email.", "error"); return; }
  if (!email.includes("@")) { showToast("Please enter a valid email.", "error"); return; }

  adminAddAdminBtn.disabled = true;
  adminAddAdminBtn.textContent = "Adding...";

  try {
    await setDoc(doc(db, "admins", email), { email });
    showToast(`Added ${email} as admin! ✅`, "success");
    adminEmailInput.value = "";
  } catch (error) {
    console.error("Error adding admin:", error);
    showToast("Failed to add admin.", "error");
  }

  adminAddAdminBtn.disabled = false;
  adminAddAdminBtn.textContent = "Add Admin";
});

// Bulk add admins
adminAddAdminsBulkBtn.addEventListener("click", async () => {
  const rawEmails = adminBulkAdminEmails.value;
  const emails = rawEmails
    .split(/\n|,/)
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l.length > 0 && l.includes("@"));

  if (emails.length === 0) { showToast("Please enter at least one valid email.", "error"); return; }

  adminAddAdminsBulkBtn.disabled = true;
  adminAddAdminsBulkBtn.textContent = `Adding ${emails.length}...`;

  try {
    const batch = writeBatch(db);
    emails.forEach((email) => {
      const ref = doc(db, "admins", email);
      batch.set(ref, { email });
    });
    await batch.commit();
    showToast(`Added ${emails.length} admins! ✅`, "success");
    adminBulkAdminEmails.value = "";
  } catch (error) {
    console.error("Error adding admins (bulk):", error);
    showToast("Failed to add admins.", "error");
  }

  adminAddAdminsBulkBtn.disabled = false;
  adminAddAdminsBulkBtn.textContent = "Add Admins";
});

/* ========================================
   ADMIN — EMAIL TEMPLATES
   ======================================== */

async function loadAdminEmailTemplates() {
  try {
    const templatesRef = collection(db, "emailTemplates");
    const q = query(templatesRef, orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    allEmailTemplates = [];
    snap.forEach((d) => allEmailTemplates.push({ id: d.id, ...d.data() }));
    renderAdminEmailTemplateList();
  } catch (error) {
    console.error("Error loading email templates:", error);
    showToast("Failed to load email templates.", "error");
  }
}

function renderAdminEmailTemplateList() {
  adminEmailTemplateCount.textContent = allEmailTemplates.length;

  if (allEmailTemplates.length === 0) {
    adminEmailTemplateList.innerHTML = `
      <div class="empty-state" style="display:flex;padding:40px 20px;">
        <p style="font-size:0.9rem;color:var(--color-text-tertiary);">No email templates created yet. Create one above!</p>
      </div>`;
    return;
  }

  adminEmailTemplateList.innerHTML = allEmailTemplates
    .map(
      (t) => `
      <div class="admin-template-card">
        <div class="admin-template-info">
          <h4>${escapeHtml(t.name)}</h4>
          <p style="font-size:0.75rem;color:var(--color-text-tertiary);">Subject: ${escapeHtml(t.subject || "—")}</p>
          <p style="font-size:0.72rem;color:var(--color-text-tertiary);margin-top:2px;">Body: ${escapeHtml((t.body || "").substring(0, 80))}${(t.body || "").length > 80 ? "…" : ""}</p>
        </div>
        <div class="admin-template-actions">
          <button class="btn btn-small btn-outline edit-email-template-btn" data-template-id="${t.id}">Edit</button>
          <button class="btn btn-small btn-outline delete-email-template-btn" data-template-id="${t.id}" data-template-name="${escapeHtml(t.name)}" style="color:var(--color-error);">Delete</button>
        </div>
      </div>`
    )
    .join("");

  // Edit buttons
  document.querySelectorAll(".edit-email-template-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.templateId;
      const template = allEmailTemplates.find((t) => t.id === id);
      if (!template) return;
      adminEditingEmailTemplateId = id;
      adminEmailTemplateName.value = template.name || "";
      adminEmailTemplateSubject.value = template.subject || "";
      adminEmailTemplateBody.value = template.body || "";
      adminSaveEmailTemplateBtn.textContent = "Update Template";
      adminCancelEmailTemplateEdit.style.display = "";
      adminEmailTemplateEditHint.style.display = "block";
      adminEmailTemplateName.focus();
    });
  });

  // Delete buttons
  document.querySelectorAll(".delete-email-template-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.templateId;
      const name = btn.dataset.templateName;
      if (confirm(`Delete email template "${name}"?`)) {
        try {
          await deleteDoc(doc(db, "emailTemplates", id));
          showToast(`Deleted "${name}".`, "info");
          loadAdminEmailTemplates();
        } catch (error) {
          console.error("Error deleting email template:", error);
          showToast("Failed to delete template.", "error");
        }
      }
    });
  });
}

// Cancel edit
adminCancelEmailTemplateEdit.addEventListener("click", () => {
  adminEditingEmailTemplateId = null;
  adminEmailTemplateName.value = "";
  adminEmailTemplateSubject.value = "";
  adminEmailTemplateBody.value = "";
  adminSaveEmailTemplateBtn.textContent = "Save Template";
  adminCancelEmailTemplateEdit.style.display = "none";
  adminEmailTemplateEditHint.style.display = "none";
});

// Save / Update email template
adminSaveEmailTemplateBtn.addEventListener("click", async () => {
  const name = adminEmailTemplateName.value.trim();
  const subject = adminEmailTemplateSubject.value.trim();
  const body = adminEmailTemplateBody.value.trim();

  if (!name) { showToast("Please enter a template name.", "error"); return; }
  if (!subject) { showToast("Please enter a subject.", "error"); return; }
  if (!body) { showToast("Please enter a body.", "error"); return; }

  adminSaveEmailTemplateBtn.disabled = true;
  adminSaveEmailTemplateBtn.textContent = "Saving...";

  try {
    if (adminEditingEmailTemplateId) {
      // Update existing
      await updateDoc(doc(db, "emailTemplates", adminEditingEmailTemplateId), {
        name,
        subject,
        body
      });
      showToast(`Updated "${name}"! ✅`, "success");
    } else {
      // Create new
      await addDoc(collection(db, "emailTemplates"), {
        name,
        subject,
        body,
        createdBy: currentUser.email,
        createdAt: serverTimestamp()
      });
      showToast(`Template "${name}" created! ✅`, "success");
    }

    // Reset form
    adminEditingEmailTemplateId = null;
    adminEmailTemplateName.value = "";
    adminEmailTemplateSubject.value = "";
    adminEmailTemplateBody.value = "";
    adminSaveEmailTemplateBtn.textContent = "Save Template";
    adminCancelEmailTemplateEdit.style.display = "none";
    adminEmailTemplateEditHint.style.display = "none";
    loadAdminEmailTemplates();
  } catch (error) {
    console.error("Error saving email template:", error);
    showToast("Failed to save template.", "error");
  }

  adminSaveEmailTemplateBtn.disabled = false;
});

// Select template to manage students
adminTemplateSelect.addEventListener("change", async () => {
  const tId = adminTemplateSelect.value;
  adminTemplateId = tId;

  if (!tId) {
    adminTemplateStudents.style.display = "none";
    adminTemplateNameDisplay.textContent = "this template";
    adminTemplateStudentCount.textContent = "0";
    adminStudentBody.innerHTML = `<tr><td colspan="4" class="student-table-empty">Select a template above to view and manage students.</td></tr>`;
    return;
  }

  const template = adminAllTemplates.find((t) => t.id === tId);
  if (!template) return;

  adminTemplateNameDisplay.textContent = template.name;
  adminTemplateStudentList = template.students || [];
  adminTemplateStudents.style.display = "block";
  renderAdminStudents();
});

function renderAdminStudents() {
  const students = adminTemplateStudentList || [];
  adminTemplateStudentCount.textContent = students.length;

  if (students.length === 0) {
    adminStudentBody.innerHTML = `<tr><td colspan="4" class="student-table-empty">No students in this template yet.</td></tr>`;
    return;
  }

  adminStudentBody.innerHTML = students
    .map(
      (s, i) => `
      <tr data-index="${i}" data-parent-name="${escapeHtml(s.parentName || "")}" data-parent-email="${escapeHtml(s.parentEmail || "")}">
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td class="admin-edit-name-cell">${s.parentName ? escapeHtml(s.parentName) : '<span style="color:var(--color-text-tertiary);">—</span>'}</td>
        <td class="admin-edit-email-cell">${s.parentEmail ? escapeHtml(s.parentEmail) : '<span style="color:var(--color-text-tertiary);">—</span>'}</td>
        <td style="width:70px;">
          <button class="btn-icon edit-admin-student-btn" data-index="${i}" title="Edit parent info">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="btn-icon delete-admin-student-btn" data-index="${i}" data-name="${escapeHtml(s.name)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </td>
      </tr>`
    )
    .join("");

  document.querySelectorAll(".delete-admin-student-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const index = parseInt(btn.dataset.index);
      const name = btn.dataset.name;
      if (confirm(`Remove ${name} from this template?`)) {
        try {
          const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
          if (!template) return;
          const students = template.students || [];
          students.splice(index, 1);
          await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
          adminTemplateStudentList = students;
          template.students = students;
          renderAdminStudents();
          updateAdminTemplateSelect();
          renderAdminTemplateList();
          showToast(`Removed ${name}.`, "info");
        } catch (error) {
          console.error("Error removing student:", error);
          showToast("Failed to remove student.", "error");
        }
      }
    });
  });

  // Inline edit for admin template students — event delegation on adminStudentBody
}

adminStudentBody.addEventListener("click", async (e) => {
  const editBtn = e.target.closest(".edit-admin-student-btn");
  if (editBtn) {
    e.preventDefault();
    const row = editBtn.closest("tr");
    if (!row) return;
    
    const index = parseInt(row.dataset.index);
    const nameCell = row.querySelector(".admin-edit-name-cell");
    const emailCell = row.querySelector(".admin-edit-email-cell");
    if (!nameCell || !emailCell) return;
    
    const currentName = row.dataset.parentName || "";
    const currentEmail = row.dataset.parentEmail || "";
    
    nameCell.innerHTML = `<input type="text" class="form-input form-input-inline" value="${escapeHtml(currentName)}" placeholder="Parent name">`;
    emailCell.innerHTML = `<input type="email" class="form-input form-input-inline" value="${escapeHtml(currentEmail)}" placeholder="Parent email">`;
    
    const actionsCell = editBtn.closest("td");
    const saveBtn = document.createElement("button");
    saveBtn.className = "btn btn-small btn-primary save-admin-student-btn";
    saveBtn.textContent = "Save";
    saveBtn.dataset.index = index;
    
    const cancelBtn = document.createElement("button");
    cancelBtn.className = "btn btn-small btn-outline cancel-admin-student-edit-btn";
    cancelBtn.textContent = "Cancel";
    cancelBtn.style.marginLeft = "6px";
    
    actionsCell.innerHTML = "";
    actionsCell.appendChild(saveBtn);
    actionsCell.appendChild(cancelBtn);
    return;
  }
  
  const saveBtn = e.target.closest(".save-admin-student-btn");
  if (saveBtn) {
    const row = saveBtn.closest("tr");
    if (!row) return;
    
    const index = parseInt(row.dataset.index);
    const nameInput = row.querySelector(".admin-edit-name-cell input");
    const emailInput = row.querySelector(".admin-edit-email-cell input");
    if (!nameInput || !emailInput) return;
    
    const newName = nameInput.value.trim();
    const newEmail = emailInput.value.trim();
    
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";
    
    try {
      const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
      if (!template) throw new Error("Template not found");
      const students = [...(template.students || [])];
      if (index < 0 || index >= students.length) throw new Error("Invalid index");
      students[index] = { ...students[index], parentName: newName, parentEmail: newEmail };
      await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
      adminTemplateStudentList = students;
      template.students = students;
      showToast("Parent info updated! ✅", "success");
    } catch (error) {
      console.error("Error updating student:", error);
      showToast("Failed to update parent info.", "error");
    }
    
    renderAdminStudents();
    updateAdminTemplateSelect();
    renderAdminTemplateList();
    return;
  }
  
  const cancelBtn = e.target.closest(".cancel-admin-student-edit-btn");
  if (cancelBtn) {
    renderAdminStudents();
  }
});

// Add single student to template
adminAddStudentBtn.addEventListener("click", async () => {
  const name = adminStudentName.value.trim();
  const parentName = adminParentName.value.trim();
  const parentEmail = adminParentEmail.value.trim();

  if (!name) { showToast("Please enter the student's name.", "error"); return; }
  if (!adminTemplateId) { showToast("Please select a template first.", "error"); return; }

  adminAddStudentBtn.disabled = true;
  adminAddStudentBtn.textContent = "Adding...";

  try {
    const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
    if (!template) { showToast("Template not found.", "error"); return; }
    const students = template.students || [];
    students.push({ name, parentName: parentName || "", parentEmail: parentEmail || "" });
    await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
    template.students = students;
    adminTemplateStudentList = students;
    renderAdminStudents();
    updateAdminTemplateSelect();
    renderAdminTemplateList();
    showToast(`Added ${name}! ✅`, "success");
    adminStudentName.value = "";
    adminParentName.value = "";
    adminParentEmail.value = "";
  } catch (error) {
    console.error("Error adding student:", error);
    showToast("Failed to add student.", "error");
  }

  adminAddStudentBtn.disabled = false;
  adminAddStudentBtn.textContent = "Add";
});

// Bulk add students to template
adminBulkAddBtn.addEventListener("click", async () => {
  const rawNames = adminBulkNames.value;
  const rawEmails = adminBulkEmails.value;
  const names = rawNames.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  if (names.length === 0) { showToast("Please enter at least one student name.", "error"); return; }
  if (!adminTemplateId) { showToast("Please select a template first.", "error"); return; }

  const emails = rawEmails.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  adminBulkAddBtn.disabled = true;
  adminBulkAddBtn.textContent = `Adding ${names.length}...`;

  try {
    const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
    if (!template) { showToast("Template not found.", "error"); return; }
    const students = template.students || [];
    names.forEach((name, i) => {
      students.push({ name, parentName: "", parentEmail: emails[i] || "" });
    });
    await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
    template.students = students;
    adminTemplateStudentList = students;
    renderAdminStudents();
    updateAdminTemplateSelect();
    renderAdminTemplateList();
    showToast(`Added ${names.length} students! ✅`, "success");
    adminBulkNames.value = "";
    adminBulkEmails.value = "";
  } catch (error) {
    console.error("Error adding students (bulk):", error);
    showToast("Failed to add students.", "error");
  }

  adminBulkAddBtn.disabled = false;
  adminBulkAddBtn.textContent = "Add All";
});

// Excel import for admin template
adminUploadArea.addEventListener("click", () => adminFileInput.click());
adminUploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  adminUploadArea.classList.add("drag-over");
});
adminUploadArea.addEventListener("dragleave", () => {
  adminUploadArea.classList.remove("drag-over");
});
adminUploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  adminUploadArea.classList.remove("drag-over");
  if (e.dataTransfer.files.length > 0) {
    handleAdminFile(e.dataTransfer.files[0]);
  }
});
adminFileInput.addEventListener("change", () => {
  if (adminFileInput.files.length > 0) {
    handleAdminFile(adminFileInput.files[0]);
    adminFileInput.value = "";
  }
});

function handleAdminFile(file) {
  if (!adminTemplateId) { showToast("Please select a template first.", "error"); return; }
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["xlsx", "xls", "csv"].includes(ext)) {
    showToast("Unsupported file format. Use .xlsx, .xls, or .csv", "error");
    return;
  }

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (json.length === 0) {
        showToast("No data found in file.", "error");
        return;
      }

      const headers = Object.keys(json[0]);
      const nameKey = headers.find((h) => h.toLowerCase().trim() === "name");
      const parentNameKey = headers.find((h) => h.toLowerCase().trim() === "parent name" || h.toLowerCase().trim() === "parentname" || h.toLowerCase().trim() === "parent");
      const parentEmailKey = headers.find((h) => h.toLowerCase().trim() === "parent email" || h.toLowerCase().trim() === "parentemail" || h.toLowerCase().trim() === "email");

      if (!nameKey) {
        showToast("File must have a 'Name' column.", "error");
        return;
      }

      const newStudents = [];
      json.forEach((row) => {
        const rawName = String(row[nameKey]).trim();
        const rawParentName = parentNameKey ? String(row[parentNameKey]).trim() : "";
        const rawParentEmail = parentEmailKey ? String(row[parentEmailKey]).trim() : "";
        if (rawName) newStudents.push({ name: rawName, parentName: rawParentName, parentEmail: rawParentEmail });
      });

      if (newStudents.length === 0) {
        showToast("No valid rows found to import.", "error");
        return;
      }

      if (!confirm(`Import ${newStudents.length} student${newStudents.length > 1 ? "s" : ""} into this template?`)) return;

      const template = adminAllTemplates.find((t) => t.id === adminTemplateId);
      if (!template) return;
      const students = template.students || [];
      newStudents.forEach((s) => students.push(s));
      await updateDoc(doc(db, "adminClasses", adminTemplateId), { students });
      template.students = students;
      adminTemplateStudentList = students;
      renderAdminStudents();
      updateAdminTemplateSelect();
      renderAdminTemplateList();
      showToast(`Imported ${newStudents.length} students! ✅`, "success");
    } catch (error) {
      console.error("Error parsing file:", error);
      showToast("Failed to parse file.", "error");
    }
  };
  reader.readAsArrayBuffer(file);
}

/* ========================================
   GOOGLE SIGN-IN
   ======================================== */
googleSignInBtn.addEventListener("click", async () => {
  try {
    googleSignInBtn.disabled = true;
    googleSignInBtn.textContent = "Signing in...";
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      accessToken = credential.accessToken;
      tokenExpiresAt = Date.now() + 3500 * 1000;
    }
  } catch (error) {
    console.error("Sign-in error:", error);
    showToast("Failed to sign in. Please try again.", "error");
    googleSignInBtn.disabled = false;
    resetGoogleBtn();
  }
});

function resetGoogleBtn() {
  googleSignInBtn.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M19.6 10.227C19.6 9.518 19.536 8.837 19.418 8.182H10V12.05H15.382C15.1506 13.3 14.4458 14.359 13.386 15.068V17.578H16.618C18.509 15.836 19.6 13.273 19.6 10.227Z" fill="#4285F4"/>
      <path d="M10 20C12.7 20 14.964 19.104 16.618 17.578L13.386 15.068C12.491 15.668 11.346 16.023 10 16.023C7.395 16.023 5.191 14.263 4.404 11.9H1.064V14.491C2.709 17.759 6.092 20 10 20Z" fill="#34A853"/>
      <path d="M4.404 11.9C4.204 11.3 4.091 10.659 4.091 10C4.091 9.341 4.204 8.7 4.404 8.1V5.509H1.064C0.384 6.859 0 8.386 0 10C0 11.614 0.384 13.141 1.064 14.491L4.404 11.9Z" fill="#FBBC05"/>
      <path d="M10 3.977C11.468 3.977 12.786 4.482 13.823 5.473L16.691 2.605C14.959 0.991 12.7 0 10 0C6.092 0 2.709 2.241 1.064 5.509L4.404 8.1C5.191 5.737 7.395 3.977 10 3.977Z" fill="#E94235"/>
    </svg>
    Sign in with Google`;
}

/* ========================================
   GET GMAIL ACCESS TOKEN (with re-auth if needed)
   ======================================== */
async function getGmailAccessToken() {
  // If we have a valid token, use it
  if (accessToken && Date.now() < tokenExpiresAt) {
    return accessToken;
  }

  // Token is expired or missing — re-authenticate to get a new one
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      accessToken = credential.accessToken;
      tokenExpiresAt = Date.now() + 3500 * 1000;
      return accessToken;
    }
  } catch (error) {
    console.error("Failed to get Gmail token:", error);
    showToast("Please grant permission to send emails via Gmail.", "error");
    return null;
  }
  return null;
}

/* ========================================
   SIGN OUT
   ======================================== */
logoutBtn.addEventListener("click", () => signOut(auth));
logoutFromDeniedBtn.addEventListener("click", () => signOut(auth));

/* Copy UID helper */
const copyUidBtn = document.getElementById("copyUidBtn");
if (copyUidBtn) {
  copyUidBtn.addEventListener("click", async () => {
    const uid = document.getElementById("userUidDisplay")?.textContent;
    if (uid && uid !== "Loading...") {
      try {
        await navigator.clipboard.writeText(uid);
        showToast("UID copied to clipboard!", "success");
      } catch {
        const ta = document.createElement("textarea");
        ta.value = uid;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        showToast("UID copied to clipboard!", "success");
      }
    }
  });
}

/* ========================================
   CHECK IF USER IS ALLOWED
   ======================================== */
async function checkIfAllowed(email) {
  try {
    const userRef = doc(db, "allowedUsers", email.toLowerCase());
    const userSnap = await getDoc(userRef);
    return userSnap.exists();
  } catch (error) {
    console.error("Error checking allowed users:", error);
    return false;
  }
}

/* ========================================
   CHECK IF USER IS ADMIN
   ======================================== */
async function checkIfAdmin(email) {
  try {
    // First admin is set in config.js
    const configuredAdmin = (window.CONFIG?.adminEmail || "").toLowerCase();
    if (configuredAdmin && email.toLowerCase() === configuredAdmin) return true;
    const adminRef = doc(db, "admins", email.toLowerCase());
    const adminSnap = await getDoc(adminRef);
    return adminSnap.exists();
  } catch (error) {
    console.error("Error checking admin:", error);
    return false;
  }
}

/* ========================================
   UI STATE HELPERS
   ======================================== */
function showLogin() {
  loginScreen.style.display = "flex";
  dashboardScreen.style.display = "none";
  googleSignInBtn.disabled = false;
  resetGoogleBtn();
}

function showDashboardView() {
  loginScreen.style.display = "none";
  dashboardScreen.style.display = "flex";
  dashboardView.style.display = "block";
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  logView.style.display = "none";
  adminView.style.display = "none";
  accessDenied.style.display = "none";
  userAvatar.src = currentUser?.photoURL || "";
  userAvatar.style.display = currentUser?.photoURL ? "block" : "none";
  userEmail.textContent = currentUser?.email || "";

  teachersToggleBtn.style.display = "flex";
  logToggleBtn.style.display = isAdmin ? "flex" : "none";
  adminToggleBtn.style.display = isAdmin ? "flex" : "none";
  adminFilterBar.style.display = isAdmin ? "flex" : "none";
  if (!isAdmin) adminTeacherFilter.value = "";
  showClassesLoading();
}

function showClassesLoading() {
  loadingState.style.display = "flex";
  emptyState.style.display = "none";
  errorState.style.display = "none";
  classSection.style.display = "none";
}

function showAccessDenied() {
  loginScreen.style.display = "none";
  dashboardScreen.style.display = "flex";
  dashboardView.style.display = "none";
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  logView.style.display = "none";
  loadingState.style.display = "none";
  emptyState.style.display = "none";
  errorState.style.display = "none";
  classSection.style.display = "none";
  accessDenied.style.display = "flex";
  userAvatar.src = currentUser?.photoURL || "";
  userAvatar.style.display = currentUser?.photoURL ? "block" : "none";
  userEmail.textContent = currentUser?.email || "";

  teachersToggleBtn.style.display = "none";
  logToggleBtn.style.display = "none";

  const uidDisplay = document.getElementById("userUidDisplay");
  if (uidDisplay && currentUser) {
    uidDisplay.textContent = currentUser.uid;
  }
}

function showError(msg) {
  loadingState.style.display = "none";
  emptyState.style.display = "none";
  errorState.style.display = "flex";
  errorMessage.textContent = msg;
  classSection.style.display = "none";
}

retryBtn.addEventListener("click", () => {
  showClassesLoading();
  setupClassListener();
});

/* ========================================
   CLASS LISTENER — REAL-TIME
   ======================================== */
let allClasses = [];

function setupClassListener() {
  if (unsubscribeClasses) unsubscribeClasses();

  const classesRef = collection(db, "classes");
  // Teachers see only their own classes; admins see all classes
  // Sort client-side to avoid needing a composite Firestore index
  const constraints = [];
  if (!isAdmin && currentUser) {
    constraints.push(where("teacherEmail", "==", currentUser.email));
  }
  const q = query(classesRef, ...constraints);

  unsubscribeClasses = onSnapshot(
    q,
    async (snapshot) => {
      const classes = [];
      snapshot.forEach((d) => classes.push({ id: d.id, ...d.data() }));
      // Sort by createdAt descending client-side
      classes.sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      });
      allClasses = classes;

      // Populate the admin teacher filter dropdown
      if (isAdmin) populateAdminTeacherFilter(classes);

      // Apply optional filter for admins
      const filteredClasses = getFilteredClasses();

      // Compute stats: count students and homework per class
      await computeClassStats(filteredClasses);

      if (filteredClasses.length === 0) {
        updateClassStats(filteredClasses);
        if (isAdmin && adminFilterTeacher) {
          // Show a filter-specific empty state
          loadingState.style.display = "none";
          emptyState.style.display = "flex";
          emptyState.querySelector("h3").textContent = "No Classes Found";
          emptyState.querySelector("p").textContent = `No classes match the selected teacher (${adminFilterTeacher}). Try a different teacher or select "All Teachers".`;
          emptyState.querySelector("button").style.display = "none";
          errorState.style.display = "none";
          classSection.style.display = "none";
        } else {
          showEmptyClasses();
        }
        return;
      }

      renderClasses(filteredClasses);
      updateClassStats(filteredClasses);
      resetEmptyStateDefaults();
      loadingState.style.display = "none";
      emptyState.style.display = "none";
      errorState.style.display = "none";
      classSection.style.display = "block";
    },
    (error) => {
      console.error("Class listener error:", error);
      showError("Failed to load classes. Check your network connection.");
    }
  );
}

async function computeClassStats(classes) {
  for (const cls of classes) {
    try {
      // Student count
      const studentsRef = collection(db, "students");
      const studentQ = query(studentsRef, where("classId", "==", cls.id));
      const studentSnap = await getDocs(studentQ);
      cls._studentCount = studentSnap.size;

      // Homework counts
      const hwRef = collection(db, "homework");
      const hwQ = query(hwRef, where("classId", "==", cls.id));
      const hwSnap = await getDocs(hwQ);
      let pending = 0, overdue = 0, total = 0;
      const today = new Date().toISOString().split("T")[0];
      hwSnap.forEach((d) => {
        total++;
        const data = d.data();
        if (data.status === "pending") {
          pending++;
          if (data.dueDate && data.dueDate < today) {
            overdue++;
          }
        }
      });
      cls._homeworkTotal = total;
      cls._homeworkPending = pending;
      cls._homeworkOverdue = overdue;
    } catch (e) {
      cls._studentCount = 0;
      cls._homeworkTotal = 0;
      cls._homeworkPending = 0;
      cls._homeworkOverdue = 0;
    }
  }
}

function showEmptyClasses() {
  loadingState.style.display = "none";
  emptyState.style.display = "flex";
  errorState.style.display = "none";
  classSection.style.display = "none";
}

/* ========================================
   ADMIN DASHBOARD FILTER
   ======================================== */
function resetEmptyStateDefaults() {
  emptyState.querySelector("h3").textContent = "No Classes Yet";
  emptyState.querySelector("p").textContent = "Create your first class to start tracking homework and communicating with parents.";
  emptyState.querySelector("button").style.display = "";
}
function populateAdminTeacherFilter(classes) {
  // Build a map of email → display name from class data
  const teacherMap = {};
  classes.forEach((c) => {
    if (c.teacherEmail && !teacherMap[c.teacherEmail]) {
      teacherMap[c.teacherEmail] = c.teacherName || "";
    }
  });
  const emails = Object.keys(teacherMap).sort();
  const currentVal = adminTeacherFilter.value;
  adminTeacherFilter.innerHTML = `
    <option value="">All Teachers</option>
    ${emails.map((email) => {
      const name = teacherMap[email];
      const label = name ? `${name} (${email})` : email;
      return `<option value="${escapeHtml(email)}">${escapeHtml(label)}</option>`;
    }).join("")}
  `;
  if (currentVal && teacherMap[currentVal] !== undefined) {
    adminTeacherFilter.value = currentVal;
  }
}

function getFilteredClasses() {
  if (!isAdmin || !adminFilterTeacher) return allClasses;
  return allClasses.filter((c) => c.teacherEmail === adminFilterTeacher);
}

adminTeacherFilter.addEventListener("change", () => {
  adminFilterTeacher = adminTeacherFilter.value;
  // Re-render with the new filter
  const filtered = getFilteredClasses();
  if (filtered.length === 0) {
    updateClassStats(filtered);
    if (adminFilterTeacher) {
      loadingState.style.display = "none";
      emptyState.style.display = "flex";
      emptyState.querySelector("h3").textContent = "No Classes Found";
      emptyState.querySelector("p").textContent = `No classes match the selected teacher (${adminFilterTeacher}). Try a different teacher or select "All Teachers".`;
      emptyState.querySelector("button").style.display = "none";
      errorState.style.display = "none";
      classSection.style.display = "none";
    } else {
      showEmptyClasses();
    }
    return;
  }
  computeClassStats(filtered).then(() => {
    renderClasses(filtered);
    updateClassStats(filtered);
    resetEmptyStateDefaults();
    loadingState.style.display = "none";
    emptyState.style.display = "none";
    errorState.style.display = "none";
    classSection.style.display = "block";
  });
});

/* ========================================
   RENDER CLASSES
   ======================================== */
function renderClasses(classes) {
  classGrid.innerHTML = classes
    .map(
      (cls) => `
      <div class="class-card" data-class-id="${cls.id}">
        <div class="class-card-title">${escapeHtml(cls.name)}</div>
        ${cls.description ? `<div class="class-card-desc">${escapeHtml(cls.description)}</div>` : '<div class="class-card-desc" style="color:var(--color-text-tertiary);font-style:italic;">No description</div>'}
        ${isAdmin && cls.teacherEmail ? `<div class="class-card-teacher">👩‍🏫 ${escapeHtml(cls.teacherName ? `${cls.teacherName} (${cls.teacherEmail})` : cls.teacherEmail)}</div>` : ""}
        <div class="class-card-stats">
          <span class="class-card-stat">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
            <strong>${cls._studentCount || 0}</strong> students
          </span>
          <span class="class-card-stat">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <strong>${cls._homeworkTotal || 0}</strong> homework
          </span>
          ${cls._homeworkOverdue > 0 ? `<span class="class-card-stat" style="color:var(--color-error);">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <strong>${cls._homeworkOverdue}</strong> overdue
          </span>` : ""}
        </div>
      </div>`
    )
    .join("");

  // Click to open class detail
  classGrid.querySelectorAll(".class-card").forEach((card) => {
    card.addEventListener("click", () => {
      const id = card.dataset.classId;
      const cls = allClasses.find((c) => c.id === id);
      if (cls) openClassDetail(cls);
    });
  });
}

/* ========================================
   UPDATE CLASS STATS
   ======================================== */
function updateClassStats(classes) {
  totalClassesEl.textContent = classes.length;

  let totalStudents = 0;
  let totalPending = 0;
  let totalOverdue = 0;

  for (const cls of classes) {
    totalStudents += cls._studentCount || 0;
    totalPending += cls._homeworkPending || 0;
    totalOverdue += cls._homeworkOverdue || 0;
  }

  totalStudentsEl.textContent = totalStudents;
  pendingHomeworkEl.textContent = totalPending;
  overdueHomeworkEl.textContent = totalOverdue;
}

/* ========================================
   CREATE / EDIT CLASS MODAL
   ======================================== */
function openCreateModal() {
  modalTitle.textContent = "Create Class";
  modalClassName.value = "";
  modalClassDesc.value = "";
  modalSaveBtn.textContent = "Create Class";
  modalSaveBtn.dataset.mode = "create";
  modalTemplateInfo.style.display = "none";
  
  // Load admin templates into the dropdown
  loadAdminTemplateOptions();
  
  modalOverlay.style.display = "flex";
  modalClassName.focus();
}

async function loadAdminTemplateOptions() {
  try {
    const templatesRef = collection(db, "adminClasses");
    const q = query(templatesRef, orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const templates = [];
    snap.forEach((d) => templates.push({ id: d.id, ...d.data() }));
    
    modalTemplateSelect.innerHTML = `
      <option value="">— Create from scratch —</option>
      ${templates.map((t) => 
        `<option value="${t.id}">${escapeHtml(t.name)} (${(t.students && t.students.length) || 0} students)</option>`
      ).join("")}
    `;
  } catch (error) {
    console.error("Error loading templates:", error);
  }
}

// When a template is selected, pre-fill name and show info
modalTemplateSelect.addEventListener("change", async () => {
  const tId = modalTemplateSelect.value;
  if (!tId) {
    modalTemplateInfo.style.display = "none";
    return;
  }
  
  try {
    const templateRef = doc(db, "adminClasses", tId);
    const snap = await getDoc(templateRef);
    if (snap.exists()) {
      const data = snap.data();
      modalClassName.value = data.name || "";
      const students = data.students || [];
      modalTemplateInfo.textContent = `This template has ${students.length} student${students.length !== 1 ? "s" : ""}. They will be added to your new class.`;
      modalTemplateInfo.style.display = "block";
    }
  } catch (error) {
    console.error("Error loading template:", error);
  }
});

emptyCreateClassBtn.addEventListener("click", openCreateModal);
createClassBtn.addEventListener("click", openCreateModal);

modalCancelBtn.addEventListener("click", () => {
  modalOverlay.style.display = "none";
});
modalCloseBtn.addEventListener("click", () => {
  modalOverlay.style.display = "none";
});
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) modalOverlay.style.display = "none";
});

modalSaveBtn.addEventListener("click", async () => {
  const name = modalClassName.value.trim();
  if (!name) { showToast("Please enter a class name.", "error"); return; }

  const description = modalClassDesc.value.trim();
  const mode = modalSaveBtn.dataset.mode;
  const templateId = modalTemplateSelect.value;

  modalSaveBtn.disabled = true;
  modalSaveBtn.textContent = "Saving...";

  try {
    if (mode === "create") {
      // Create the class
      const classRef = await addDoc(collection(db, "classes"), {
        name,
        description,
        teacherEmail: currentUser.email,
        teacherName: currentUser.displayName || "",
        createdAt: serverTimestamp()
      });

      // If a template was selected, copy students from template
      if (templateId) {
        const templateRef = doc(db, "adminClasses", templateId);
        const templateSnap = await getDoc(templateRef);
        if (templateSnap.exists()) {
          const templateData = templateSnap.data();
          const templateStudents = templateData.students || [];
          if (templateStudents.length > 0) {
            const batch = writeBatch(db);
            for (const student of templateStudents) {
              const ref = doc(collection(db, "students"));
              batch.set(ref, {
                classId: classRef.id,
                name: student.name,
                parentName: student.parentName || "",
                parentEmail: student.parentEmail || "",
                createdAt: serverTimestamp()
              });
            }
            await batch.commit();
            showToast(`Class created with ${templateStudents.length} students from template! ✅`, "success");
          } else {
            showToast(`Class "${name}" created! ✅`, "success");
          }
        } else {
          showToast(`Class "${name}" created! ✅`, "success");
        }
      } else {
        showToast(`Class "${name}" created! ✅`, "success");
      }
    }
    modalOverlay.style.display = "none";
    modalTemplateSelect.value = "";
    modalTemplateInfo.style.display = "none";
  } catch (error) {
    console.error("Error saving class:", error);
    showToast("Failed to save class. Please try again.", "error");
  }

  modalSaveBtn.disabled = false;
  modalSaveBtn.textContent = "Create Class";
});

/* ========================================
   OPEN CLASS DETAIL
   ======================================== */
function openClassDetail(cls) {
  currentClassId = cls.id;
  currentClassName = cls.name;

  dashboardView.style.display = "none";
  classDetailView.style.display = "block";

  classNameDisplay.textContent = cls.name;
  classDescDisplay.textContent = cls.description || "No description";
  emailSenderDisplay.textContent = currentUser?.displayName
    ? `${currentUser.displayName} <${currentUser.email}>`
    : currentUser?.email || "your Gmail account";

  // Activate Homework tab by default
  activateTab("homework");

  // Load homework
  setupHomeworkListener(cls.id);

  // Load students
  setupClassStudentsListener(cls.id);

  // Load completions
  setupCompletionsListener(cls.id);

  // Load custom email templates from Firestore
  loadCustomEmailTemplates();

}

/* ========================================
   BACK FROM CLASS DETAIL
   ========================================

/* ========================================
   BACK FROM CLASS DETAIL
   ======================================== */
backFromClassBtn.addEventListener("click", () => {
  classDetailView.style.display = "none";
  dashboardView.style.display = "block";
  currentClassId = null;
  expandedHomeworkId = null;
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeCompletions) { unsubscribeCompletions(); unsubscribeCompletions = null; }
});

homeLink.addEventListener("click", (e) => {
  e.preventDefault();
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  logView.style.display = "none";
  adminView.style.display = "none";
  dashboardView.style.display = "block";
  currentClassId = null;
  expandedHomeworkId = null;
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeCompletions) { unsubscribeCompletions(); unsubscribeCompletions = null; }
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
});

/* ========================================
   DELETE CLASS
   ======================================== */
deleteClassBtn.addEventListener("click", async () => {
  if (!currentClassId) return;
  if (!confirm(`Delete "${currentClassName}" and ALL its homework and student data? This cannot be undone.`)) return;

  deleteClassBtn.disabled = true;
  deleteClassBtn.textContent = "Deleting...";

  try {
    // Delete all homework for this class
    const hwRef = collection(db, "homework");
    const hwQ = query(hwRef, where("classId", "==", currentClassId));
    const hwSnap = await getDocs(hwQ);
    const batch = writeBatch(db);
    hwSnap.forEach((d) => batch.delete(doc(db, "homework", d.id)));

    // Delete all students for this class
    const stuRef = collection(db, "students");
    const stuQ = query(stuRef, where("classId", "==", currentClassId));
    const stuSnap = await getDocs(stuQ);
    stuSnap.forEach((d) => batch.delete(doc(db, "students", d.id)));

    // Delete all homework completions for this class
    const compRef = collection(db, "homeworkCompletion");
    const compQ = query(compRef, where("classId", "==", currentClassId));
    const compSnap = await getDocs(compQ);
    compSnap.forEach((d) => batch.delete(doc(db, "homeworkCompletion", d.id)));

    // Commit all deletes at once
    await batch.commit();

    // Delete the class itself
    await deleteDoc(doc(db, "classes", currentClassId));

    showToast(`"${currentClassName}" deleted.`, "info");
    backFromClassBtn.click();
  } catch (error) {
    console.error("Error deleting class:", error);
    showToast("Failed to delete class.", "error");
  }

  deleteClassBtn.disabled = false;
  deleteClassBtn.textContent = "Delete Class";
});

/* ========================================
   TABS
   ======================================== */
function activateTab(tabName) {
  tabs.forEach((t) => t.classList.toggle("active", t.dataset.tab === tabName));
  tabHomework.classList.toggle("active", tabName === "homework");
  tabStudents.classList.toggle("active", tabName === "students");
  tabEmail.classList.toggle("active", tabName === "email");
  tabProgress.classList.toggle("active", tabName === "progress");

  // Render progress matrix when tab is activated
  if (tabName === "progress") {
    renderProgressMatrix();
  }
  
  // Show student selection when email tab is activated
  if (tabName === "email") {
    renderEmailStudentSelection(emailHomeworkSelect.value);
    updateEmailPreview();
  }
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => activateTab(tab.dataset.tab));
});

/* ========================================
   HOMEWORK COMPLETIONS — REAL-TIME LISTENER
   ======================================== */
function setupCompletionsListener(classId) {
  if (unsubscribeCompletions) unsubscribeCompletions();

  const compRef = collection(db, "homeworkCompletion");
  const q = query(compRef, where("classId", "==", classId));

  unsubscribeCompletions = onSnapshot(
    q,
    (snapshot) => {
      allCompletions = new Map();
      snapshot.forEach((d) => {
        const data = d.data();
        const key = `${data.homeworkId}_${data.studentId}`;
        allCompletions.set(key, true);
      });
      // Re-render homework (if showing) and progress (if active)
      renderHomework(allHomework);
      const activeTab = document.querySelector(".tab.active");
      if (activeTab && activeTab.dataset.tab === "progress") {
        renderProgressMatrix();
      }
    },
    (error) => {
      console.error("Completions listener error:", error);
    }
  );
}

/* ========================================
   TOGGLE HOMEWORK COMPLETION
   ======================================== */
async function toggleHomeworkCompletion(homeworkId, studentId, completed) {
  try {
    if (completed) {
      // Add completion
      await addDoc(collection(db, "homeworkCompletion"), {
        homeworkId,
        studentId,
        classId: currentClassId,
        completedAt: serverTimestamp()
      });
    } else {
      // Find and delete the matching completion doc
      const compRef = collection(db, "homeworkCompletion");
      const q = query(compRef,
        where("homeworkId", "==", homeworkId),
        where("studentId", "==", studentId)
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        await deleteDoc(doc(db, "homeworkCompletion", d.id));
      }
    }
  } catch (error) {
    console.error("Error toggling completion:", error);
    showToast("Failed to update completion status.", "error");
  }
}

/* ========================================
   HOMEWORK — REAL-TIME LISTENER
   ======================================== */
let allHomework = [];

function setupHomeworkListener(classId) {
  if (unsubscribeHomework) unsubscribeHomework();

  const hwRef = collection(db, "homework");
  const q = query(hwRef, where("classId", "==", classId));

  unsubscribeHomework = onSnapshot(
    q,
    (snapshot) => {
      allHomework = [];
      snapshot.forEach((d) => allHomework.push({ id: d.id, ...d.data() }));
      // Sort by createdAt descending client-side (avoids needing a composite index)
      allHomework.sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      });
      renderHomework(allHomework);
      updateHomeworkEmailSelect(allHomework);
    },
    (error) => {
      console.error("Homework listener error:", error);
      showToast("Failed to load homework.", "error");
    }
  );
}

function renderHomework(homework) {
  hwCount.textContent = homework.length;
  const today = new Date().toISOString().split("T")[0];
  const isExpanded = (hwId) => hwId === expandedHomeworkId;

  if (homework.length === 0) {
    homeworkList.innerHTML = `
      <div class="empty-state" style="display:flex;padding:40px 20px;">
        <p style="font-size:0.9rem;color:var(--color-text-tertiary);">No homework assigned yet.</p>
      </div>`;
    return;
  }

  homeworkList.innerHTML = homework
    .map((hw) => {
      const isOverdue = hw.status === "pending" && hw.dueDate && hw.dueDate < today;
      const status = isOverdue ? "overdue" : (hw.status || "pending");
      const statusIcon = status === "completed" ? "✅" : status === "overdue" ? "⏰" : "📝";
      const expanded = isExpanded(hw.id);

      const dueDateStr = hw.dueDate
        ? new Date(hw.dueDate + "T00:00:00").toLocaleDateString("en-US", {
            weekday: "short", month: "short", day: "numeric"
          })
        : "No due date";

      // Build student checklist
      const completedCount = allStudents.filter((s) => allCompletions.has(`${hw.id}_${s.id}`)).length;
      const checklistHtml = expanded && allStudents.length > 0
        ? `
          <div class="homework-checklist">
            <div class="checklist-header">Students — check who completed this homework</div>
            ${allStudents
              .map((s) => {
                const done = allCompletions.has(`${hw.id}_${s.id}`);
                return `
                  <label class="checklist-student" data-hw-id="${hw.id}" data-student-id="${s.id}">
                    <input type="checkbox" ${done ? "checked" : ""}>
                    <span class="checklist-name ${done ? "done" : ""}">${escapeHtml(s.name)}</span>
                    ${done ? '<span class="checklist-badge">✅ Done</span>' : ""}
                  </label>`;
              })
              .join("")}
          </div>`
        : "";

      return `
        <div class="homework-item ${expanded ? "expanded" : ""}" data-hw-id="${hw.id}">
          <div class="homework-summary">
            <div class="homework-expand-icon">▶</div>
            <div class="homework-status homework-status-${status}">${statusIcon}</div>
            <div class="homework-info">
              <div class="homework-title ${status === "completed" ? "completed" : ""}">${escapeHtml(hw.title)}</div>
              ${hw.description ? `<div class="homework-desc">${escapeHtml(hw.description)}</div>` : ""}
              <div class="homework-meta">
                <span class="homework-meta-item">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  ${escapeHtml(dueDateStr)}
                </span>
                <span class="homework-meta-item ${status === "overdue" ? "homework-meta-overdue" : status === "completed" ? "homework-meta-done" : ""}">
                  ${status === "completed" ? "✅ Completed" : status === "overdue" ? "⚠️ Overdue" : "⏳ Pending"}
                </span>
                ${allStudents.length > 0 ? `<span class="homework-meta-item">📋 ${completedCount}/${allStudents.length} students done</span>` : ""}
              </div>
            </div>
            <div class="homework-actions">
              ${status !== "completed" ? `
                <button class="homework-complete-btn" data-hw-id="${hw.id}" title="Mark as completed">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </button>
              ` : ""}
              <button class="homework-delete-btn" data-hw-id="${hw.id}" data-hw-title="${escapeHtml(hw.title)}" title="Delete homework">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>
            </div>
          </div>
          ${checklistHtml}
        </div>`;
    })
    .join("");

  // Click on homework summary to expand/collapse
  homeworkList.querySelectorAll(".homework-summary").forEach((summary) => {
    summary.addEventListener("click", (e) => {
      // Don't toggle if clicking a button
      if (e.target.closest(".homework-actions") || e.target.closest("button")) return;
      const item = summary.closest(".homework-item");
      const hwId = item.dataset.hwId;
      expandedHomeworkId = expandedHomeworkId === hwId ? null : hwId;
      renderHomework(allHomework);
    });
  });

  // Complete homework
  homeworkList.querySelectorAll(".homework-complete-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const hwId = btn.dataset.hwId;
      try {
        await updateDoc(doc(db, "homework", hwId), { status: "completed" });
        showToast("Homework marked as completed! ✅", "success");
      } catch (error) {
        console.error("Error completing homework:", error);
        showToast("Failed to update homework.", "error");
      }
    });
  });

  // Delete homework
  homeworkList.querySelectorAll(".homework-delete-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const hwId = btn.dataset.hwId;
      const hwTitle = btn.dataset.hwTitle;
      if (!confirm(`Delete homework "${hwTitle}"?`)) return;
      try {
        await deleteDoc(doc(db, "homework", hwId));
        // Also clean up completion records for this homework
        const compRef = collection(db, "homeworkCompletion");
        const compQ = query(compRef, where("homeworkId", "==", hwId));
        const compSnap = await getDocs(compQ);
        const compBatch = writeBatch(db);
        compSnap.forEach((d) => compBatch.delete(doc(db, "homeworkCompletion", d.id)));
        if (compSnap.size > 0) await compBatch.commit();
        showToast(`Deleted "${hwTitle}".`, "info");
      } catch (error) {
        console.error("Error deleting homework:", error);
        showToast("Failed to delete homework.", "error");
      }
    });
  });

  // Checkbox toggles
  homeworkList.querySelectorAll(".checklist-student input[type='checkbox']").forEach((cb) => {
    cb.addEventListener("change", async (e) => {
      e.stopPropagation();
      const label = cb.closest(".checklist-student");
      const hwId = label.dataset.hwId;
      const studentId = label.dataset.studentId;
      await toggleHomeworkCompletion(hwId, studentId, cb.checked);
    });
  });
}

/* ========================================
   ADD HOMEWORK
   ======================================== */
addHomeworkBtn.addEventListener("click", async () => {
  const title = hwTitleInput.value.trim();
  const dueDate = hwDueDateInput.value;
  const description = hwDescInput.value.trim();

  if (!title) { showToast("Please enter a homework title.", "error"); return; }
  if (!dueDate) { showToast("Please select a due date.", "error"); return; }
  if (!currentClassId) return;

  addHomeworkBtn.disabled = true;
  addHomeworkBtn.textContent = "Adding...";

  try {
    await addDoc(collection(db, "homework"), {
      classId: currentClassId,
      title,
      description,
      dueDate,
      status: "pending",
      teacherEmail: currentUser.email,
      createdAt: serverTimestamp()
    });
    showToast(`Homework "${title}" added! ✅`, "success");
    hwTitleInput.value = "";
    hwDueDateInput.value = "";
    hwDescInput.value = "";
  } catch (error) {
    console.error("Error adding homework:", error);
    showToast("Failed to add homework.", "error");
  }

  addHomeworkBtn.disabled = false;
  addHomeworkBtn.textContent = "Add Homework";
});

/* ========================================
   HOMEWORK — IMPORT (EXCEL / CSV)
   ======================================== */
hwUploadArea.addEventListener("click", () => hwFileInput.click());
hwUploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  hwUploadArea.classList.add("drag-over");
});
hwUploadArea.addEventListener("dragleave", () => {
  hwUploadArea.classList.remove("drag-over");
});
hwUploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  hwUploadArea.classList.remove("drag-over");
  if (e.dataTransfer.files.length > 0) {
    handleHomeworkFile(e.dataTransfer.files[0]);
  }
});
hwFileInput.addEventListener("change", () => {
  if (hwFileInput.files.length > 0) {
    handleHomeworkFile(hwFileInput.files[0]);
    hwFileInput.value = "";
  }
});

function handleHomeworkFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["xlsx", "xls", "csv"].includes(ext)) {
    showToast("Unsupported file format. Use .xlsx, .xls, or .csv", "error");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (json.length === 0) {
        showToast("No data found in file.", "error");
        return;
      }

      const headers = Object.keys(json[0]);
      const titleKey = headers.find((h) => h.toLowerCase().trim() === "title");
      const dueDateKey = headers.find((h) => h.toLowerCase().trim() === "due date" || h.toLowerCase().trim() === "duedate" || h.toLowerCase().trim() === "due");
      const descKey = headers.find((h) => h.toLowerCase().trim() === "description" || h.toLowerCase().trim() === "desc");

      if (!titleKey) {
        showToast("File must have a 'Title' column.", "error");
        return;
      }

      parsedHomeworkImportData = [];
      const errors = [];

      json.forEach((row, i) => {
        const rawTitle = String(row[titleKey]).trim();
        const rawDueDate = dueDateKey ? String(row[dueDateKey]).trim() : "";
        const rawDesc = descKey ? String(row[descKey]).trim() : "";

        if (!rawTitle) {
          errors.push(`Row ${i + 2}: missing title`);
          return;
        }
        parsedHomeworkImportData.push({ title: rawTitle, dueDate: rawDueDate, description: rawDesc });
      });

      if (parsedHomeworkImportData.length === 0) {
        showToast("No valid rows found to import.", "error");
        return;
      }

      hwPreviewBody.innerHTML = parsedHomeworkImportData
        .map((hw, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(hw.title)}</td><td>${escapeHtml(hw.dueDate)}</td><td>${escapeHtml(hw.description)}</td></tr>`)
        .join("");
      hwPreviewCount.textContent = `${parsedHomeworkImportData.length} homework${parsedHomeworkImportData.length > 1 ? "s" : ""}`;
      hwUploadPreview.classList.add("visible");

      if (errors.length > 0) {
        showToast(`${parsedHomeworkImportData.length} valid rows. ${errors.length} skipped.`, "info");
        console.warn("Homework import errors:", errors);
      }
    } catch (error) {
      console.error("Error parsing homework file:", error);
      showToast("Failed to parse file. Ensure it's a valid Excel/CSV file.", "error");
    }
  };
  reader.readAsArrayBuffer(file);
}

hwImportBtn.addEventListener("click", async () => {
  if (parsedHomeworkImportData.length === 0 || !currentClassId) return;

  hwImportBtn.disabled = true;
  hwImportBtn.textContent = `Importing ${parsedHomeworkImportData.length}...`;

  try {
    const batch = writeBatch(db);
    for (const hw of parsedHomeworkImportData) {
      const ref = doc(collection(db, "homework"));
      batch.set(ref, {
        classId: currentClassId,
        title: hw.title,
        description: hw.description || "",
        dueDate: hw.dueDate || "",
        status: "pending",
        teacherEmail: currentUser.email,
        createdAt: serverTimestamp()
      });
    }
    await batch.commit();

    showToast(`Imported ${parsedHomeworkImportData.length} homework assignments! ✅`, "success");
    hwUploadPreview.classList.remove("visible");
    parsedHomeworkImportData = [];
  } catch (error) {
    console.error("Error importing homework:", error);
    showToast("Failed to import homework.", "error");
  }

  hwImportBtn.disabled = false;
  hwImportBtn.textContent = "Import All";
});

hwCancelPreviewBtn.addEventListener("click", () => {
  hwUploadPreview.classList.remove("visible");
  parsedHomeworkImportData = [];
});

/* ========================================
   HOMEWORK — EXPORT AS EXCEL
   ======================================== */
exportHomeworkBtn.addEventListener("click", () => {
  if (allHomework.length === 0) {
    showToast("No homework to export.", "info");
    return;
  }

  try {
    const data = allHomework.map((hw) => ({
      Title: hw.title,
      "Due Date": hw.dueDate || "",
      Description: hw.description || "",
      Status: hw.status || "pending"
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Homework");

    // Generate filename
    const classSlug = (currentClassName || "class").replace(/[^a-zA-Z0-9]/g, "_").toLowerCase().replace(/_+/g, "_").replace(/^_|_$/g, "") || "class";
    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `${classSlug}_homework_${dateStr}.xlsx`;

    XLSX.writeFile(wb, filename);
    showToast(`Exported ${allHomework.length} homework assignments! 📥`, "success");
  } catch (error) {
    console.error("Error exporting homework:", error);
    showToast("Failed to export homework.", "error");
  }
});

/* ========================================
   HOMEWORK — DELETE ALL
   ======================================== */
deleteAllHomeworkBtn.addEventListener("click", async () => {
  if (allHomework.length === 0) {
    showToast("No homework to delete.", "info");
    return;
  }

  if (!confirm(`Delete ALL ${allHomework.length} homework assignment${allHomework.length > 1 ? "s" : ""} for "${currentClassName}"? This will also remove all completion records. This cannot be undone.`)) return;

  deleteAllHomeworkBtn.disabled = true;
  deleteAllHomeworkBtn.textContent = `Deleting ${allHomework.length}...`;

  try {
    const batch = writeBatch(db);

    // Delete all homework for this class
    const hwRef = collection(db, "homework");
    const hwQ = query(hwRef, where("classId", "==", currentClassId));
    const hwSnap = await getDocs(hwQ);
    hwSnap.forEach((d) => batch.delete(doc(db, "homework", d.id)));

    // Delete all completion records for this class
    const compRef = collection(db, "homeworkCompletion");
    const compQ = query(compRef, where("classId", "==", currentClassId));
    const compSnap = await getDocs(compQ);
    compSnap.forEach((d) => batch.delete(doc(db, "homeworkCompletion", d.id)));

    await batch.commit();

    showToast(`Deleted all ${allHomework.length} homework assignments.`, "info");
    expandedHomeworkId = null;
  } catch (error) {
    console.error("Error deleting all homework:", error);
    showToast("Failed to delete homework.", "error");
  }

  deleteAllHomeworkBtn.disabled = false;
  deleteAllHomeworkBtn.textContent = "Delete All";
});

/* ========================================
   STUDENTS — REAL-TIME LISTENER
   ======================================== */
function setupClassStudentsListener(classId) {
  if (unsubscribeClassStudents) unsubscribeClassStudents();

  const stuRef = collection(db, "students");
  const q = query(stuRef, where("classId", "==", classId));

  unsubscribeClassStudents = onSnapshot(
    q,
    (snapshot) => {
      allStudents = [];
      snapshot.forEach((d) => allStudents.push({ id: d.id, ...d.data() }));
      // Sort by name client-side (avoids needing a composite index)
      allStudents.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      renderClassStudents(allStudents);
      updateEmailRecipientCount();
    },
    (error) => {
      console.error("Students listener error:", error);
      showToast("Failed to load students.", "error");
    }
  );
}

function renderClassStudents(students) {
  classStudentCount.textContent = students.length;

  if (students.length === 0) {
    classStudentBody.innerHTML = `<tr><td colspan="4" class="student-table-empty">No students enrolled yet.</td></tr>`;
    return;
  }

  classStudentBody.innerHTML = students
    .map(
      (s) => `
      <tr data-student-id="${s.id}" data-parent-name="${escapeHtml(s.parentName || "")}" data-parent-email="${escapeHtml(s.parentEmail || "")}">
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td class="editable-cell parent-name-cell">${s.parentName ? escapeHtml(s.parentName) : '<span style="color:var(--color-text-tertiary);">—</span>'}</td>
        <td class="editable-cell parent-email-cell">${s.parentEmail ? escapeHtml(s.parentEmail) : '<span style="color:var(--color-text-tertiary);">—</span>'}</td>
        <td style="width:70px;">
          <button class="btn-icon edit-student-btn" data-student-id="${s.id}" title="Edit parent info">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="delete-btn" data-student-id="${s.id}" data-student-name="${escapeHtml(s.name)}" title="Remove ${escapeHtml(s.name)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </td>
      </tr>`
    )
    .join("");

  classStudentBody.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.studentId;
      const name = btn.dataset.studentName;
      if (confirm(`Remove ${name} from this class?`)) {
        try {
          await deleteDoc(doc(db, "students", id));
          showToast(`Removed ${name}.`, "info");
        } catch (error) {
          console.error("Error deleting student:", error);
          showToast("Failed to remove student.", "error");
        }
      }
    });
  });
}

// Inline edit for class student parent info — using event delegation on classStudentBody
classStudentBody.addEventListener("click", async (e) => {
  const editBtn = e.target.closest(".edit-student-btn");
  if (!editBtn) return;
  
  const row = editBtn.closest("tr");
  if (!row) return;
  
  const studentId = row.dataset.studentId;
  const nameCell = row.querySelector(".parent-name-cell");
  const emailCell = row.querySelector(".parent-email-cell");
  if (!nameCell || !emailCell) return;
  
  // Get current values from data attributes
  const currentName = row.dataset.parentName || "";
  const currentEmail = row.dataset.parentEmail || "";
  
  // Replace cells with input fields
  nameCell.innerHTML = `<input type="text" class="form-input form-input-inline" value="${escapeHtml(currentName)}" placeholder="Parent name">`;
  emailCell.innerHTML = `<input type="email" class="form-input form-input-inline" value="${escapeHtml(currentEmail)}" placeholder="Parent email">`;
  
  // Replace actions with save/cancel
  const actionsCell = editBtn.closest("td");
  const saveBtn = document.createElement("button");
  saveBtn.className = "btn btn-small btn-primary save-student-btn";
  saveBtn.textContent = "Save";
  saveBtn.dataset.studentId = studentId;
  
  const cancelBtn = document.createElement("button");
  cancelBtn.className = "btn btn-small btn-outline cancel-student-edit-btn";
  cancelBtn.textContent = "Cancel";
  cancelBtn.style.marginLeft = "6px";
  
  actionsCell.innerHTML = "";
  actionsCell.appendChild(saveBtn);
  actionsCell.appendChild(cancelBtn);
});

// Save edited student
classStudentBody.addEventListener("click", async (e) => {
  const saveBtn = e.target.closest(".save-student-btn");
  if (!saveBtn) return;
  
  const row = saveBtn.closest("tr");
  if (!row) return;
  
  const studentId = saveBtn.dataset.studentId;
  const nameInput = row.querySelector(".parent-name-cell input");
  const emailInput = row.querySelector(".parent-email-cell input");
  
  const newName = nameInput ? nameInput.value.trim() : "";
  const newEmail = emailInput ? emailInput.value.trim() : "";
  
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";
  
  try {
    await updateDoc(doc(db, "students", studentId), {
      parentName: newName,
      parentEmail: newEmail
    });
    showToast("Parent info updated! ✅", "success");
  } catch (error) {
    console.error("Error updating student:", error);
    showToast("Failed to update parent info.", "error");
  }
  
  // Re-render will happen via the Firestore onSnapshot listener
});

// Cancel edit
classStudentBody.addEventListener("click", (e) => {
  const cancelBtn = e.target.closest(".cancel-student-edit-btn");
  if (!cancelBtn) return;
  
  const row = cancelBtn.closest("tr");
  if (!row) return;
  
  // Just re-render will revert via onSnapshot
  // But trigger a quick revert by reloading from current students
  renderClassStudents(allStudents);
});

/* ========================================
   ADD SINGLE STUDENT
   ======================================== */
addStudentBtn.addEventListener("click", async () => {
  const name = studentNameInput.value.trim();
  const parentName = parentNameInput.value.trim();
  const parentEmail = parentEmailInput.value.trim();

  if (!name) { showToast("Please enter the student's name.", "error"); return; }
  if (!currentClassId) return;

  addStudentBtn.disabled = true;
  addStudentBtn.textContent = "Adding...";

  try {
    await addDoc(collection(db, "students"), {
      classId: currentClassId,
      name,
      parentName: parentName || "",
      parentEmail: parentEmail || "",
      createdAt: serverTimestamp()
    });
    showToast(`Added ${name}! ✅`, "success");
    studentNameInput.value = "";
    parentNameInput.value = "";
    parentEmailInput.value = "";
  } catch (error) {
    console.error("Error adding student:", error);
    showToast("Failed to add student.", "error");
  }

  addStudentBtn.disabled = false;
  addStudentBtn.textContent = "Add";
});

/* ========================================
   BULK ADD STUDENTS
   ======================================== */
addStudentsBulkBtn.addEventListener("click", async () => {
  const rawNames = studentBulkInput.value;
  const rawEmails = parentEmailBulkInput.value;

  const names = rawNames.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  if (names.length === 0) { showToast("Please enter at least one student name.", "error"); return; }
  if (!currentClassId) return;

  // Parse emails — one per line, matching names
  const emails = rawEmails.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

  addStudentsBulkBtn.disabled = true;
  addStudentsBulkBtn.textContent = `Adding ${names.length}...`;

  try {
    const batch = writeBatch(db);
    names.forEach((name, i) => {
      const ref = doc(collection(db, "students"));
      batch.set(ref, {
        classId: currentClassId,
        name,
        parentName: "",
        parentEmail: emails[i] || "",
        createdAt: serverTimestamp()
      });
    });
    await batch.commit();

    showToast(`Added ${names.length} students! ✅`, "success");
    studentBulkInput.value = "";
    parentEmailBulkInput.value = "";
  } catch (error) {
    console.error("Error adding students (bulk):", error);
    showToast("Failed to add students.", "error");
  }

  addStudentsBulkBtn.disabled = false;
  addStudentsBulkBtn.textContent = "Add All";
});

/* ========================================
   EXCEL / CSV IMPORT
   ======================================== */
uploadArea.addEventListener("click", () => fileInput.click());

uploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadArea.classList.add("drag-over");
});
uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("drag-over");
});
uploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadArea.classList.remove("drag-over");
  if (e.dataTransfer.files.length > 0) {
    handleFile(e.dataTransfer.files[0]);
  }
});

fileInput.addEventListener("change", () => {
  if (fileInput.files.length > 0) {
    handleFile(fileInput.files[0]);
    fileInput.value = "";
  }
});

function handleFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["xlsx", "xls", "csv"].includes(ext)) {
    showToast("Unsupported file format. Use .xlsx, .xls, or .csv", "error");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (json.length === 0) {
        showToast("No data found in file.", "error");
        return;
      }

      const headers = Object.keys(json[0]);
      const nameKey = headers.find((h) => h.toLowerCase().trim() === "name");
      const parentNameKey = headers.find((h) => h.toLowerCase().trim() === "parent name" || h.toLowerCase().trim() === "parentname" || h.toLowerCase().trim() === "parent");
      const parentEmailKey = headers.find((h) => h.toLowerCase().trim() === "parent email" || h.toLowerCase().trim() === "parentemail" || h.toLowerCase().trim() === "email");

      if (!nameKey) {
        showToast("File must have a 'Name' column.", "error");
        return;
      }

      parsedImportData = [];
      const errors = [];

      json.forEach((row, i) => {
        const rawName = String(row[nameKey]).trim();
        const rawParentName = parentNameKey ? String(row[parentNameKey]).trim() : "";
        const rawParentEmail = parentEmailKey ? String(row[parentEmailKey]).trim() : "";

        if (!rawName) {
          errors.push(`Row ${i + 2}: missing name`);
          return;
        }
        parsedImportData.push({ name: rawName, parentName: rawParentName, parentEmail: rawParentEmail });
      });

      if (parsedImportData.length === 0) {
        showToast("No valid rows found to import.", "error");
        return;
      }

      previewBody.innerHTML = parsedImportData
        .map((s, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.parentName)}</td><td>${escapeHtml(s.parentEmail)}</td></tr>`)
        .join("");
      previewCount.textContent = `${parsedImportData.length} student${parsedImportData.length > 1 ? "s" : ""}`;
      uploadPreview.classList.add("visible");

      if (errors.length > 0) {
        showToast(`${parsedImportData.length} valid rows. ${errors.length} skipped.`, "info");
        console.warn("Import errors:", errors);
      }
    } catch (error) {
      console.error("Error parsing file:", error);
      showToast("Failed to parse file. Ensure it's a valid Excel/CSV file.", "error");
    }
  };
  reader.readAsArrayBuffer(file);
}

importBtn.addEventListener("click", async () => {
  if (parsedImportData.length === 0 || !currentClassId) return;

  importBtn.disabled = true;
  importBtn.textContent = `Importing ${parsedImportData.length}...`;

  try {
    const batch = writeBatch(db);
    for (const student of parsedImportData) {
      const ref = doc(collection(db, "students"));
      batch.set(ref, {
        classId: currentClassId,
        name: student.name,
        parentName: student.parentName || "",
        parentEmail: student.parentEmail || "",
        createdAt: serverTimestamp()
      });
    }
    await batch.commit();

    showToast(`Imported ${parsedImportData.length} students! ✅`, "success");
    uploadPreview.classList.remove("visible");
    parsedImportData = [];
  } catch (error) {
    console.error("Error importing students:", error);
    showToast("Failed to import students.", "error");
  }

  importBtn.disabled = false;
  importBtn.textContent = "Import All";
});

cancelPreviewBtn.addEventListener("click", () => {
  uploadPreview.classList.remove("visible");
  parsedImportData = [];
});

function updateHomeworkEmailSelect(homework) {
  emailHomeworkSelect.innerHTML = `
    <option value="">— Select homework —</option>
    ${homework
      .map((hw) => `<option value="${hw.id}">${escapeHtml(hw.title)} ${hw.dueDate ? "(Due: " + hw.dueDate + ")" : ""}</option>`)
      .join("")}
  `;

  updateEmailPreview();
}

/* ========================================
   EMAIL — STUDENT SELECTION
   ======================================== */
function renderEmailStudentSelection(hwId) {
  if (allStudents.length === 0) {
    emailStudentSelection.style.display = "none";
    return;
  }

  emailStudentSelection.style.display = "block";
  const hw = hwId ? allHomework.find((h) => h.id === hwId) : null;

  let html = "";
  allStudents.forEach((student) => {
    const hasEmail = student.parentEmail && student.parentEmail.trim().length > 0;      const completed = hwId ? allCompletions.has(`${hwId}_${student.id}`) : false;
      const selected = emailSelectedStudents.has(student.id);
      const statusText = !hasEmail ? "No email" : completed ? "Done" : "Not done";
      const statusClass = !hasEmail ? "status-no-email" : completed ? "status-done" : "status-not-done";

    html += `
      <label class="email-student-item" data-student-id="${student.id}">
        <input type="checkbox" ${selected ? "checked" : ""} ${!hasEmail ? "disabled" : ""}>
        <span class="student-name">${escapeHtml(student.name)}</span>
        <span class="student-email-label">${escapeHtml(student.parentEmail || "No email")}</span>
        <span class="student-status-badge ${statusClass}">${statusText}</span>
      </label>`;
  });

  emailStudentList.innerHTML = html;

  // Checkbox change handlers
  emailStudentList.querySelectorAll("input[type='checkbox']:not([disabled])").forEach((cb) => {
    cb.addEventListener("change", () => {
      const label = cb.closest(".email-student-item");
      const studentId = label.dataset.studentId;
      if (cb.checked) {
        emailSelectedStudents.add(studentId);
      } else {
        emailSelectedStudents.delete(studentId);
      }
      updateEmailPreview();
    });
  });

  updateEmailPreview();
}

// Select All button
emailSelectAllBtn.addEventListener("click", () => {
  allStudents.forEach((s) => {
    if (s.parentEmail && s.parentEmail.trim().length > 0) {
      emailSelectedStudents.add(s.id);
    }
  });
  renderEmailStudentSelection(emailHomeworkSelect.value);
});

// Incomplete Only button
emailSelectIncompleteBtn.addEventListener("click", () => {
  const hwId = emailHomeworkSelect.value;
  if (!hwId) return;
  allStudents.forEach((s) => {
    const completed = allCompletions.has(`${hwId}_${s.id}`);
    const hasEmail = s.parentEmail && s.parentEmail.trim().length > 0;
    if (!completed && hasEmail) {
      emailSelectedStudents.add(s.id);
    } else {
      emailSelectedStudents.delete(s.id);
    }
  });
  renderEmailStudentSelection(hwId);
});

/* ========================================
   EMAIL — PREVIEW & SEND
   ======================================== */
function updateEmailRecipientCount() {
  const withEmail = allStudents.filter((s) => s.parentEmail && s.parentEmail.trim().length > 0);
  emailRecipientCount.textContent = `${withEmail.length} parent${withEmail.length !== 1 ? "s" : ""} with email on file`;
}

// Update preview on any input change
emailHomeworkSelect.addEventListener("change", () => {
  const hwId = emailHomeworkSelect.value;
  
  // Auto-select incomplete students when a new homework is chosen
  if (hwId) {
    emailSelectedStudents.clear();
    allStudents.forEach((s) => {
      const completed = allCompletions.has(`${hwId}_${s.id}`);
      const hasEmail = s.parentEmail && s.parentEmail.trim().length > 0;
      if (!completed && hasEmail) {
        emailSelectedStudents.add(s.id);
      }
    });
  } else {
    emailSelectedStudents.clear();
  }
  
  renderEmailStudentSelection(hwId);
  updateEmailPreview();
});

emailSubjectInput.addEventListener("input", updateEmailPreview);
emailBodyInput.addEventListener("input", updateEmailPreview);

function updateEmailPreview() {
  const hwId = emailHomeworkSelect.value;
  const subject = emailSubjectInput.value.trim();
  const body = emailBodyInput.value.trim();

  // Get selected students with emails
  const selectedWithEmail = allStudents.filter(
    (s) => emailSelectedStudents.has(s.id) && s.parentEmail && s.parentEmail.trim().length > 0
  );

  previewRecipients.textContent = `${selectedWithEmail.length} parent${selectedWithEmail.length !== 1 ? "s" : ""}`;
  previewSubject.textContent = subject || "—";
  previewMessage.textContent = body || "Your message will appear here...";

  sendEmailBtn.disabled = !(subject && body && selectedWithEmail.length > 0);

  // Auto-generate subject if homework is selected and subject is empty
  if (hwId && !subject) {
    const hw = allHomework.find((h) => h.id === hwId);
    if (hw) {
      const suggested = `Homework Update: ${hw.title}`;
      emailSubjectInput.value = suggested;
      previewSubject.textContent = suggested;
    }
  }

  // Auto-generate body if homework is selected and body is empty
  if (hwId && !body) {
    const hw = allHomework.find((h) => h.id === hwId);
    if (hw) {
      const dueDateStr = hw.dueDate
        ? new Date(hw.dueDate + "T00:00:00").toLocaleDateString("en-US", {
            weekday: "long", month: "long", day: "numeric"
          })
        : "TBD";
      const suggested = `Dear Parents,

I hope this message finds you well. I am writing to inform you about an upcoming homework assignment for ${currentClassName}:

📝 ${hw.title}
📅 Due: ${dueDateStr}

${hw.description ? `Description: ${hw.description}

` : ""}Please encourage your child to complete this assignment on time. If you have any questions or concerns, please don't hesitate to reach out.

Best regards,
${currentUser?.displayName || "Your Teacher"}
${currentUser?.email || ""}`;
      emailBodyInput.value = suggested;
      previewMessage.textContent = suggested;
    }
  }

  // Re-check disabled after auto-fill
  const newSubject = emailSubjectInput.value.trim();
  const newBody = emailBodyInput.value.trim();
  const newSelected = allStudents.filter(
    (s) => emailSelectedStudents.has(s.id) && s.parentEmail && s.parentEmail.trim().length > 0
  );
  sendEmailBtn.disabled = !(newSubject && newBody && newSelected.length > 0);
}

/* ========================================
   SEND EMAIL VIA GMAIL API
   ======================================== */
/* ========================================
   EMAIL QUICK TEMPLATES
   ======================================== */
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".email-template-btn");
  if (!btn) return;
  
  const key = btn.dataset.template;
  const teacherName = currentUser?.displayName || "Your Teacher";
  const className = currentClassName || "our class";
  const classNameTitle = currentClassName || "Class";
  
  // Get selected homework details if any
  const hwId = emailHomeworkSelect.value;
  const selectedHw = hwId ? allHomework.find((h) => h.id === hwId) : null;
  let hwDetails = "";
  if (selectedHw) {
    const dueStr = selectedHw.dueDate
      ? new Date(selectedHw.dueDate + "T00:00:00").toLocaleDateString("en-US", {
          weekday: "long", month: "long", day: "numeric"
        })
      : "TBD";
    hwDetails = `\n\n📝 Homework: ${selectedHw.title}\n📅 Due: ${dueStr}`;
    if (selectedHw.description) {
      hwDetails += `\n📄 ${selectedHw.description}`;
    }
  }
  
  let subject, body;
  
  switch (key) {
    case "general":
      subject = `General Update - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nI hope this message finds you well. I wanted to share a quick update about our class.\n\n${currentClassName ? `In ${currentClassName}, we have been working hard and making great progress. ` : ""}${hwDetails ? `Here are the latest homework details:${hwDetails}\n\n` : ""}Please feel free to reach out if you have any questions or concerns.\n\nBest regards,\n${teacherName}`;
      break;
    case "meeting":
      subject = `Parent-Teacher Meeting Request - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nI hope this message finds you well. I would like to schedule a parent-teacher meeting to discuss your child's progress in ${className}.${hwDetails ? ` We can also go over the latest homework:${hwDetails}` : ""}\n\nPlease let me know some convenient times, and I will do my best to accommodate. The meeting can be in person or via video call.\n\nLooking forward to speaking with you.\n\nBest regards,\n${teacherName}`;
      break;
    case "reminder":
      subject = `Reminder - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nThis is a friendly reminder about ${currentClassName ? `our ${currentClassName} class` : "upcoming class activities"}.${hwDetails ? ` Please take note of the following:${hwDetails}` : ""}\n\nPlease ensure your child comes prepared with the necessary materials. If you have any questions, please don't hesitate to reach out.\n\nThank you for your continued support.\n\nBest regards,\n${teacherName}`;
      break;
    case "praise":
      subject = `Great News - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nI am delighted to share some positive news about your child's progress in ${className}.\n\nYour child has been doing an excellent job and I wanted to let you know how proud I am of their efforts. Keep up the great work!\n\nBest regards,\n${teacherName}`;
      break;
    case "hwreminder":
      subject = `Homework Reminder - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nThis is a friendly reminder that your child has a homework assignment due soon for ${className}.${hwDetails}${!hwDetails ? `\n\nPlease check the homework section in the portal for more details.` : ""}\n\nPlease encourage your child to complete and submit the assignment on time. If there are any difficulties or questions, please don't hesitate to reach out.\n\nThank you for your support.\n\nBest regards,\n${teacherName}`;
      break;
    case "failing":
      subject = `Missing Homework Submission - ${classNameTitle}`;
      body = `Dear Parent of {{name}},\n\nI am writing to inform you that your child has not submitted the following homework assignment for ${className}:${hwDetails}${!hwDetails ? `\n\nPlease check the homework section in the portal for more details.` : ""}\n\nIt is important that all assignments are completed on time to ensure your child keeps up with the class. Please speak with your child about this and encourage them to submit the missing work as soon as possible.\n\nIf you have any questions or need support, please feel free to contact me.\n\nBest regards,\n${teacherName}`;
      break;
    default:
      return;
  }
  
  emailSubjectInput.value = subject;
  emailBodyInput.value = body;
  
  // Trigger input events for preview update (also triggers updateEmailPreview)
  emailSubjectInput.dispatchEvent(new Event("input", { bubbles: true }));
  emailBodyInput.dispatchEvent(new Event("input", { bubbles: true }));
});

/* ========================================
   INSERT PLACEHOLDER HELPERS
   ======================================== */
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".insert-placeholder-btn") || e.target.closest(".admin-insert-ph-btn");
  if (!btn) return;
  const targetId = btn.dataset.target;
  const input = document.getElementById(targetId);
  if (!input) return;
  
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const text = input.value;
  const before = text.substring(0, start);
  const after = text.substring(end);
  input.value = before + "{{" + "name}}" + after;
  
  // Move cursor to after the inserted placeholder
  const newPos = start + 7; // length of "{{name}}"
  input.selectionStart = newPos;
  input.selectionEnd = newPos;
  input.focus();
  
  // Trigger input event for preview update
  input.dispatchEvent(new Event("input", { bubbles: true }));
});

/* ========================================
   SEND EMAIL VIA GMAIL API
   ======================================== */
sendEmailBtn.addEventListener("click", async () => {
  const hwId = emailHomeworkSelect.value;
  const subject = emailSubjectInput.value.trim();
  const body = emailBodyInput.value.trim();

  if (!subject || !body) return;

  const parentsToEmail = allStudents.filter(
    (s) => emailSelectedStudents.has(s.id) && s.parentEmail && s.parentEmail.trim().length > 0
  );
  if (parentsToEmail.length === 0) { showToast("No parents selected or have email addresses on file.", "error"); return; }

  if (!confirm(`Send this email to ${parentsToEmail.length} parent${parentsToEmail.length !== 1 ? "s" : ""}?`)) return;

  sendEmailBtn.disabled = true;
  sendEmailBtn.textContent = `Sending to ${parentsToEmail.length}...`;

  // Get fresh Gmail access token
  const token = await getGmailAccessToken();
  if (!token) {
    showToast("Failed to get Gmail access. Please sign in again.", "error");
    sendEmailBtn.disabled = false;
    sendEmailBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>
      </svg>
      Send to Selected Parents`;
    return;
  }

  let sentCount = 0;
  let failCount = 0;

  // Send emails concurrently to all parents
  const results = await Promise.allSettled(
    parentsToEmail.map(async (parent) => {
      // Use the student's name for {{name}} replacement
      const studentName = parent.name || "";
      
      // Replace {{name}} placeholders with the actual student name
      const personalizedSubject = subject.replace(/\{\{name\}\}/gi, studentName);
      const personalizedBody = body.replace(/\{\{name\}\}/gi, studentName);
      
      // Ensure body uses CRLF line endings as required by RFC 2822
      const bodyWithCRLF = personalizedBody.replace(/\r?\n/g, "\r\n");
      const emailContent = [
        `From: ${currentUser?.displayName || currentUser.email} <${currentUser.email}>`,
        `To: ${parent.parentEmail}`,
        `Subject: ${personalizedSubject}`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "",
        bodyWithCRLF
      ].join("\r\n");

      // Base64url encode the email content
      const encoded = btoa(unescape(encodeURIComponent(emailContent)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ raw: encoded })
      });

      if (!response.ok) {
        throw new Error(`Gmail API responded with ${response.status}`);
      }
    })
  );

  sentCount = results.filter((r) => r.status === "fulfilled").length;
  failCount = results.filter((r) => r.status === "rejected").length;
  results.filter((r) => r.status === "rejected").forEach((r) => {
    console.error("Email send failed:", r.reason);
  });

  // Log to Firestore
  try {
    const hw = hwId ? allHomework.find((h) => h.id === hwId) : null;
    await addDoc(collection(db, "emailLog"), {
      classId: currentClassId,
      className: currentClassName,
      homeworkId: hwId || "",
      homeworkTitle: hw?.title || "",
      subject,
      body,
      recipientCount: sentCount,
      failCount,
      sentAt: serverTimestamp(),
      teacherEmail: currentUser.email
    });
  } catch (logError) {
    console.error("Error logging email:", logError);
  }

  if (sentCount > 0) {
    showToast(`Sent ${sentCount} email${sentCount > 1 ? "s" : ""}! ✅`, "success");
  }
  if (failCount > 0) {
    showToast(`${failCount} email${failCount > 1 ? "s" : ""} failed to send.`, "error");
  }

  sendEmailBtn.disabled = false;
  sendEmailBtn.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>
    </svg>
    Send to Selected Parents`;
});

/* ========================================
   PROGRESS MATRIX
   ======================================== */
function renderProgressMatrix() {
  if (allHomework.length === 0 || allStudents.length === 0) {
    progressMatrix.style.display = "none";
    progressEmpty.style.display = "flex";
    progressCount.textContent = "0%";
    return;
  }

  progressEmpty.style.display = "none";
  progressMatrix.style.display = "block";

  // Calculate overall completion percentage
  const totalCells = allHomework.length * allStudents.length;
  let completedCells = 0;
  allHomework.forEach((hw) => {
    allStudents.forEach((s) => {
      if (allCompletions.has(`${hw.id}_${s.id}`)) completedCells++;
    });
  });
  const overallPct = totalCells > 0 ? Math.round((completedCells / totalCells) * 100) : 0;
  progressCount.textContent = `${overallPct}%`;

  // Build the table
  let html = `<table class="progress-table">
    <thead>
      <tr>
        <th>Student</th>
        ${allHomework
          .map((hw) => {
            // Count completed for this homework
            const hwDone = allStudents.filter((s) => allCompletions.has(`${hw.id}_${s.id}`)).length;
            return `<th>${escapeHtml(hw.title.length > 12 ? hw.title.slice(0, 12) + "…" : hw.title)}<br><span style="font-weight:400;font-size:0.65rem;text-transform:none;">${hwDone}/${allStudents.length}</span></th>`;
          })
          .join("")}
        <th style="font-size:0.7rem;">%</th>
      </tr>
    </thead>
    <tbody>`;

  // Rows: students
  allStudents.forEach((student) => {
    let studentDone = 0;
    html += `<tr>
      <td>${escapeHtml(student.name)}</td>`;

    allHomework.forEach((hw) => {
      const done = allCompletions.has(`${hw.id}_${student.id}`);
      if (done) studentDone++;
      html += `<td>
        <div class="progress-cell ${done ? "done" : "pending"}" data-hw-id="${hw.id}" data-student-id="${student.id}" title="${done ? "Completed" : "Not completed"}: ${escapeHtml(hw.title)}">
          ${done ? "✅" : "➕"}
        </div>
      </td>`;
    });

    const studentPct = allHomework.length > 0 ? Math.round((studentDone / allHomework.length) * 100) : 0;
    const pctClass = studentPct >= 80 ? "high" : studentPct >= 50 ? "mid" : "low";
    html += `<td><span class="progress-pct ${pctClass}">${studentPct}%</span></td>`;
    html += `</tr>`;
  });

  // Summary row
  html += `<tr class="progress-summary-row">
    <td><strong>Completed</strong></td>`;
  allHomework.forEach((hw) => {
    const hwDone = allStudents.filter((s) => allCompletions.has(`${hw.id}_${s.id}`)).length;
    const pct = allStudents.length > 0 ? Math.round((hwDone / allStudents.length) * 100) : 0;
    const pctClass = pct >= 80 ? "high" : pct >= 50 ? "mid" : "low";
    html += `<td><span class="progress-pct ${pctClass}">${hwDone}/${allStudents.length}</span></td>`;
  });
  html += `<td><span class="progress-pct ${overallPct >= 80 ? "high" : overallPct >= 50 ? "mid" : "low"}">${overallPct}%</span></td>`;
  html += `</tr>`;

  html += `</tbody></table>`;

  progressMatrix.innerHTML = html;

  // Click handlers on progress cells
  progressMatrix.querySelectorAll(".progress-cell").forEach((cell) => {
    cell.addEventListener("click", async () => {
      const hwId = cell.dataset.hwId;
      const studentId = cell.dataset.studentId;
      const isDone = cell.classList.contains("done");
      await toggleHomeworkCompletion(hwId, studentId, !isDone);
    });
  });
}

/* ========================================
   PROGRESS — EXPORT AS EXCEL
   ======================================== */
exportProgressBtn.addEventListener("click", () => {
  if (allHomework.length === 0 || allStudents.length === 0) {
    showToast("No progress data to export. Add homework and students first.", "info");
    return;
  }

  try {
    const headers = ["Student Name"];
    allHomework.forEach((hw) => {
      headers.push(hw.title);
    });
    headers.push("Completion %");

    const rows = [headers];
    allStudents.forEach((student) => {
      const row = [student.name];
      let studentDone = 0;
      allHomework.forEach((hw) => {
        const done = allCompletions.has(`${hw.id}_${student.id}`);
        if (done) studentDone++;
        row.push(done ? "✓ Completed" : "✗ Not Completed");
      });
      const pct = allHomework.length > 0 ? Math.round((studentDone / allHomework.length) * 100) : 0;
      row.push(`${pct}%`);
      rows.push(row);
    });

    const summaryRow = [`Completed (out of ${allStudents.length} students)`];
    let totalDone = 0;
    const totalCells = allHomework.length * allStudents.length;
    allHomework.forEach((hw) => {
      const hwDone = allStudents.filter((s) => allCompletions.has(`${hw.id}_${s.id}`)).length;
      totalDone += hwDone;
      const pct = allStudents.length > 0 ? Math.round((hwDone / allStudents.length) * 100) : 0;
      summaryRow.push(`${hwDone}/${allStudents.length} (${pct}%)`);
    });
    const overallPct = totalCells > 0 ? Math.round((totalDone / totalCells) * 100) : 0;
    summaryRow.push(`${overallPct}%`);
    rows.push(summaryRow);

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 25 }, ...allHomework.map(() => ({ wch: 18 })), { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Progress");

    const classSlug = (currentClassName || "class").replace(/[^a-zA-Z0-9]/g, "_").toLowerCase().replace(/_+/g, "_").replace(/^_|_$/g, "") || "class";
    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `${classSlug}_progress_${dateStr}.xlsx`;

    XLSX.writeFile(wb, filename);
    showToast(`Exported progress for ${allStudents.length} students across ${allHomework.length} assignments! 📥`, "success");
  } catch (error) {
    console.error("Error exporting progress:", error);
    showToast("Failed to export progress.", "error");
  }
});
/* ========================================
   TEACHERS VIEW
   ======================================== */
teachersToggleBtn.addEventListener("click", () => {
  dashboardView.style.display = "none";
  classDetailView.style.display = "none";
  logView.style.display = "none";
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
  teachersView.style.display = "block";
  // Only admins can add or remove teachers
  teacherAddSection.style.display = isAdmin ? "block" : "none";
  setupTeachersListener();
});

backFromTeachersBtn.addEventListener("click", () => {
  teachersView.style.display = "none";
  dashboardView.style.display = "block";
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
});

function setupTeachersListener() {
  if (unsubscribeTeachers) unsubscribeTeachers();

  const teachersRef = collection(db, "allowedUsers");

  unsubscribeTeachers = onSnapshot(
    teachersRef,
    (snapshot) => {
      const teachers = [];
      snapshot.forEach((d) => teachers.push({ id: d.id, email: d.data().email || "—" }));
      renderTeacherList(teachers);
    },
    (error) => {
      console.error("Teachers listener error:", error);
      showToast("Failed to load teacher list.", "error");
    }
  );
}

function renderTeacherList(teachers) {
  teacherCount.textContent = teachers.length;

  if (teachers.length === 0) {
    teacherTableBody.innerHTML = `<tr><td colspan="${isAdmin ? 2 : 1}" class="student-table-empty">No teachers added yet.</td></tr>`;
    return;
  }

  teacherTableBody.innerHTML = teachers
    .map(
      (t) => `
      <tr>
        <td>${escapeHtml(t.email)}</td>
        ${isAdmin ? `
        <td style="width:60px;">
          <button class="btn-icon delete-teacher-btn" data-teacher-email="${escapeHtml(t.id)}" title="Remove ${escapeHtml(t.email)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </td>` : ""}
      </tr>`
    )
    .join("");

  document.querySelectorAll(".delete-teacher-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!isAdmin) { showToast("Only admins can remove teachers.", "error"); return; }
      const email = btn.dataset.teacherEmail;
      if (email.toLowerCase() === currentUser?.email?.toLowerCase()) {
        showToast("You cannot remove yourself!", "error");
        return;
      }
      if (confirm(`Remove ${email} from authorized teachers?`)) {
        try {
          await deleteDoc(doc(db, "allowedUsers", email));
          showToast(`Removed ${email}.`, "info");
        } catch (error) {
          console.error("Error removing teacher:", error);
          showToast("Failed to remove teacher.", "error");
        }
      }
    });
  });
}

addTeacherBtn.addEventListener("click", async () => {
  if (!isAdmin) { showToast("Only admins can add teachers.", "error"); return; }
  const email = teacherEmailInput.value.trim().toLowerCase();
  if (!email) { showToast("Please enter the teacher's email.", "error"); return; }
  if (!email.includes("@")) { showToast("Please enter a valid email.", "error"); return; }

  addTeacherBtn.disabled = true;
  addTeacherBtn.textContent = "Adding...";

  try {
    const ref = doc(db, "allowedUsers", email);
    await setDoc(ref, { email });
    showToast(`Added ${email}! ✅`, "success");
    teacherEmailInput.value = "";
  } catch (error) {
    console.error("Error adding teacher:", error);
    showToast("Failed to add teacher.", "error");
  }

  addTeacherBtn.disabled = false;
  addTeacherBtn.textContent = "Add Teacher";
});

addTeachersBulkBtn.addEventListener("click", async () => {
  if (!isAdmin) { showToast("Only admins can add teachers.", "error"); return; }
  const raw = teacherBulkInput.value;
  const emails = raw.split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l.includes("@"));

  if (emails.length === 0) { showToast("Please enter at least one valid email.", "error"); return; }

  addTeachersBulkBtn.disabled = true;
  addTeachersBulkBtn.textContent = `Adding ${emails.length}...`;

  try {
    const batch = writeBatch(db);
    for (const email of emails) {
      const ref = doc(db, "allowedUsers", email);
      batch.set(ref, { email });
    }
    await batch.commit();
    showToast(`Added ${emails.length} teacher${emails.length > 1 ? "s" : ""}! ✅`, "success");
    teacherBulkInput.value = "";
  } catch (error) {
    console.error("Error adding teachers (bulk):", error);
    showToast("Failed to add teachers.", "error");
  }

  addTeachersBulkBtn.disabled = false;
  addTeachersBulkBtn.textContent = "Add Teachers";
});

/* ========================================
   EMAIL LOG VIEW
   ======================================== */
logToggleBtn.addEventListener("click", () => {
  dashboardView.style.display = "none";
  classDetailView.style.display = "none";
  teachersView.style.display = "none";
  if (unsubscribeHomework) { unsubscribeHomework(); unsubscribeHomework = null; }
  if (unsubscribeClassStudents) { unsubscribeClassStudents(); unsubscribeClassStudents = null; }
  if (unsubscribeTeachers) { unsubscribeTeachers(); unsubscribeTeachers = null; }
  logView.style.display = "block";
  setupEmailLogListener();
});

backFromLogBtn.addEventListener("click", () => {
  logView.style.display = "none";
  dashboardView.style.display = "block";
  if (unsubscribeEmailLog) { unsubscribeEmailLog(); unsubscribeEmailLog = null; }
});

function setupEmailLogListener() {
  if (unsubscribeEmailLog) unsubscribeEmailLog();

  const logRef = collection(db, "emailLog");
  const q = query(logRef, orderBy("sentAt", "desc"), limit(100));

  unsubscribeEmailLog = onSnapshot(
    q,
    (snapshot) => {
      const entries = [];
      snapshot.forEach((d) => entries.push({ id: d.id, ...d.data() }));
      renderEmailLog(entries);
    },
    (error) => {
      console.error("Email log listener error:", error);
      showToast("Failed to load email log.", "error");
    }
  );
}

function formatTime(timestamp) {
  if (!timestamp) return "—";
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  const now = new Date();
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function renderEmailLog(entries) {
  logCount.textContent = entries.length;

  if (entries.length === 0) {
    logTableBody.innerHTML = `<tr><td colspan="4" class="student-table-empty">No emails sent yet.</td></tr>`;
    return;
  }

  logTableBody.innerHTML = entries
    .map(
      (e) => `
      <tr>
        <td><strong>${escapeHtml(e.subject || "—")}</strong></td>
        <td>${escapeHtml(e.className || "—")}</td>
        <td>${e.recipientCount || 0} parent${e.recipientCount !== 1 ? "s" : ""}${e.failCount > 0 ? ` (${e.failCount} failed)` : ""}</td>
        <td style="white-space:nowrap;color:var(--color-text-tertiary);font-size:0.8rem;">${formatTime(e.sentAt)}</td>
      </tr>`
    )
    .join("");
}

/* ========================================
   UTILITY
   ======================================== */
function escapeHtml(text) {
  const d = document.createElement("div");
  d.textContent = text;
  return d.innerHTML;
}