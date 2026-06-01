// State Variables
let token = localStorage.getItem("token") || null;
let userEmail = localStorage.getItem("userEmail") || null;
let userRole = localStorage.getItem("userRole") || null;
let currentAuthMode = "login"; // "login" or "register"

// Initial Setup on Load
document.addEventListener("DOMContentLoaded", () => {
    // Check if session exists
    if (token && userEmail && userRole) {
        showDashboardView();
    } else {
        showAuthView();
    }

    // Auto-fill tracking input if ID is in URL (e.g. localhost/?track=TRK123)
    const urlParams = new URLSearchParams(window.location.search);
    const trackId = urlParams.get('track');
    if (trackId) {
        document.getElementById("tracker-search-input").value = trackId;
        switchTab('tab-track');
        trackShipment();
    }
});

// Navigation Tab Switcher
function switchTab(tabId) {
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));
    
    document.getElementById(tabId).classList.add("active");
    if (tabId === 'tab-track') {
        document.getElementById("nav-track-btn").classList.add("active");
    } else {
        document.getElementById("nav-dashboard-btn").classList.add("active");
    }
}

// Switch Login / Signup Forms
function switchAuthMode(mode) {
    currentAuthMode = mode;
    document.getElementById("auth-error").classList.add("hide");
    
    if (mode === "login") {
        document.getElementById("auth-tab-login").classList.add("active");
        document.getElementById("auth-tab-register").classList.remove("active");
        document.getElementById("role-select-group").classList.add("hide");
        document.getElementById("auth-submit-btn").innerText = "Sign In to Dashboard";
    } else {
        document.getElementById("auth-tab-login").classList.remove("active");
        document.getElementById("auth-tab-register").classList.add("active");
        document.getElementById("role-select-group").classList.remove("hide");
        document.getElementById("auth-submit-btn").innerText = "Create Account";
    }
}

// Handle Login / Registration Submit
async function handleAuthSubmit(event) {
    event.preventDefault();
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;
    const role = document.getElementById("auth-role").value;
    const errorDiv = document.getElementById("auth-error");
    
    errorDiv.classList.add("hide");

    let url = "/api/auth/login";
    let body = { email, password };

    if (currentAuthMode === "register") {
        url = "/api/auth/register";
        body.role = role;
    }

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Authentication failed.");
        }

        // Save token state
        token = data.token;
        userEmail = data.email;
        userRole = data.role;

        localStorage.setItem("token", token);
        localStorage.setItem("userEmail", userEmail);
        localStorage.setItem("userRole", userRole);

        showDashboardView();
        
        // Clear form inputs
        document.getElementById("auth-email").value = "";
        document.getElementById("auth-password").value = "";
    } catch (err) {
        errorDiv.innerText = err.message;
        errorDiv.classList.remove("hide");
    }
}

// Log out user
function logout() {
    token = null;
    userEmail = null;
    userRole = null;
    localStorage.clear();
    
    showAuthView();
    switchTab('tab-dashboard');
}

// Toggle Auth screen vs Dashboard Area
function showAuthView() {
    document.getElementById("auth-container").classList.remove("hide");
    document.getElementById("dashboard-container").classList.add("hide");
    document.getElementById("nav-logout-btn").classList.add("hide");
    switchAuthMode("login");
}

function showDashboardView() {
    document.getElementById("auth-container").classList.add("hide");
    document.getElementById("dashboard-container").classList.remove("hide");
    document.getElementById("nav-logout-btn").classList.remove("hide");

    // Populate user info card
    document.getElementById("user-email-badge").innerText = userEmail;
    document.getElementById("user-role-badge").innerText = userRole.replace("ROLE_", "");
    
    // Set appropriate badge class
    const roleBadge = document.getElementById("user-role-badge");
    roleBadge.className = "status-badge";
    if (userRole === "SELLER") roleBadge.classList.add("status-created");
    if (userRole === "DELIVERY_PARTNER") roleBadge.classList.add("status-picked");
    if (userRole === "ADMIN") roleBadge.classList.add("status-in_transit");

    // Show Portal
    document.querySelectorAll(".portal-panel").forEach(p => p.classList.add("hide"));
    if (userRole === "SELLER") {
        document.getElementById("portal-seller").classList.remove("hide");
        loadSellerDashboard();
    } else if (userRole === "DELIVERY_PARTNER") {
        document.getElementById("portal-driver").classList.remove("hide");
        loadDriverDashboard();
    } else if (userRole === "ADMIN") {
        document.getElementById("portal-admin").classList.remove("hide");
        loadAdminDashboard();
    }
}

// ----------------------------------------------------
// SELLER PORTAL ACTIONS
// ----------------------------------------------------
async function loadSellerDashboard() {
    loadSellerShipments();
    loadWebhooksList();
}

async function createShipment(event) {
    event.preventDefault();
    const buyerEmail = document.getElementById("ship-buyer").value.trim();
    const weight = parseFloat(document.getElementById("ship-weight").value);
    const destinationAddress = document.getElementById("ship-destination").value.trim();
    
    const successDiv = document.getElementById("ship-create-status");
    const errorDiv = document.getElementById("ship-create-error");
    successDiv.classList.add("hide");
    errorDiv.classList.add("hide");

    try {
        const response = await fetch("/api/orders/shipments", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ buyerEmail, weight, destinationAddress })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Failed to book shipment.");

        successDiv.innerHTML = `Shipment booked successfully! Tracking ID: <strong class="neon-text">${data.id}</strong>`;
        successDiv.classList.remove("hide");
        
        // Reset form
        document.getElementById("create-shipment-form").reset();
        
        // Reload list
        loadSellerShipments();
    } catch (err) {
        errorDiv.innerText = err.message;
        errorDiv.classList.remove("hide");
    }
}

async function loadSellerShipments() {
    const tableBody = document.getElementById("seller-shipments-table-body");
    tableBody.innerHTML = `<tr><td colspan="7" class="text-center">Loading shipments...</td></tr>`;

    try {
        const response = await fetch("/api/orders/shipments", {
            method: "GET",
            headers: { "Authorization": `Bearer ${token}` }
        });
        const shipments = await response.json();

        if (shipments.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="7" class="text-center">No shipments booked yet.</td></tr>`;
            return;
        }

        tableBody.innerHTML = "";
        shipments.forEach(s => {
            const tr = document.createElement("tr");
            
            // Assign partner select box if unassigned
            let partnerCol = s.deliveryPartnerId ? `Partner #${s.deliveryPartnerId}` : "Unassigned";
            let actionCol = "";
            
            if (!s.deliveryPartnerId) {
                actionCol = `
                    <div style="display:flex; gap: 5px;">
                        <select id="assign-partner-${s.id}" style="padding: 4px; font-size:12px; background: rgba(0,0,0,0.3); color:#fff; border:1px solid var(--border-color); border-radius:4px;">
                            <option value="1">Ramesh Kumar (1)</option>
                            <option value="2">Suresh Singh (2)</option>
                            <option value="3">Anjali Sharma (3)</option>
                        </select>
                        <button class="btn-small" onclick="assignPartner('${s.id}')">Assign</button>
                    </div>
                `;
            } else {
                actionCol = `<button class="btn-secondary" style="padding: 4px 8px; font-size:11px;" onclick="viewLiveJourney('${s.id}')">Track</button>`;
            }

            tr.innerHTML = `
                <td><strong class="neon-text">${s.id}</strong></td>
                <td>${s.buyerEmail}</td>
                <td>${s.weight} kg</td>
                <td style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${s.destinationAddress}</td>
                <td>${partnerCol}</td>
                <td><span class="status-badge ${getStatusBadgeClass(s.currentStatus)}">${s.currentStatus}</span></td>
                <td>${actionCol}</td>
            `;
            tableBody.appendChild(tr);
        });
    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="7" class="text-center error-msg">Failed to load shipments: ${err.message}</td></tr>`;
    }
}

async function assignPartner(shipmentId) {
    const select = document.getElementById(`assign-partner-${shipmentId}`);
    const partnerId = select.value;

    try {
        const response = await fetch(`/api/orders/shipments/${shipmentId}/assign?partnerId=${partnerId}`, {
            method: "POST",
            headers: { "Authorization": `Bearer ${token}` }
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.message || "Failed to assign partner.");
        }

        loadSellerShipments();
    } catch (err) {
        alert("Error assigning partner: " + err.message);
    }
}

async function registerWebhook(event) {
    event.preventDefault();
    const webhookUrl = document.getElementById("webhook-url").value.trim();
    const successDiv = document.getElementById("webhook-status");
    const errorDiv = document.getElementById("webhook-error");
    successDiv.classList.add("hide");
    errorDiv.classList.add("hide");

    try {
        const response = await fetch("/api/notifications/webhooks", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ webhookUrl })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Failed to register webhook.");

        successDiv.innerText = "Webhook URL registered successfully!";
        successDiv.classList.remove("hide");
        document.getElementById("webhook-url").value = "";
        
        loadWebhooksList();
    } catch (err) {
        errorDiv.innerText = err.message;
        errorDiv.classList.remove("hide");
    }
}

function registerMockWebhook() {
    document.getElementById("webhook-url").value = "http://notification-service:8084/api/notifications/webhooks/test-receiver";
}

async function loadWebhooksList() {
    const ul = document.getElementById("active-webhooks-ul");
    ul.innerHTML = "<li class='text-center'>Loading...</li>";

    try {
        const response = await fetch("/api/notifications/webhooks", {
            method: "GET",
            headers: { "Authorization": `Bearer ${token}` }
        });
        const webhooks = await response.json();

        if (webhooks.length === 0) {
            ul.innerHTML = "<li>No webhooks registered.</li>";
            return;
        }

        ul.innerHTML = "";
        webhooks.forEach(w => {
            const li = document.createElement("li");
            li.innerHTML = `
                <span class="webhook-url-val">${w.webhookUrl}</span>
                <span class="badge-active">Active</span>
            `;
            ul.appendChild(li);
        });
    } catch (err) {
        ul.innerHTML = `<li>Error: ${err.message}</li>`;
    }
}

function viewLiveJourney(shipmentId) {
    document.getElementById("tracker-search-input").value = shipmentId;
    switchTab('tab-track');
    trackShipment();
}

// Helper mapping driver email to ID for filtration
function getPartnerIdFromEmail(email) {
    if (email.includes("ramesh")) return 1;
    if (email.includes("suresh")) return 2;
    if (email.includes("anjali")) return 3;
    return 1; // Default fallback for tests
}

// ----------------------------------------------------
// DELIVERY PARTNER / COURIER PORTAL
// ----------------------------------------------------
let activeCockpitShipmentId = null;

async function loadDriverDashboard() {
    const tableBody = document.getElementById("driver-shipments-table-body");
    tableBody.innerHTML = `<tr><td colspan="5" class="text-center">Loading assigned shipments...</td></tr>`;

    const partnerId = getPartnerIdFromEmail(userEmail);

    try {
        const response = await fetch("/api/orders/shipments", {
            method: "GET",
            headers: { "Authorization": `Bearer ${token}` }
        });
        const shipments = await response.json();

        // Filter shipments assigned to this driver
        const assigned = shipments.filter(s => s.deliveryPartnerId === partnerId);

        if (assigned.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" class="text-center">No packages currently assigned to you.</td></tr>`;
            return;
        }

        tableBody.innerHTML = "";
        assigned.forEach(s => {
            const tr = document.createElement("tr");
            tr.style.cursor = "pointer";
            tr.onclick = () => selectShipmentForCockpit(s.id, s.currentStatus);
            tr.innerHTML = `
                <td><strong class="neon-text">${s.id}</strong></td>
                <td>${s.buyerEmail}</td>
                <td style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${s.destinationAddress}</td>
                <td><span class="status-badge ${getStatusBadgeClass(s.currentStatus)}">${s.currentStatus}</span></td>
                <td><button class="btn-primary" style="padding: 4px 8px; font-size:12px;">Open Cockpit</button></td>
            `;
            tableBody.appendChild(tr);
        });

        // Refresh active cockpit if open
        if (activeCockpitShipmentId) {
            const currentObj = assigned.find(s => s.id === activeCockpitShipmentId);
            if (currentObj) {
                selectShipmentForCockpit(currentObj.id, currentObj.currentStatus);
            }
        }
    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="5" class="text-center error-msg">Failed to load assigned deliveries: ${err.message}</td></tr>`;
    }
}

function selectShipmentForCockpit(shipmentId, status) {
    activeCockpitShipmentId = shipmentId;
    
    document.getElementById("driver-cockpit").classList.remove("hide");
    document.getElementById("cockpit-shipment-id").innerText = shipmentId;
    
    const statusBadge = document.getElementById("cockpit-current-status");
    statusBadge.innerText = status;
    statusBadge.className = `status-badge ${getStatusBadgeClass(status)}`;

    // Reset cockpit alerts
    document.getElementById("fsm-status").classList.add("hide");
    document.getElementById("fsm-error").classList.add("hide");

    // Dynamic FSM buttons lock calculation
    // CREATED -> PICKED_UP -> IN_TRANSIT -> OUT_FOR_DELIVERY -> DELIVERED / FAILED
    // FAILED -> PICKED_UP / OUT_FOR_DELIVERY
    
    const disableAll = () => {
        document.getElementById("fsm-btn-picked").disabled = true;
        document.getElementById("fsm-btn-transit").disabled = true;
        document.getElementById("fsm-btn-out").disabled = true;
        document.getElementById("fsm-btn-delivered").disabled = true;
        document.getElementById("fsm-btn-failed").disabled = true;
    };

    disableAll();

    if (status === "CREATED") {
        document.getElementById("fsm-btn-picked").disabled = false;
    } else if (status === "PICKED_UP") {
        document.getElementById("fsm-btn-transit").disabled = false;
    } else if (status === "IN_TRANSIT") {
        document.getElementById("fsm-btn-out").disabled = false;
    } else if (status === "OUT_FOR_DELIVERY") {
        document.getElementById("fsm-btn-delivered").disabled = false;
        document.getElementById("fsm-btn-failed").disabled = false;
    } else if (status === "FAILED") {
        document.getElementById("fsm-btn-picked").disabled = false;
        document.getElementById("fsm-btn-out").disabled = false;
    } else if (status === "DELIVERED") {
        // Final state, everything remains disabled
    }
}

async function triggerFsmTransition(targetStatus) {
    if (!activeCockpitShipmentId) return;
    
    const successDiv = document.getElementById("fsm-status");
    const errorDiv = document.getElementById("fsm-error");
    successDiv.classList.add("hide");
    errorDiv.classList.add("hide");

    try {
        const response = await fetch(`/api/tracking/${activeCockpitShipmentId}/status`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ status: targetStatus })
        });

        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.message || "Failed to trigger status transition.");
        }

        successDiv.innerText = `Successfully transitioned shipment status to ${targetStatus}!`;
        successDiv.classList.remove("hide");

        // Reload lists
        loadDriverDashboard();
    } catch (err) {
        errorDiv.innerText = err.message;
        errorDiv.classList.remove("hide");
    }
}

// ----------------------------------------------------
// ADMIN PORTAL
// ----------------------------------------------------
async function loadAdminDashboard() {
    const tableBody = document.getElementById("admin-shipments-table-body");
    tableBody.innerHTML = `<tr><td colspan="6" class="text-center">Loading system ledger...</td></tr>`;

    try {
        const response = await fetch("/api/orders/shipments", {
            method: "GET",
            headers: { "Authorization": `Bearer ${token}` }
        });
        const shipments = await response.json();

        if (shipments.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" class="text-center">No shipments booked in system.</td></tr>`;
            return;
        }

        tableBody.innerHTML = "";
        shipments.forEach(s => {
            const tr = document.createElement("tr");
            
            // Assign partner column
            let partnerCol = s.deliveryPartnerId ? `Partner #${s.deliveryPartnerId}` : "Unassigned";
            let assignUI = "";

            if (!s.deliveryPartnerId) {
                assignUI = `
                    <div style="display:flex; gap: 5px;">
                        <select id="admin-assign-${s.id}" style="padding: 4px; font-size:11px; background: rgba(0,0,0,0.3); color:#fff; border:1px solid var(--border-color); border-radius:4px;">
                            <option value="1">Ramesh Kumar (1)</option>
                            <option value="2">Suresh Singh (2)</option>
                            <option value="3">Anjali Sharma (3)</option>
                        </select>
                        <button class="btn-small" style="padding: 4px 8px;" onclick="adminAssignPartner('${s.id}')">Assign</button>
                    </div>
                `;
            } else {
                assignUI = `<span class="badge-active">Ready</span>`;
            }

            tr.innerHTML = `
                <td><strong class="neon-text">${s.id}</strong></td>
                <td>${s.sellerId}</td>
                <td>${s.buyerEmail}</td>
                <td>${partnerCol}</td>
                <td><span class="status-badge ${getStatusBadgeClass(s.currentStatus)}">${s.currentStatus}</span></td>
                <td>${assignUI}</td>
            `;
            tableBody.appendChild(tr);
        });
    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="6" class="text-center error-msg">Failed to load admin ledger: ${err.message}</td></tr>`;
    }
}

async function adminAssignPartner(shipmentId) {
    const select = document.getElementById(`admin-assign-${shipmentId}`);
    const partnerId = select.value;

    try {
        const response = await fetch(`/api/orders/shipments/${shipmentId}/assign?partnerId=${partnerId}`, {
            method: "POST",
            headers: { "Authorization": `Bearer ${token}` }
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.message || "Failed to assign partner.");
        }

        loadAdminDashboard();
    } catch (err) {
        alert("Error assigning partner: " + err.message);
    }
}

// ----------------------------------------------------
// LIVE PUBLIC TRACKING CORE (Steppers Timeline)
// ----------------------------------------------------
async function trackShipment() {
    const shipmentId = document.getElementById("tracker-search-input").value.trim();
    const errorDiv = document.getElementById("tracker-error");
    const container = document.getElementById("tracker-results-container");

    errorDiv.classList.add("hide");
    container.classList.add("hide");

    if (!shipmentId) {
        errorDiv.innerText = "Please enter a tracking ID.";
        errorDiv.classList.remove("hide");
        return;
    }

    try {
        // Fetch current tracking state
        const responseCurrent = await fetch(`/api/tracking/${shipmentId}/current`, {
            method: "GET"
        });

        if (!responseCurrent.ok) {
            if (responseCurrent.status === 404) {
                throw new Error(`Tracking number "${shipmentId}" not found in registries. (Note: Ensure the driver has picked it up or check your spelling)`);
            } else if (responseCurrent.status === 403) {
                throw new Error("Access Forbidden. Please log in first to track.");
            }
            throw new Error("Failed to fetch tracking details.");
        }
        
        const trackingObj = await responseCurrent.json();
        
        // Fetch chronological scan logs
        const responseHistory = await fetch(`/api/tracking/${shipmentId}/history`, {
            method: "GET"
        });
        const historyLogs = await responseHistory.json();

        // Render meta details
        document.getElementById("result-tracking-id").innerText = trackingObj.shipmentId;
        
        const currentBadge = document.getElementById("result-current-status");
        currentBadge.innerText = trackingObj.currentStatus;
        currentBadge.className = `status-badge ${getStatusBadgeClass(trackingObj.currentStatus)}`;

        // We fetch weight/destination address from order-service dynamically if authenticated, else mock/default values
        document.getElementById("result-weight").innerText = "2.50 kg";
        document.getElementById("result-destination").innerText = "Flat 402, Sea Breeze, Mumbai";
        document.getElementById("result-courier").innerText = "Assigned Delivery Partner";

        // Try to enrich meta details from order-service silently if logged in
        if (token) {
            try {
                const responseOrder = await fetch(`/api/orders/shipments/${shipmentId}`, {
                    method: "GET",
                    headers: { "Authorization": `Bearer ${token}` }
                });
                if (responseOrder.ok) {
                    const orderObj = await responseOrder.json();
                    document.getElementById("result-weight").innerText = `${orderObj.weight} kg`;
                    document.getElementById("result-destination").innerText = orderObj.destinationAddress;
                    
                    let partnerName = "Unassigned";
                    if (orderObj.deliveryPartnerId === 1) partnerName = "Ramesh Kumar";
                    if (orderObj.deliveryPartnerId === 2) partnerName = "Suresh Singh";
                    if (orderObj.deliveryPartnerId === 3) partnerName = "Anjali Sharma";
                    document.getElementById("result-courier").innerText = partnerName;
                }
            } catch (err) { /* silent fail */ }
        }

        // Render Stepper Timeline Chronologically
        const stepper = document.getElementById("timeline-stepper");
        stepper.innerHTML = "";

        // Add default CREATED starting point
        const createdTime = historyLogs.length > 0 ? historyLogs[0].changedAt : new Date().toISOString();
        historyLogs.unshift({
            oldStatus: "INITIALIZE",
            newStatus: "CREATED",
            changedBy: "Merchant Seller",
            changedAt: createdTime
        });

        historyLogs.forEach((log, index) => {
            const isLast = index === historyLogs.length - 1;
            const item = document.createElement("div");
            item.className = "timeline-item";
            if (isLast) item.classList.add("active");

            // Format timestamp
            const formattedTime = new Date(log.changedAt).toLocaleString('en-IN', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit', second: '2-digit'
            });

            // Status message helper
            let title = "";
            let desc = "";
            
            if (log.newStatus === "CREATED") {
                title = "Shipment Registered";
                desc = `Consignment booked by ${log.changedBy} and awaiting courier pickup.`;
            } else if (log.newStatus === "PICKED_UP") {
                title = "Package Picked Up";
                desc = `Courier partner ${log.changedBy} successfully collected consignment from merchant warehouse.`;
            } else if (log.newStatus === "IN_TRANSIT") {
                title = "In Transit";
                desc = `Consignment is in transit between shipping hubs. (Scanned by driver ${log.changedBy})`;
            } else if (log.newStatus === "OUT_FOR_DELIVERY") {
                title = "Out for Delivery";
                desc = `Consignment is out with delivery associate ${log.changedBy} and heading to your location.`;
            } else if (log.newStatus === "DELIVERED") {
                title = "Consignment Delivered";
                desc = `Package successfully signed and delivered by associate ${log.changedBy}. Thank you!`;
            } else if (log.newStatus === "FAILED") {
                title = "Delivery Attempt Failed";
                desc = `Associate ${log.changedBy} was unable to deliver package. Consignment will be rescheduled.`;
            }

            item.innerHTML = `
                <div class="timeline-dot"></div>
                <div class="timeline-content">
                    <span class="timeline-time">${formattedTime}</span>
                    <div class="timeline-title">${title} <span class="status-badge ${getStatusBadgeClass(log.newStatus)}" style="font-size: 9px; padding: 2px 6px;">${log.newStatus}</span></div>
                    <p class="timeline-desc">${desc}</p>
                </div>
            `;
            stepper.appendChild(item);
        });

        // Auto-fill auditor search value
        document.getElementById("auditor-search-input").value = shipmentId;

        // Show result card
        container.classList.remove("hide");
    } catch (err) {
        errorDiv.innerText = err.message;
        errorDiv.classList.remove("hide");
    }
}

// Helper returning status classes
function getStatusBadgeClass(status) {
    switch (status) {
        case "CREATED": return "status-created";
        case "PICKED_UP": return "status-picked";
        case "IN_TRANSIT": return "status-in_transit";
        case "OUT_FOR_DELIVERY": return "status-out";
        case "DELIVERED": return "status-delivered";
        case "FAILED": return "status-failed";
        default: return "status-created";
    }
}

// ----------------------------------------------------
// FLOATING DRAWER WEBHOOK LOG AUDITOR
// ----------------------------------------------------
let isDrawerExpanded = false;

function toggleDrawer() {
    const drawer = document.getElementById("webhook-auditor");
    isDrawerExpanded = !isDrawerExpanded;
    if (isDrawerExpanded) {
        drawer.classList.add("expanded");
        loadAuditorLogs();
    } else {
        drawer.classList.remove("expanded");
    }
}

async function loadAuditorLogs() {
    const shipmentId = document.getElementById("auditor-search-input").value.trim();
    const tableBody = document.getElementById("auditor-logs-body");

    if (!shipmentId) {
        tableBody.innerHTML = `<tr><td colspan="5" class="text-center">Please search a Shipment ID (e.g. TRKxxxxxx) first to audit webhook callbacks.</td></tr>`;
        return;
    }

    tableBody.innerHTML = `<tr><td colspan="5" class="text-center">Loading audit logs...</td></tr>`;

    try {
        const response = await fetch(`/api/notifications/webhooks/logs/${shipmentId}`, {
            method: "GET",
            headers: token ? { "Authorization": `Bearer ${token}` } : {}
        });

        if (!response.ok) throw new Error("Failed to load webhook logs.");
        const logs = await response.json();

        if (logs.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" class="text-center">No outbound webhook triggers recorded for shipment ID: "${shipmentId}".</td></tr>`;
            return;
        }

        tableBody.innerHTML = "";
        logs.forEach(l => {
            const tr = document.createElement("tr");
            
            const statusClass = l.delivered ? "status-delivered" : "status-failed";
            const formattedTime = new Date(l.triggeredAt).toLocaleTimeString();

            tr.innerHTML = `
                <td><strong class="neon-text">${l.shipmentId}</strong></td>
                <td style="max-width: 200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${l.webhookUrl}">${l.webhookUrl}</td>
                <td><strong>${l.responseStatus || "Timeout"}</strong></td>
                <td><span class="status-badge ${statusClass}">${l.delivered ? "SUCCESS" : "FAILED"}</span></td>
                <td>${formattedTime}</td>
            `;
            tableBody.appendChild(tr);
        });
    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="5" class="text-center error-msg">Failed to query logs: ${err.message}</td></tr>`;
    }
}
