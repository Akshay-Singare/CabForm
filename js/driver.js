(function () {
  "use strict";

  const SESSION_KEY = "cab_driver_pin_session";
  const STATUS_OPTIONS = ["New", "Assigned", "On the way", "Completed", "Cancelled"];

  const config = window.CAB_CONFIG || {};
  const scriptUrl = (config.GOOGLE_SCRIPT_URL || "").trim();
  const isConfigured = scriptUrl.startsWith("https://script.google.com/");

  const configWarning = document.getElementById("driverConfigWarning");
  const loginCard = document.getElementById("loginCard");
  const loginForm = document.getElementById("loginForm");
  const driverPinInput = document.getElementById("driverPin");
  const loginBtn = document.getElementById("loginBtn");
  const loginLabel = loginBtn.querySelector(".btn-label");
  const loginSpinner = loginBtn.querySelector(".spinner");
  const loginError = document.getElementById("loginError");
  const logoutBtn = document.getElementById("logoutBtn");

  const dashboardSection = document.getElementById("dashboardSection");
  const refreshBtn = document.getElementById("refreshBtn");
  const searchInput = document.getElementById("searchInput");
  const statusFilter = document.getElementById("statusFilter");
  const bookingCountText = document.getElementById("bookingCountText");
  const errorBanner = document.getElementById("driverErrorBanner");
  const bookingsEmpty = document.getElementById("bookingsEmpty");
  const bookingsList = document.getElementById("bookingsList");

  const brandName = config.BUSINESS_NAME || "QuickRide Cabs";
  document.getElementById("driverBrandName").textContent = brandName;
  document.getElementById("driverFooterYear").textContent = String(new Date().getFullYear());

  let activePin = sessionStorage.getItem(SESSION_KEY) || "";
  let allBookings = [];

  if (!isConfigured) {
    configWarning.classList.remove("hidden");
  }

  function statusClass(status) {
    const slug = String(status || "New")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    return `status-badge status-${slug}`;
  }

  function makeMapsUrl(address) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || "")}`;
  }

  function makeWhatsAppUrl(phone, booking) {
    const digits = String(phone || "").replace(/\D/g, "");
    const message = [
      `Hello ${booking.customerName},`,
      `This is your driver update from ${brandName}.`,
      `Booking ID: ${booking.bookingId}`,
      `Pickup: ${booking.pickupDate} ${booking.pickupTime} — ${booking.pickupLocation}`,
      `Drop: ${booking.dropLocation}`
    ].join("\n");
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  function showDashboardError(msg) {
    if (!msg) {
      errorBanner.classList.add("hidden");
      errorBanner.textContent = "";
      return;
    }
    errorBanner.textContent = msg;
    errorBanner.classList.remove("hidden");
  }

  function setLoginLoading(loading) {
    loginBtn.disabled = loading;
    loginLabel.textContent = loading ? "Checking PIN..." : "View Bookings";
    loginSpinner.classList.toggle("hidden", !loading);
  }

  async function fetchBookings(pin) {
    if (!isConfigured) {
      throw new Error("GOOGLE_SCRIPT_URL is not configured in js/config.js.");
    }
    // Use POST with text/plain so the PIN is sent in the body (not the URL)
    // and Google Apps Script handles it without a CORS preflight request.
    const response = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "getBookings",
        pin: pin
      })
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || data.status !== "success") {
      throw new Error((data && data.message) || "Invalid PIN or access denied.");
    }
    return Array.isArray(data.bookings) ? data.bookings : [];
  }

  async function updateBookingStatus(bookingId, newStatus) {
    const response = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "updateStatus",
        pin: activePin,
        bookingId: bookingId,
        status: newStatus
      })
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || data.status !== "success") {
      throw new Error((data && data.message) || "Failed to update status.");
    }
  }

  function createDetailBlock(label, value) {
    const block = document.createElement("div");
    block.className = "detail-block";

    const lbl = document.createElement("span");
    lbl.className = "detail-label";
    lbl.textContent = label;

    const val = document.createElement("span");
    val.textContent = value || "—";

    block.appendChild(lbl);
    block.appendChild(val);
    return block;
  }

  function createChipLink(text, href, className) {
    const a = document.createElement("a");
    a.className = className || "action-chip";
    a.href = href;
    a.textContent = text;
    if (href.startsWith("https://")) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    return a;
  }

  function renderBookings() {
    const query = searchInput.value.trim().toLowerCase();
    const filter = statusFilter.value;

    const filtered = allBookings.filter((b) => {
      const matchesStatus = filter === "ALL" || (b.bookingStatus || "New") === filter;
      if (!matchesStatus) return false;
      if (!query) return true;
      const haystack = [
        b.bookingId,
        b.customerName,
        b.phone,
        b.pickupLocation,
        b.dropLocation,
        b.cabType,
        b.driverName
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    bookingCountText.textContent = `${filtered.length} ${filtered.length === 1 ? "ride" : "rides"} shown`;
    bookingsList.replaceChildren();
    bookingsEmpty.classList.toggle("hidden", filtered.length > 0);

    filtered.forEach((booking) => {
      const card = document.createElement("article");
      card.className = "card booking-item";

      // Head
      const head = document.createElement("div");
      head.className = "booking-item-head";

      const titleWrap = document.createElement("div");
      titleWrap.className = "booking-item-title";
      const nameEl = document.createElement("strong");
      nameEl.textContent = booking.customerName || "Unknown Customer";
      const idEl = document.createElement("span");
      idEl.className = "booking-id-tag";
      idEl.textContent = `${booking.bookingId || ""} • ${booking.tripType || "Ride"}`;
      titleWrap.appendChild(nameEl);
      titleWrap.appendChild(idEl);

      const badge = document.createElement("span");
      const currentStatus = booking.bookingStatus || "New";
      badge.className = statusClass(currentStatus);
      badge.textContent = currentStatus;

      head.appendChild(titleWrap);
      head.appendChild(badge);
      card.appendChild(head);

      // Details grid
      const grid = document.createElement("div");
      grid.className = "booking-details-grid";
      grid.appendChild(createDetailBlock("Pickup Date & Time", `${booking.pickupDate || ""} ${booking.pickupTime || ""}`.trim()));
      grid.appendChild(createDetailBlock("Vehicle & Passengers", `${booking.cabType || ""} • ${booking.passengers || ""} pax`));
      grid.appendChild(createDetailBlock("Pickup Location", booking.pickupLocation));
      grid.appendChild(createDetailBlock("Drop Location", booking.dropLocation));
      grid.appendChild(createDetailBlock("Phone", booking.phone));
      grid.appendChild(createDetailBlock("Payment / Luggage", `${booking.paymentMode || "—"} • ${booking.luggage || "—"}`));

      if (booking.returnDate) {
        grid.appendChild(createDetailBlock("Return", `${booking.returnDate} ${booking.returnTime || ""}`.trim()));
      }
      if (booking.flightNumber) {
        grid.appendChild(createDetailBlock("Flight / Terminal", booking.flightNumber));
      }
      if (booking.rentalPackage) {
        grid.appendChild(createDetailBlock("Rental Package", booking.rentalPackage));
      }
      if (booking.notes) {
        grid.appendChild(createDetailBlock("Notes", booking.notes));
      }
      card.appendChild(grid);

      // Actions
      const actions = document.createElement("div");
      actions.className = "booking-item-actions";

      const links = document.createElement("div");
      links.className = "quick-links";
      if (booking.phone) {
        const cleanPhone = String(booking.phone).replace(/\s+/g, "");
        links.appendChild(createChipLink("Call", `tel:${cleanPhone}`));
        links.appendChild(createChipLink("WhatsApp", makeWhatsAppUrl(booking.phone, booking), "action-chip whatsapp"));
      }
      if (booking.pickupLocation) {
        links.appendChild(createChipLink("Pickup Map", makeMapsUrl(booking.pickupLocation)));
      }
      if (booking.dropLocation) {
        links.appendChild(createChipLink("Drop Map", makeMapsUrl(booking.dropLocation)));
      }

      const statusControl = document.createElement("div");
      statusControl.className = "status-control";
      const statusLabel = document.createElement("label");
      statusLabel.textContent = "Status:";
      const select = document.createElement("select");
      STATUS_OPTIONS.forEach((opt) => {
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt;
        if (opt === currentStatus) o.selected = true;
        select.appendChild(o);
      });

      select.addEventListener("change", async () => {
        const chosen = select.value;
        select.disabled = true;
        showDashboardError("");
        try {
          await updateBookingStatus(booking.bookingId, chosen);
          booking.bookingStatus = chosen;
          badge.className = statusClass(chosen);
          badge.textContent = chosen;
        } catch (err) {
          showDashboardError(`Could not update ${booking.bookingId}: ${err.message}`);
          select.value = booking.bookingStatus || "New";
        } finally {
          select.disabled = false;
        }
      });

      statusControl.appendChild(statusLabel);
      statusControl.appendChild(select);
      actions.appendChild(links);
      actions.appendChild(statusControl);
      card.appendChild(actions);

      bookingsList.appendChild(card);
    });
  }

  function showDashboard() {
    loginCard.classList.add("hidden");
    dashboardSection.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");
  }

  function showLogin() {
    activePin = "";
    allBookings = [];
    sessionStorage.removeItem(SESSION_KEY);
    dashboardSection.classList.add("hidden");
    logoutBtn.classList.add("hidden");
    loginCard.classList.remove("hidden");
    driverPinInput.value = "";
  }

  async function loadDashboardWithPin(pin) {
    showDashboardError("");
    const bookings = await fetchBookings(pin);
    activePin = pin;
    allBookings = bookings;
    sessionStorage.setItem(SESSION_KEY, pin);
    showDashboard();
    renderBookings();
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.classList.add("hidden");
    const pin = driverPinInput.value.trim();
    if (!pin) {
      loginError.textContent = "Please enter your access PIN.";
      loginError.classList.remove("hidden");
      return;
    }

    setLoginLoading(true);
    try {
      await loadDashboardWithPin(pin);
    } catch (err) {
      loginError.textContent = err.message;
      loginError.classList.remove("hidden");
    } finally {
      setLoginLoading(false);
    }
  });

  refreshBtn.addEventListener("click", async () => {
    if (!activePin) return;
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
    try {
      await loadDashboardWithPin(activePin);
    } catch (err) {
      showDashboardError(`Refresh failed: ${err.message}`);
    } finally {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  });

  logoutBtn.addEventListener("click", showLogin);
  searchInput.addEventListener("input", renderBookings);
  statusFilter.addEventListener("change", renderBookings);

  // Auto-restore session if user already signed in during this browser tab session
  if (activePin && isConfigured) {
    loadDashboardWithPin(activePin).catch(() => {
      showLogin();
    });
  }
})();
