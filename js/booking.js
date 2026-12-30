(function () {
  "use strict";

  const config = window.CAB_CONFIG || {};
  const scriptUrl = (config.GOOGLE_SCRIPT_URL || "").trim();
  const isConfigured = scriptUrl.startsWith("https://script.google.com/");

  const form = document.getElementById("bookingForm");
  const bookingCard = document.getElementById("bookingCard");
  const confirmationCard = document.getElementById("confirmationCard");
  const configWarning = document.getElementById("configWarning");
  const errorBanner = document.getElementById("formErrorBanner");
  const submitBtn = document.getElementById("submitBtn");
  const submitLabel = submitBtn.querySelector(".btn-label");
  const submitSpinner = submitBtn.querySelector(".spinner");

  const returnDateGroup = document.getElementById("returnDateGroup");
  const flightGroup = document.getElementById("flightGroup");
  const rentalPackageGroup = document.getElementById("rentalPackageGroup");
  const pickupDateInput = document.getElementById("pickupDate");
  const pickupTimeInput = document.getElementById("pickupTime");
  const returnDateInput = document.getElementById("returnDate");

  const confirmHeading = document.getElementById("confirmHeading");
  const confirmSubtitle = document.getElementById("confirmSubtitle");
  const confirmBookingId = document.getElementById("confirmBookingId");
  const confirmSummary = document.getElementById("confirmSummary");
  const copySummaryBtn = document.getElementById("copySummaryBtn");
  const whatsappShareBtn = document.getElementById("whatsappShareBtn");
  const newBookingBtn = document.getElementById("newBookingBtn");

  let lastSummaryText = "";

  // Apply branding from config
  const brandName = config.BUSINESS_NAME || "QuickRide Cabs";
  document.getElementById("businessName").textContent = brandName;
  document.getElementById("footerBrand").textContent = brandName;
  document.title = `${brandName} — Cab Booking Form`;
  document.getElementById("footerYear").textContent = String(new Date().getFullYear());

  if (config.SUPPORT_PHONE) {
    const callLink = document.getElementById("headerCallLink");
    callLink.href = `tel:${config.SUPPORT_PHONE.replace(/\s+/g, "")}`;
    callLink.classList.remove("hidden");
  }

  if (!isConfigured) {
    configWarning.classList.remove("hidden");
  }

  function toLocalDateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function initDateDefaults() {
    const now = new Date();
    const todayStr = toLocalDateString(now);
    pickupDateInput.min = todayStr;
    returnDateInput.min = todayStr;

    if (!pickupDateInput.value) {
      pickupDateInput.value = todayStr;
    }

    if (!pickupTimeInput.value) {
      const plusOneHour = new Date(now.getTime() + 60 * 60 * 1000);
      const hh = String(plusOneHour.getHours()).padStart(2, "0");
      const mm = plusOneHour.getMinutes() < 30 ? "00" : "30";
      pickupTimeInput.value = `${hh}:${mm}`;
    }
  }

  function getSelectedRadio(name) {
    const checked = form.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : "";
  }

  function updateConditionalFields() {
    const tripType = getSelectedRadio("tripType");
    const isRoundTrip = tripType === "Round Trip";
    const isAirport = tripType === "Airport Transfer";
    const isLocal = tripType === "Local Rental";

    returnDateGroup.classList.toggle("hidden", !isRoundTrip);
    returnDateInput.required = isRoundTrip;
    if (isRoundTrip && pickupDateInput.value) {
      returnDateInput.min = pickupDateInput.value;
    }

    flightGroup.classList.toggle("hidden", !isAirport);
    rentalPackageGroup.classList.toggle("hidden", !isLocal);
  }

  function clearErrors() {
    errorBanner.classList.add("hidden");
    errorBanner.textContent = "";
    form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
    form.querySelectorAll(".field-error").forEach((el) => {
      el.textContent = "";
    });
  }

  function setFieldError(fieldId, message) {
    const input = document.getElementById(fieldId);
    const errEl = form.querySelector(`[data-error-for="${fieldId}"]`);
    if (input) input.classList.add("invalid");
    if (errEl) errEl.textContent = message;
  }

  function showBannerError(message) {
    errorBanner.textContent = message;
    errorBanner.classList.remove("hidden");
    errorBanner.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function collectPayload() {
    const tripType = getSelectedRadio("tripType");
    return {
      action: "createBooking",
      customerName: form.customerName.value.trim(),
      phone: form.phone.value.trim(),
      altPhone: form.altPhone.value.trim(),
      email: form.email.value.trim(),
      tripType: tripType,
      pickupLocation: form.pickupLocation.value.trim(),
      dropLocation: form.dropLocation.value.trim(),
      pickupDate: form.pickupDate.value,
      pickupTime: form.pickupTime.value,
      returnDate: tripType === "Round Trip" ? form.returnDate.value : "",
      returnTime: tripType === "Round Trip" ? form.returnTime.value : "",
      flightNumber: tripType === "Airport Transfer" ? form.flightNumber.value.trim() : "",
      rentalPackage: tripType === "Local Rental" ? form.rentalPackage.value : "",
      cabType: getSelectedRadio("cabType"),
      passengers: form.passengers.value,
      luggage: form.luggage.value,
      paymentMode: form.paymentMode.value,
      notes: form.notes.value.trim(),
      sourceUrl: window.location.href
    };
  }

  function validatePayload(data) {
    let valid = true;

    if (data.customerName.length < 2) {
      setFieldError("customerName", "Please enter your full name.");
      valid = false;
    }

    const digits = data.phone.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
      setFieldError("phone", "Please enter a valid mobile number (8–15 digits).");
      valid = false;
    }

    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      setFieldError("email", "Please enter a valid email address.");
      valid = false;
    }

    if (data.pickupLocation.length < 4) {
      setFieldError("pickupLocation", "Please enter a complete pickup address or landmark.");
      valid = false;
    }

    if (data.dropLocation.length < 3) {
      setFieldError("dropLocation", "Please enter a drop location or destination.");
      valid = false;
    }

    if (!data.pickupDate) {
      setFieldError("pickupDate", "Please choose a pickup date.");
      valid = false;
    } else {
      const todayStr = toLocalDateString(new Date());
      if (data.pickupDate < todayStr) {
        setFieldError("pickupDate", "Pickup date cannot be in the past.");
        valid = false;
      }
    }

    if (!data.pickupTime) {
      setFieldError("pickupTime", "Please choose a pickup time.");
      valid = false;
    }

    if (data.tripType === "Round Trip") {
      if (!data.returnDate) {
        setFieldError("returnDate", "Please choose a return date for your round trip.");
        valid = false;
      } else if (data.pickupDate && data.returnDate < data.pickupDate) {
        setFieldError("returnDate", "Return date cannot be before pickup date.");
        valid = false;
      }
    }

    return valid;
  }

  function setSubmitting(submitting) {
    submitBtn.disabled = submitting;
    submitLabel.textContent = submitting ? "Saving Booking..." : "Confirm & Submit Booking";
    submitSpinner.classList.toggle("hidden", !submitting);
  }

  function generateDemoBookingId() {
    const now = new Date();
    const datePart = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("");
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `DEMO-${datePart}-${rand}`;
  }

  function renderSummary(bookingId, data, isDemo) {
    confirmHeading.textContent = isDemo ? "Demo Booking Preview" : "Booking Received!";
    confirmSubtitle.textContent = isDemo
      ? "Google Apps Script URL is not connected yet, so nothing was saved to Google Drive. Connect js/config.js to save live bookings."
      : "Thank you! Your cab booking is saved to our system. Our team will confirm driver details shortly.";

    confirmBookingId.textContent = bookingId;

    const rows = [
      ["Customer", `${data.customerName} (${data.phone})`],
      ["Trip Type", data.tripType],
      ["Pickup", data.pickupLocation],
      ["Drop", data.dropLocation],
      ["Pickup Time", `${data.pickupDate} at ${data.pickupTime}`]
    ];

    if (data.returnDate) {
      rows.push(["Return", `${data.returnDate}${data.returnTime ? " at " + data.returnTime : ""}`]);
    }
    if (data.flightNumber) {
      rows.push(["Flight / Terminal", data.flightNumber]);
    }
    if (data.rentalPackage) {
      rows.push(["Package", data.rentalPackage]);
    }

    rows.push(
      ["Vehicle", data.cabType],
      ["Passengers / Luggage", `${data.passengers} • ${data.luggage}`],
      ["Payment", data.paymentMode]
    );

    if (data.notes) {
      rows.push(["Notes", data.notes]);
    }

    confirmSummary.replaceChildren();
    rows.forEach(([label, value]) => {
      const row = document.createElement("div");
      row.className = "summary-row";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      row.appendChild(dt);
      row.appendChild(dd);
      confirmSummary.appendChild(row);
    });

    lastSummaryText = [
      `${brandName} — Booking Confirmation`,
      `Booking ID: ${bookingId}`,
      ...rows.map(([k, v]) => `${k}: ${v}`)
    ].join("\n");

    const waNumber = (config.WHATSAPP_NUMBER || "").replace(/\D/g, "");
    if (waNumber) {
      whatsappShareBtn.href = `https://wa.me/${waNumber}?text=${encodeURIComponent(lastSummaryText)}`;
      whatsappShareBtn.classList.remove("hidden");
    } else {
      whatsappShareBtn.classList.add("hidden");
    }

    bookingCard.classList.add("hidden");
    confirmationCard.classList.remove("hidden");
    confirmationCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submitToGoogleAppsScript(payload) {
    // Content-Type: text/plain avoids CORS preflight (OPTIONS) requests,
    // which Google Apps Script Web Apps do not support.
    const response = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status}`);
    }

    const result = await response.json();
    if (!result || result.status !== "success") {
      throw new Error((result && result.message) || "Could not save booking. Please try again.");
    }
    return result;
  }

  form.addEventListener("change", (event) => {
    if (event.target.name === "tripType" || event.target.id === "pickupDate") {
      updateConditionalFields();
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();

    const payload = collectPayload();
    if (!validatePayload(payload)) {
      const firstInvalid = form.querySelector(".invalid");
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    setSubmitting(true);
    try {
      if (!isConfigured) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        renderSummary(generateDemoBookingId(), payload, true);
        return;
      }

      const result = await submitToGoogleAppsScript(payload);
      renderSummary(result.bookingId || "CONFIRMED", payload, false);
    } catch (err) {
      showBannerError(
        `Unable to submit your booking right now (${err.message}). Please check your internet connection or contact us directly.`
      );
    } finally {
      setSubmitting(false);
    }
  });

  copySummaryBtn.addEventListener("click", async () => {
    if (!lastSummaryText) return;
    try {
      await navigator.clipboard.writeText(lastSummaryText);
      const original = copySummaryBtn.textContent;
      copySummaryBtn.textContent = "Copied!";
      setTimeout(() => {
        copySummaryBtn.textContent = original;
      }, 1800);
    } catch {
      copySummaryBtn.textContent = "Copy manually";
    }
  });

  newBookingBtn.addEventListener("click", () => {
    form.reset();
    clearErrors();
    initDateDefaults();
    updateConditionalFields();
    confirmationCard.classList.add("hidden");
    bookingCard.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  initDateDefaults();
  updateConditionalFields();
})();
