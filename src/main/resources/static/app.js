const API_BASE = "/api/v1";

const state = {
  view: "dashboard",
  reportTab: "employees-with-departments",
  dashboard: null,
  employees: [],
  departments: [],
  attendance: [],
  leaves: [],
  salaries: [],
  users: [],
  filters: {
    empSearch: "",
    empDept: "",
    empStatus: "",
    leaveStatus: "ALL",
    attEmployeeId: "",
    attMonth: "",
    attYear: "",
    salEmployeeId: "",
    reportEmployeeId: ""
  }
};

// ---------- Helpers ----------
async function api(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });

  if (res.status === 204) return null;

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    throw new Error(data?.message || data?.error || `Request failed (${res.status})`);
  }
  return data;
}

function toast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function esc(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatMoney(val) {
  const num = Number(val || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(num);
}

function employeeNameById(id) {
  if (!id) return "—";
  const emp = state.employees.find(e => e.id === Number(id));
  return emp ? `${emp.firstName} ${emp.lastName}` : `#${id}`;
}

function departmentNameById(id) {
  if (!id) return "Unassigned";
  const dept = state.departments.find(d => d.id === Number(id));
  return dept ? dept.name : `#${id}`;
}

function statusBadge(status) {
  const map = {
    ACTIVE: "badge-success",
    PRESENT: "badge-success",
    APPROVED: "badge-success",
    PAID: "badge-success",
    PENDING: "badge-warning",
    HALF_DAY: "badge-warning",
    ON_LEAVE: "badge-info",
    WORK_FROM_HOME: "badge-info",
    INACTIVE: "badge-neutral",
    ABSENT: "badge-danger",
    REJECTED: "badge-danger",
    FAILED: "badge-danger",
    TERMINATED: "badge-danger",
    RESIGNED: "badge-neutral",
    ADMIN: "badge-primary",
    HR: "badge-info",
    MANAGER: "badge-warning",
    EMPLOYEE: "badge-neutral"
  };
  const cls = map[status] || "badge-neutral";
  return `<span class="badge ${cls}">${esc(status || "—")}</span>`;
}

function employeeOptions(selectedId = "", includeEmpty = false, emptyLabel = "Select employee...") {
  const opts = includeEmpty ? [`<option value="">${esc(emptyLabel)}</option>`] : [];
  for (const e of state.employees) {
    const sel = Number(selectedId) === e.id ? "selected" : "";
    opts.push(`<option value="${e.id}" ${sel}>${esc(e.firstName)} ${esc(e.lastName)} (#${e.id})</option>`);
  }
  return opts.join("");
}

function departmentOptions(selectedId = "", includeEmpty = true, emptyLabel = "None") {
  const opts = includeEmpty ? [`<option value="">${esc(emptyLabel)}</option>`] : [];
  for (const d of state.departments) {
    const sel = Number(selectedId) === d.id ? "selected" : "";
    opts.push(`<option value="${d.id}" ${sel}>${esc(d.name)}</option>`);
  }
  return opts.join("");
}

// ---------- Modal ----------
function openModal(title, html, onReady) {
  document.getElementById("modalTitle").textContent = title;
  const body = document.getElementById("modalBody");
  body.innerHTML = html;
  document.getElementById("modalBackdrop").classList.remove("hidden");
  if (onReady) onReady(body);
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.add("hidden");
  document.getElementById("modalBody").innerHTML = "";
}

// ---------- Data Loading ----------
async function refreshCoreData() {
  try {
    const [dashboard, employees, departments, leaves] = await Promise.all([
      api("/dashboard"),
      api("/employees"),
      api("/departments"),
      api("/leaves")
    ]);
    state.dashboard = dashboard;
    state.employees = employees;
    state.departments = departments;
    state.leaves = leaves;

    setApiStatus(true);
    updatePendingBadge();
  } catch (err) {
    setApiStatus(false);
    toast(err.message, "error");
  }
}

function setApiStatus(online) {
  const pill = document.getElementById("apiStatusPill");
  const text = document.getElementById("apiStatusText");
  pill.className = `status-pill ${online ? "online" : "offline"}`;
  text.textContent = online ? "Backend Connected" : "Backend Offline";
}

function updatePendingBadge() {
  const pendingCount = state.leaves.filter(l => l.status === "PENDING").length;
  const badge = document.getElementById("pendingLeaveBadge");
  if (pendingCount > 0) {
    badge.textContent = pendingCount;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

// ---------- Navigation & Rendering ----------
const VIEW_META = {
  dashboard: { title: "Dashboard", sub: "Real-time organization overview" },
  employees: { title: "Employees", sub: "Manage workforce directory, departments & managers" },
  departments: { title: "Departments", sub: "Organize teams and office locations" },
  attendance: { title: "Attendance", sub: "Track daily check-ins, working hours & monthly logs" },
  leaves: { title: "Leave Management", sub: "Apply, approve or reject employee leave requests" },
  salaries: { title: "Payroll & Salaries", sub: "Generate monthly salaries and track payments" },
  users: { title: "Users & Roles", sub: "Manage user accounts and role assignments" },
  reports: { title: "SQL Reports", sub: "Live analytics powered by JOIN, UNION & subquery reports" }
};

async function navigate(view) {
  state.view = view;
  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });
  document.getElementById("sidebar").classList.remove("open");

  const meta = VIEW_META[view];
  document.getElementById("pageTitle").textContent = meta.title;
  document.getElementById("pageSubtitle").textContent = meta.sub;

  await renderCurrentView();
}

async function renderCurrentView() {
  const actions = document.getElementById("topbarActions");
  const main = document.getElementById("mainContent");

  if (state.view === "dashboard") {
    await refreshCoreData();
    renderDashboard(main, actions);
  } else if (state.view === "employees") {
    await refreshCoreData();
    renderEmployees(main, actions);
  } else if (state.view === "departments") {
    await refreshCoreData();
    renderDepartments(main, actions);
  } else if (state.view === "attendance") {
    await refreshCoreData();
    await loadAttendance();
    renderAttendance(main, actions);
  } else if (state.view === "leaves") {
    await refreshCoreData();
    renderLeaves(main, actions);
  } else if (state.view === "salaries") {
    await refreshCoreData();
    await loadSalaries();
    renderSalaries(main, actions);
  } else if (state.view === "users") {
    await refreshCoreData();
    state.users = await api("/users");
    renderUsers(main, actions);
  } else if (state.view === "reports") {
    await refreshCoreData();
    await renderReports(main, actions);
  }
}

// ---------- 1. DASHBOARD ----------
function renderDashboard(main, actions) {
  const d = state.dashboard || {};
  actions.innerHTML = `
    <button class="btn btn-secondary" onclick="renderCurrentView()">↻ Refresh</button>
    <button class="btn btn-primary" onclick="showEmployeeModal()">+ Add Employee</button>
  `;

  const pendingLeaves = state.leaves.filter(l => l.status === "PENDING").slice(0, 5);

  main.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <span class="stat-label">Total Employees</span>
        <span class="stat-value">${d.totalEmployees ?? 0}</span>
        <span class="stat-hint">${d.activeEmployees ?? 0} active &bull; ${d.inactiveEmployees ?? 0} inactive</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Departments</span>
        <span class="stat-value">${d.totalDepartments ?? 0}</span>
        <span class="stat-hint">Active org units</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Present Today</span>
        <span class="stat-value">${d.presentToday ?? 0}</span>
        <span class="stat-hint">${d.absentToday ?? 0} absent today</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">On Leave Today</span>
        <span class="stat-value">${d.onLeaveToday ?? 0}</span>
        <span class="stat-hint">${d.pendingLeaves ?? 0} pending approvals</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Monthly Payroll</span>
        <span class="stat-value" style="font-size:22px;">${formatMoney(d.monthlyPayroll)}</span>
        <span class="stat-hint">Current month total</span>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="card-title">Quick Actions</span>
      </div>
      <div class="card-body">
        <div class="quick-actions">
          <button class="btn btn-primary" onclick="showDepartmentModal()">+ New Department</button>
          <button class="btn btn-primary" onclick="showEmployeeModal()">+ New Employee</button>
          <button class="btn btn-secondary" onclick="showAttendanceModal()">🕒 Mark Attendance</button>
          <button class="btn btn-secondary" onclick="showLeaveModal()">🏖️ Apply Leave</button>
          <button class="btn btn-secondary" onclick="showSalaryModal()">💰 Generate Salary</button>
          <button class="btn btn-secondary" onclick="showUserModal()">🔐 Create User</button>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <span class="card-title">Pending Leave Requests</span>
          <button class="btn btn-sm btn-secondary" onclick="navigate('leaves')">View All</button>
        </div>
        <div class="card-body">
          ${pendingLeaves.length === 0 ? `
            <div class="empty-state" style="padding: 20px;">
              <p>No pending leave requests.</p>
            </div>
          ` : `
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Employee</th><th>Dates</th><th>Type</th><th>Action</th></tr>
                </thead>
                <tbody>
                  ${pendingLeaves.map(l => `
                    <tr>
                      <td>${esc(employeeNameById(l.employeeId))}</td>
                      <td>${esc(l.startDate)} → ${esc(l.endDate)}</td>
                      <td>${statusBadge(l.leaveType)}</td>
                      <td class="actions-cell">
                        <button class="btn btn-sm btn-success" onclick="showApproveLeaveModal(${l.id})">Approve</button>
                        <button class="btn btn-sm btn-danger" onclick="rejectLeave(${l.id})">Reject</button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <span class="card-title">Recent Employees</span>
          <button class="btn btn-sm btn-secondary" onclick="navigate('employees')">View All</button>
        </div>
        <div class="card-body">
          ${state.employees.length === 0 ? `
            <div class="empty-state" style="padding: 20px;">
              <p>No employees added yet. Create a department and add your first employee!</p>
            </div>
          ` : `
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Name</th><th>Department</th><th>Designation</th><th>Status</th></tr>
                </thead>
                <tbody>
                  ${state.employees.slice(-5).reverse().map(e => `
                    <tr>
                      <td><strong>${esc(e.firstName)} ${esc(e.lastName)}</strong></td>
                      <td>${esc(departmentNameById(e.departmentId))}</td>
                      <td>${esc(e.designation || "—")}</td>
                      <td>${statusBadge(e.status)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}

// ---------- 2. EMPLOYEES ----------
function renderEmployees(main, actions) {
  actions.innerHTML = `<button class="btn btn-primary" onclick="showEmployeeModal()">+ Add Employee</button>`;

  const q = state.filters.empSearch.toLowerCase();
  const filtered = state.employees.filter(e => {
    const matchesQ = !q ||
      `${e.firstName} ${e.lastName}`.toLowerCase().includes(q) ||
      (e.email || "").toLowerCase().includes(q) ||
      (e.designation || "").toLowerCase().includes(q);
    const matchesDept = !state.filters.empDept || String(e.departmentId) === state.filters.empDept;
    const matchesStatus = !state.filters.empStatus || e.status === state.filters.empStatus;
    return matchesQ && matchesDept && matchesStatus;
  });

  main.innerHTML = `
    <div class="card">
      <div class="card-body">
        <div class="toolbar">
          <input class="input search-input" id="empSearchInput" placeholder="Search name, email, designation..." value="${esc(state.filters.empSearch)}" />
          <select class="select" id="empDeptFilter">
            ${departmentOptions(state.filters.empDept, true, "All Departments")}
          </select>
          <select class="select" id="empStatusFilter">
            <option value="">All Statuses</option>
            ${["ACTIVE","INACTIVE","ON_LEAVE","TERMINATED","RESIGNED"].map(s => `<option value="${s}" ${state.filters.empStatus === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>

        ${filtered.length === 0 ? `
          <div class="empty-state">
            <div class="empty-state-icon">👥</div>
            <h3>No employees found</h3>
            <p>Add an employee or clear your filters.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Designation</th>
                  <th>Manager</th>
                  <th>Salary</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(e => `
                  <tr>
                    <td>#${e.id}</td>
                    <td>
                      <strong>${esc(e.firstName)} ${esc(e.lastName)}</strong><br />
                      <small style="color:var(--text-muted)">${esc(e.email)} &bull; ${esc(e.phone || "")}</small>
                    </td>
                    <td>${esc(departmentNameById(e.departmentId))}</td>
                    <td>${esc(e.designation || "—")}</td>
                    <td>${esc(employeeNameById(e.managerId))}</td>
                    <td>${formatMoney(e.salary)}</td>
                    <td>${statusBadge(e.status)}</td>
                    <td class="actions-cell">
                      <button class="btn btn-sm btn-secondary" onclick="showEmployeeModal(${e.id})">Edit</button>
                      <button class="btn btn-sm btn-danger" onclick="deleteEmployee(${e.id})">Delete</button>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;

  document.getElementById("empSearchInput").addEventListener("input", e => {
    state.filters.empSearch = e.target.value;
    renderEmployees(main, actions);
    const el = document.getElementById("empSearchInput");
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  });
  document.getElementById("empDeptFilter").addEventListener("change", e => {
    state.filters.empDept = e.target.value;
    renderEmployees(main, actions);
  });
  document.getElementById("empStatusFilter").addEventListener("change", e => {
    state.filters.empStatus = e.target.value;
    renderEmployees(main, actions);
  });
}

function showEmployeeModal(editId = null) {
  const emp = editId ? state.employees.find(e => e.id === editId) : null;
  const managerChoices = state.employees
    .filter(e => !emp || e.id !== emp.id)
    .map(e => `<option value="${e.id}" ${emp && emp.managerId === e.id ? "selected" : ""}>${esc(e.firstName)} ${esc(e.lastName)} (#${e.id})</option>`)
    .join("");

  openModal(emp ? `Edit Employee #${emp.id}` : "Add New Employee", `
    <form class="form-grid" id="employeeForm">
      <div class="form-group">
        <label>First Name *</label>
        <input class="input" name="firstName" required value="${esc(emp?.firstName || "")}" />
      </div>
      <div class="form-group">
        <label>Last Name *</label>
        <input class="input" name="lastName" required value="${esc(emp?.lastName || "")}" />
      </div>
      <div class="form-group">
        <label>Email *</label>
        <input class="input" type="email" name="email" required value="${esc(emp?.email || "")}" />
      </div>
      <div class="form-group">
        <label>Phone</label>
        <input class="input" name="phone" value="${esc(emp?.phone || "")}" />
      </div>
      <div class="form-group">
        <label>Date of Birth</label>
        <input class="input" type="date" name="dateOfBirth" value="${esc(emp?.dateOfBirth || "")}" />
      </div>
      <div class="form-group">
        <label>Joining Date</label>
        <input class="input" type="date" name="joiningDate" value="${esc(emp?.joiningDate || new Date().toISOString().slice(0,10))}" />
      </div>
      <div class="form-group">
        <label>Designation</label>
        <input class="input" name="designation" value="${esc(emp?.designation || "")}" placeholder="e.g. Software Engineer" />
      </div>
      <div class="form-group">
        <label>Basic Salary *</label>
        <input class="input" type="number" step="0.01" min="0" name="salary" required value="${esc(emp?.salary ?? "")}" />
      </div>
      <div class="form-group">
        <label>Status</label>
        <select class="select" name="status">
          ${["ACTIVE","INACTIVE","ON_LEAVE","TERMINATED","RESIGNED"].map(s => `<option value="${s}" ${(emp?.status || "ACTIVE") === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </div>
      <div class="form-group">
        <label>Department</label>
        <select class="select" name="departmentId">
          ${departmentOptions(emp?.departmentId || "", true, "Unassigned")}
        </select>
      </div>
      <div class="form-group full">
        <label>Manager (optional)</label>
        <select class="select" name="managerId">
          <option value="">No Manager</option>
          ${managerChoices}
        </select>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${emp ? "Save Changes" : "Create Employee"}</button>
      </div>
    </form>
  `, () => {
    document.getElementById("employeeForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = {
        firstName: fd.get("firstName").trim(),
        lastName: fd.get("lastName").trim(),
        email: fd.get("email").trim(),
        phone: fd.get("phone").trim(),
        dateOfBirth: fd.get("dateOfBirth") || null,
        joiningDate: fd.get("joiningDate") || null,
        designation: fd.get("designation").trim(),
        salary: fd.get("salary") ? Number(fd.get("salary")) : null,
        status: fd.get("status"),
        departmentId: fd.get("departmentId") ? Number(fd.get("departmentId")) : null,
        managerId: fd.get("managerId") ? Number(fd.get("managerId")) : null
      };
      try {
        if (emp) {
          await api(`/employee/${emp.id}`, { method: "PATCH", body: JSON.stringify(payload) });
          toast("Employee updated", "success");
        } else {
          await api("/employee", { method: "POST", body: JSON.stringify(payload) });
          toast("Employee created", "success");
        }
        closeModal();
        await renderCurrentView();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}

async function deleteEmployee(id) {
  if (!confirm(`Delete employee #${id}?`)) return;
  try {
    await api(`/employee/${id}`, { method: "DELETE" });
    toast("Employee deleted", "success");
    await renderCurrentView();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ---------- 3. DEPARTMENTS ----------
function renderDepartments(main, actions) {
  actions.innerHTML = `<button class="btn btn-primary" onclick="showDepartmentModal()">+ Add Department</button>`;

  if (state.departments.length === 0) {
    main.innerHTML = `
      <div class="card"><div class="card-body empty-state">
        <div class="empty-state-icon">🏢</div>
        <h3>No departments yet</h3>
        <p>Create your first department to organize employees.</p>
      </div></div>
    `;
    return;
  }

  main.innerHTML = `
    <div class="dept-grid">
      ${state.departments.map(d => {
        const count = state.employees.filter(e => e.departmentId === d.id).length;
        return `
          <div class="dept-card">
            <div class="dept-card-top">
              <div>
                <div class="dept-name">${esc(d.name)}</div>
                <div class="dept-meta">📍 ${esc(d.location || "No location")} &bull; ID #${d.id}</div>
              </div>
              <span class="badge badge-primary">${count} ${count === 1 ? "member" : "members"}</span>
            </div>
            <div class="dept-desc">${esc(d.description || "No description provided.")}</div>
            <div class="dept-footer">
              <span class="dept-meta">Since ${esc(d.joiningDate || "—")}</span>
              <div class="actions-cell">
                <button class="btn btn-sm btn-secondary" onclick="showDepartmentModal(${d.id})">Edit</button>
                <button class="btn btn-sm btn-danger" onclick="deleteDepartment(${d.id})">Delete</button>
              </div>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function showDepartmentModal(editId = null) {
  const dept = editId ? state.departments.find(d => d.id === editId) : null;
  openModal(dept ? `Edit Department #${dept.id}` : "Add Department", `
    <form class="form-grid" id="deptForm">
      <div class="form-group">
        <label>Department Name *</label>
        <input class="input" name="name" required value="${esc(dept?.name || "")}" placeholder="e.g. Engineering" />
      </div>
      <div class="form-group">
        <label>Location</label>
        <input class="input" name="location" value="${esc(dept?.location || "")}" placeholder="e.g. Bengaluru" />
      </div>
      <div class="form-group">
        <label>Formed Date</label>
        <input class="input" type="date" name="joiningDate" value="${esc(dept?.joiningDate || new Date().toISOString().slice(0,10))}" />
      </div>
      <div class="form-group full">
        <label>Description</label>
        <textarea class="textarea" rows="3" name="description" placeholder="What does this department do?">${esc(dept?.description || "")}</textarea>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${dept ? "Save Changes" : "Create Department"}</button>
      </div>
    </form>
  `, () => {
    document.getElementById("deptForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = {
        name: fd.get("name").trim(),
        location: fd.get("location").trim(),
        joiningDate: fd.get("joiningDate") || null,
        description: fd.get("description").trim()
      };
      try {
        if (dept) {
          await api(`/department/${dept.id}`, { method: "PATCH", body: JSON.stringify(payload) });
          toast("Department updated", "success");
        } else {
          await api("/department", { method: "POST", body: JSON.stringify(payload) });
          toast("Department created", "success");
        }
        closeModal();
        await renderCurrentView();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}

async function deleteDepartment(id) {
  if (!confirm(`Delete department #${id}?`)) return;
  try {
    await api(`/department/${id}`, { method: "DELETE" });
    toast("Department deleted", "success");
    await renderCurrentView();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ---------- 4. ATTENDANCE ----------
async function loadAttendance() {
  const { attEmployeeId, attMonth, attYear } = state.filters;
  if (attEmployeeId) {
    let qs = "";
    if (attMonth && attYear) qs = `?month=${attMonth}&year=${attYear}`;
    state.attendance = await api(`/employees/${attEmployeeId}/attendance${qs}`);
  } else {
    state.attendance = await api("/attendance");
  }
}

function renderAttendance(main, actions) {
  actions.innerHTML = `<button class="btn btn-primary" onclick="showAttendanceModal()">+ Mark Attendance</button>`;

  main.innerHTML = `
    <div class="card">
      <div class="card-body">
        <div class="toolbar">
          <select class="select" id="attEmpFilter">
            ${employeeOptions(state.filters.attEmployeeId, true, "All Employees")}
          </select>
          <input class="input" type="number" min="1" max="12" id="attMonthFilter" placeholder="Month (1-12)" value="${esc(state.filters.attMonth)}" style="width:130px" />
          <input class="input" type="number" min="2020" max="2035" id="attYearFilter" placeholder="Year (e.g. 2026)" value="${esc(state.filters.attYear)}" style="width:140px" />
          <button class="btn btn-secondary" id="applyAttFilterBtn">Filter</button>
          <button class="btn btn-secondary" id="resetAttFilterBtn">Reset</button>
        </div>

        ${state.attendance.length === 0 ? `
          <div class="empty-state">
            <div class="empty-state-icon">🕒</div>
            <h3>No attendance records</h3>
            <p>Mark attendance for an active employee to get started.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Employee</th>
                  <th>Date</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Hours</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${[...state.attendance].reverse().map(a => `
                  <tr>
                    <td>#${a.id}</td>
                    <td><strong>${esc(employeeNameById(a.employeeId))}</strong></td>
                    <td>${esc(a.date)}</td>
                    <td>${esc(a.checkIn)}</td>
                    <td>${esc(a.checkOut)}</td>
                    <td>${esc(a.workingHours)} hrs</td>
                    <td>${statusBadge(a.status)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;

  document.getElementById("applyAttFilterBtn").addEventListener("click", async () => {
    state.filters.attEmployeeId = document.getElementById("attEmpFilter").value;
    state.filters.attMonth = document.getElementById("attMonthFilter").value;
    state.filters.attYear = document.getElementById("attYearFilter").value;
    if ((state.filters.attMonth || state.filters.attYear) && !state.filters.attEmployeeId) {
      toast("Select an employee to filter by month and year", "info");
      return;
    }
    await loadAttendance();
    renderAttendance(main, actions);
  });

  document.getElementById("resetAttFilterBtn").addEventListener("click", async () => {
    state.filters.attEmployeeId = "";
    state.filters.attMonth = "";
    state.filters.attYear = "";
    await loadAttendance();
    renderAttendance(main, actions);
  });
}

function showAttendanceModal() {
  if (state.employees.length === 0) {
    toast("Create an employee first before marking attendance", "info");
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  openModal("Mark Attendance", `
    <form class="form-grid" id="attForm">
      <div class="form-group full">
        <label>Employee (Active) *</label>
        <select class="select" name="employeeId" required>
          ${employeeOptions("", false)}
        </select>
      </div>
      <div class="form-group full">
        <label>Date *</label>
        <input class="input" type="date" name="date" required value="${today}" />
      </div>
      <div class="form-group">
        <label>Check-In Time *</label>
        <input class="input" type="time" name="checkIn" required value="09:30" />
      </div>
      <div class="form-group">
        <label>Check-Out Time *</label>
        <input class="input" type="time" name="checkOut" required value="18:00" />
      </div>
      <div class="form-group full">
        <small style="color:var(--text-muted)">Status &amp; working hours are calculated automatically: &ge;8h PRESENT, 4-8h HALF_DAY, &lt;4h ABSENT.</small>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Submit Attendance</button>
      </div>
    </form>
  `, () => {
    document.getElementById("attForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const padTime = t => (t && t.length === 5 ? `${t}:00` : t);
      const payload = {
        employeeId: Number(fd.get("employeeId")),
        date: fd.get("date"),
        checkIn: padTime(fd.get("checkIn")),
        checkOut: padTime(fd.get("checkOut"))
      };
      try {
        await api("/attendance", { method: "POST", body: JSON.stringify(payload) });
        toast("Attendance marked successfully", "success");
        closeModal();
        await renderCurrentView();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}

// ---------- 5. LEAVES ----------
function renderLeaves(main, actions) {
  actions.innerHTML = `<button class="btn btn-primary" onclick="showLeaveModal()">+ Apply Leave</button>`;

  const filtered = state.leaves.filter(l =>
    state.filters.leaveStatus === "ALL" || l.status === state.filters.leaveStatus
  );

  main.innerHTML = `
    <div class="card">
      <div class="card-body">
        <div class="toolbar">
          ${["ALL","PENDING","APPROVED","REJECTED"].map(st => `
            <button class="tab-btn ${state.filters.leaveStatus === st ? "active" : ""}" onclick="setLeaveFilter('${st}')">${st}</button>
          `).join("")}
        </div>

        ${filtered.length === 0 ? `
          <div class="empty-state">
            <div class="empty-state-icon">🏖️</div>
            <h3>No leave records</h3>
            <p>No leaves match the selected filter.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Employee</th>
                  <th>Type</th>
                  <th>Duration</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Approved By</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${[...filtered].reverse().map(l => `
                  <tr>
                    <td>#${l.id}</td>
                    <td><strong>${esc(employeeNameById(l.employeeId))}</strong></td>
                    <td>${statusBadge(l.leaveType)}</td>
                    <td>${esc(l.startDate)} → ${esc(l.endDate)}</td>
                    <td>${esc(l.reason || "—")}</td>
                    <td>${statusBadge(l.status)}</td>
                    <td>${l.approvedBy ? esc(employeeNameById(l.approvedBy)) : "—"}</td>
                    <td class="actions-cell">
                      ${l.status === "PENDING" ? `
                        <button class="btn btn-sm btn-success" onclick="showApproveLeaveModal(${l.id})">Approve</button>
                        <button class="btn btn-sm btn-danger" onclick="rejectLeave(${l.id})">Reject</button>
                      ` : `<span style="color:var(--text-muted);font-size:12px;">Completed</span>`}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;
}

function setLeaveFilter(status) {
  state.filters.leaveStatus = status;
  renderLeaves(document.getElementById("mainContent"), document.getElementById("topbarActions"));
}

function showLeaveModal() {
  if (state.employees.length === 0) {
    toast("Create an employee first", "info");
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  openModal("Apply for Leave", `
    <form class="form-grid" id="leaveForm">
      <div class="form-group">
        <label>Employee *</label>
        <select class="select" name="employeeId" required>${employeeOptions("", false)}</select>
      </div>
      <div class="form-group">
        <label>Leave Type *</label>
        <select class="select" name="leaveType" required>
          <option value="CASUAL">CASUAL</option>
          <option value="SICK">SICK</option>
          <option value="PAID">PAID</option>
          <option value="UNPAID">UNPAID</option>
        </select>
      </div>
      <div class="form-group">
        <label>Start Date *</label>
        <input class="input" type="date" name="startDate" required value="${today}" />
      </div>
      <div class="form-group">
        <label>End Date *</label>
        <input class="input" type="date" name="endDate" required value="${today}" />
      </div>
      <div class="form-group full">
        <label>Reason *</label>
        <textarea class="textarea" rows="3" name="reason" required placeholder="Reason for leave..."></textarea>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Submit Leave Request</button>
      </div>
    </form>
  `, () => {
    document.getElementById("leaveForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = {
        employeeId: Number(fd.get("employeeId")),
        leaveType: fd.get("leaveType"),
        startDate: fd.get("startDate"),
        endDate: fd.get("endDate"),
        reason: fd.get("reason").trim()
      };
      try {
        await api("/leaves", { method: "POST", body: JSON.stringify(payload) });
        toast("Leave application submitted", "success");
        closeModal();
        await renderCurrentView();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}

function showApproveLeaveModal(leaveId) {
  openModal(`Approve Leave #${leaveId}`, `
    <form class="form-grid" id="approveLeaveForm">
      <div class="form-group full">
        <label>Approving Manager / HR (Active Employee) *</label>
        <select class="select" name="approvedBy" required>${employeeOptions("", false)}</select>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-success">Confirm Approval</button>
      </div>
    </form>
  `, () => {
    document.getElementById("approveLeaveForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const approvedBy = new FormData(ev.target).get("approvedBy");
      try {
        await api(`/leaves/${leaveId}/approve?approvedBy=${approvedBy}`, { method: "PUT" });
        toast("Leave approved", "success");
        closeModal();
        await renderCurrentView();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}

async function rejectLeave(id) {
  try {
    await api(`/leaves/${id}/reject`, { method: "PUT" });
    toast("Leave rejected", "success");
    await renderCurrentView();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ---------- 6. SALARIES ----------
async function loadSalaries() {
  if (state.filters.salEmployeeId) {
    state.salaries = await api(`/employees/${state.filters.salEmployeeId}/salaries`);
  } else {
    state.salaries = await api("/salaries");
  }
}

function renderSalaries(main, actions) {
  actions.innerHTML = `<button class="btn btn-primary" onclick="showSalaryModal()">+ Generate Salary</button>`;

  main.innerHTML = `
    <div class="card">
      <div class="card-body">
        <div class="toolbar">
          <select class="select" id="salEmpFilter">
            ${employeeOptions(state.filters.salEmployeeId, true, "All Employees")}
          </select>
        </div>

        ${state.salaries.length === 0 ? `
          <div class="empty-state">
            <div class="empty-state-icon">💰</div>
            <h3>No salary records yet</h3>
            <p>Generate monthly payroll for an active employee.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Employee</th>
                  <th>Period</th>
                  <th>Basic</th>
                  <th>Allowance</th>
                  <th>Deduction</th>
                  <th>Net Salary</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${[...state.salaries].reverse().map(s => `
                  <tr>
                    <td>#${s.id}</td>
                    <td><strong>${esc(employeeNameById(s.employeeId))}</strong></td>
                    <td>${String(s.month).padStart(2, "0")}/${s.year}</td>
                    <td>${formatMoney(s.basicSalary)}</td>
                    <td>${formatMoney(s.allowance)}</td>
                    <td>${formatMoney(s.deduction)}</td>
                    <td><strong>${formatMoney(s.netSalary)}</strong></td>
                    <td>${statusBadge(s.paymentStatus)}</td>
                    <td class="actions-cell">
                      ${s.paymentStatus === "PENDING" ? `
                        <button class="btn btn-sm btn-success" onclick="markSalaryPaid(${s.id})">Mark Paid</button>
                      ` : `<span style="color:var(--text-muted);font-size:12px;">Settled</span>`}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;

  document.getElementById("salEmpFilter").addEventListener("change", async e => {
    state.filters.salEmployeeId = e.target.value;
    await loadSalaries();
    renderSalaries(main, actions);
  });
}

function showSalaryModal() {
  if (state.employees.length === 0) {
    toast("Create an employee first", "info");
    return;
  }
  const now = new Date();
  openModal("Generate Monthly Salary", `
    <form class="form-grid" id="salaryForm">
      <div class="form-group full">
        <label>Employee (Active) *</label>
        <select class="select" name="employeeId" required>${employeeOptions("", false)}</select>
      </div>
      <div class="form-group">
        <label>Month (1-12) *</label>
        <input class="input" type="number" min="1" max="12" name="month" required value="${now.getMonth() + 1}" />
      </div>
      <div class="form-group">
        <label>Year *</label>
        <input class="input" type="number" min="2020" max="2035" name="year" required value="${now.getFullYear()}" />
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Generate Salary</button>
      </div>
    </form>
  `, () => {
    document.getElementById("salaryForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = {
        employeeId: Number(fd.get("employeeId")),
        month: Number(fd.get("month")),
        year: Number(fd.get("year"))
      };
      try {
        await api("/salaries/generate", { method: "POST", body: JSON.stringify(payload) });
        toast("Salary generated", "success");
        closeModal();
        await renderCurrentView();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}

async function markSalaryPaid(id) {
  try {
    await api(`/salaries/${id}/pay`, { method: "PUT" });
    toast("Salary marked as PAID", "success");
    await renderCurrentView();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ---------- 7. USERS ----------
function renderUsers(main, actions) {
  actions.innerHTML = `<button class="btn btn-primary" onclick="showUserModal()">+ Create User</button>`;

  main.innerHTML = `
    <div class="card">
      <div class="card-body">
        ${state.users.length === 0 ? `
          <div class="empty-state">
            <div class="empty-state-icon">🔐</div>
            <h3>No user accounts</h3>
            <p>Create system user accounts linked to employees.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Linked Employee</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${state.users.map(u => `
                  <tr>
                    <td>#${u.id}</td>
                    <td><strong>${esc(u.username)}</strong></td>
                    <td>${statusBadge(u.role)}</td>
                    <td>${esc(employeeNameById(u.employeeId))}</td>
                    <td class="actions-cell">
                      <button class="btn btn-sm btn-danger" onclick="deleteUser(${u.id})">Delete</button>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;
}

function showUserModal() {
  if (state.employees.length === 0) {
    toast("Create an employee first", "info");
    return;
  }
  openModal("Create User Account", `
    <form class="form-grid" id="userForm">
      <div class="form-group">
        <label>Username *</label>
        <input class="input" name="username" required placeholder="e.g. saransh.admin" />
      </div>
      <div class="form-group">
        <label>Password *</label>
        <input class="input" type="password" name="password" required placeholder="••••••••" />
      </div>
      <div class="form-group">
        <label>Role *</label>
        <select class="select" name="role" required>
          <option value="EMPLOYEE">EMPLOYEE</option>
          <option value="MANAGER">MANAGER</option>
          <option value="HR">HR</option>
          <option value="ADMIN">ADMIN</option>
        </select>
      </div>
      <div class="form-group">
        <label>Employee *</label>
        <select class="select" name="employeeId" required>${employeeOptions("", false)}</select>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Create User</button>
      </div>
    </form>
  `, () => {
    document.getElementById("userForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = {
        username: fd.get("username").trim(),
        password: fd.get("password"),
        role: fd.get("role"),
        employeeId: Number(fd.get("employeeId"))
      };
      try {
        await api("/user", { method: "POST", body: JSON.stringify(payload) });
        toast("User created", "success");
        closeModal();
        await renderCurrentView();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}

async function deleteUser(id) {
  if (!confirm(`Delete user #${id}?`)) return;
  try {
    await api(`/user/${id}`, { method: "DELETE" });
    toast("User deleted", "success");
    await renderCurrentView();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ---------- 8. REPORTS ----------
const REPORT_TABS = [
  { id: "employees-with-departments", label: "Employees & Depts (INNER JOIN)" },
  { id: "department-summary", label: "Dept Summary (LEFT JOIN)" },
  { id: "highest-paid", label: "Highest Paid (TOP 10)" },
  { id: "employees-above-department-average", label: "Above Dept Avg (Subquery)" },
  { id: "employee-managers", label: "Managers (SELF JOIN)" },
  { id: "people", label: "People Directory (UNION)" },
  { id: "employee-activity", label: "Activity Timeline (UNION)" }
];

async function renderReports(main, actions) {
  actions.innerHTML = `<button class="btn btn-secondary" onclick="renderCurrentView()">↻ Refresh</button>`;

  let rows = [];
  if (state.reportTab === "employee-activity") {
    const empId = state.filters.reportEmployeeId || state.employees[0]?.id;
    state.filters.reportEmployeeId = empId ? String(empId) : "";
    if (empId) {
      rows = await api(`/reports/employee-activity/${empId}`);
    }
  } else {
    rows = await api(`/reports/${state.reportTab}`);
  }

  main.innerHTML = `
    <div class="tabs">
      ${REPORT_TABS.map(t => `
        <button class="tab-btn ${state.reportTab === t.id ? "active" : ""}" onclick="switchReportTab('${t.id}')">${esc(t.label)}</button>
      `).join("")}
    </div>

    <div class="card">
      <div class="card-body">
        ${state.reportTab === "employee-activity" ? `
          <div class="toolbar">
            <label style="font-size:13px;font-weight:600;">Select Employee:</label>
            <select class="select" id="reportEmpSelect">
              ${employeeOptions(state.filters.reportEmployeeId, true, "Choose employee...")}
            </select>
          </div>
        ` : ""}
        ${renderReportTable(state.reportTab, rows)}
      </div>
    </div>
  `;

  const sel = document.getElementById("reportEmpSelect");
  if (sel) {
    sel.addEventListener("change", async e => {
      state.filters.reportEmployeeId = e.target.value;
      await renderReports(main, actions);
    });
  }
}

function switchReportTab(tab) {
  state.reportTab = tab;
  renderReports(document.getElementById("mainContent"), document.getElementById("topbarActions"));
}

function renderReportTable(tab, rows) {
  if (!rows || rows.length === 0) {
    return `<div class="empty-state"><div class="empty-state-icon">📈</div><h3>No report data</h3><p>Add records to see results for this SQL report.</p></div>`;
  }

  if (tab === "employees-with-departments") {
    return buildTable(["ID", "Employee", "Designation", "Department"], rows.map(r => [r.id, r.employeeName, r.designation || "—", r.department]));
  }
  if (tab === "department-summary") {
    return buildTable(["ID", "Department", "Employee Count"], rows.map(r => [r.id, r.name, r.employeeCount]));
  }
  if (tab === "highest-paid" || tab === "employees-above-department-average") {
    return buildTable(["ID", "Name", "Department", "Salary"], rows.map(r => [r.id, `${r.firstName} ${r.lastName}`, r.department, formatMoney(r.salary)]));
  }
  if (tab === "employee-managers") {
    return buildTable(["Employee", "Manager"], rows.map(r => [r.employee, r.manager || "Top-level / None"]));
  }
  if (tab === "people") {
    return buildTable(["ID", "Name", "Type"], rows.map(r => [r.id, `${r.firstName} ${r.lastName}`, statusBadge(r.type)]));
  }
  if (tab === "employee-activity") {
    return buildTable(["Employee ID", "Date", "Type", "Status"], rows.map(r => [r.employeeId, r.activityDate, statusBadge(r.activityType), statusBadge(r.activityStatus)]));
  }
  return "";
}

function buildTable(headers, bodyRows) {
  return `
    <div class="table-wrap">
      <table>
        <thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>
          ${bodyRows.map(cols => `<tr>${cols.map(c => `<td>${typeof c === "string" && c.startsWith("<span") ? c : esc(c)}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- Init ----------
document.getElementById("navMenu").addEventListener("click", e => {
  const btn = e.target.closest(".nav-item");
  if (btn) navigate(btn.dataset.view);
});

document.getElementById("openSidebarBtn").addEventListener("click", () => {
  document.getElementById("sidebar").classList.add("open");
});

document.getElementById("closeSidebarBtn").addEventListener("click", () => {
  document.getElementById("sidebar").classList.remove("open");
});

document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
document.getElementById("modalBackdrop").addEventListener("click", e => {
  if (e.target.id === "modalBackdrop") closeModal();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeModal();
});

navigate("dashboard");
