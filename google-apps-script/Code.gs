/**
 * Google Apps Script Backend for Cab Booking Form
 * ------------------------------------------------
 * Paste this file into your Google Sheet:
 *   Extensions -> Apps Script -> Code.gs -> Save -> Deploy -> New deployment -> Web app
 *   - Execute as: Me
 *   - Who has access: Anyone
 *
 * Security Setup (IMPORTANT):
 *   In Apps Script, open Project Settings (gear icon) -> Script Properties -> Add property:
 *     - ADMIN_PIN      : Strong PIN to view/manage ALL bookings (e.g., "CabAdmin@2026")
 *     - DRIVER_PINS    : (Optional) JSON map of driver PIN -> Driver Code, e.g.:
 *                        {"1111":"D01","2222":"D02"}
 *                        If set, each driver only sees rides where "Assigned Driver Code" matches.
 *     - ADMIN_EMAIL    : (Optional) Your email address to receive instant booking alerts.
 *     - DRIVE_FOLDER_ID: (Optional) Google Drive folder ID to also save a .txt receipt file per booking.
 */

const SHEET_NAME = "Bookings";
const ALLOWED_STATUSES = ["New", "Assigned", "On the way", "Completed", "Cancelled"];

const HEADERS = [
  "Booking ID",
  "Submitted At",
  "Booking Status",
  "Customer Name",
  "Phone",
  "Alternate Phone",
  "Email",
  "Trip Type",
  "Pickup Location",
  "Drop Location",
  "Pickup Date",
  "Pickup Time",
  "Return Date",
  "Return Time",
  "Flight / Terminal",
  "Rental Package",
  "Cab Type",
  "Passengers",
  "Luggage",
  "Payment Mode",
  "Notes",
  "Assigned Driver Code",
  "Driver Name",
  "Driver Phone",
  "Source URL"
];

/**
 * Friendly health check when opening the Web App URL directly in a browser.
 */
function doGet() {
  return jsonResponse({
    status: "ok",
    service: "Cab Booking API",
    message: "Endpoint is active. Use POST requests from the booking form or driver portal."
  });
}

/**
 * Main handler for form submissions, driver login/fetch, and status updates.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ status: "error", message: "Empty request body." });
    }

    const data = JSON.parse(e.postData.contents);
    const action = String(data.action || "createBooking");

    if (action === "createBooking") {
      return handleCreateBooking(data);
    }

    if (action === "getBookings") {
      return handleGetBookings(data);
    }

    if (action === "updateStatus") {
      return handleUpdateStatus(data);
    }

    return jsonResponse({ status: "error", message: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.message || String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}

/**
 * Ensures the Bookings sheet exists with a formatted header row.
 */
function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange
      .setFontWeight("bold")
      .setBackground("#111827")
      .setFontColor("#FCD34D");
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, HEADERS.length);
  }

  return sheet;
}

/**
 * Prevents spreadsheet formula injection (and keeps phone numbers like +91... clean).
 */
function sanitizeCell(value) {
  const str = String(value == null ? "" : value).trim();
  if (!str) return "";
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function generateBookingId() {
  const tz = Session.getScriptTimeZone() || "Asia/Kolkata";
  const datePart = Utilities.formatDate(new Date(), tz, "yyyyMMdd");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let rand = "";
  for (let i = 0; i < 4; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return "CAB-" + datePart + "-" + rand;
}

function handleCreateBooking(data) {
  const customerName = String(data.customerName || "").trim();
  const phone = String(data.phone || "").trim();
  const pickupLocation = String(data.pickupLocation || "").trim();
  const dropLocation = String(data.dropLocation || "").trim();
  const pickupDate = String(data.pickupDate || "").trim();
  const pickupTime = String(data.pickupTime || "").trim();

  if (!customerName || !phone || !pickupLocation || !dropLocation || !pickupDate || !pickupTime) {
    return jsonResponse({ status: "error", message: "Please fill all required booking fields." });
  }

  const sheet = getOrCreateSheet();
  const tz = Session.getScriptTimeZone() || "Asia/Kolkata";
  const nowStr = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd HH:mm:ss");
  const bookingId = generateBookingId();

  const row = [
    bookingId,
    nowStr,
    "New",
    sanitizeCell(customerName),
    sanitizeCell(phone),
    sanitizeCell(data.altPhone),
    sanitizeCell(data.email),
    sanitizeCell(data.tripType || "One-Way"),
    sanitizeCell(pickupLocation),
    sanitizeCell(dropLocation),
    sanitizeCell(pickupDate),
    sanitizeCell(pickupTime),
    sanitizeCell(data.returnDate),
    sanitizeCell(data.returnTime),
    sanitizeCell(data.flightNumber),
    sanitizeCell(data.rentalPackage),
    sanitizeCell(data.cabType),
    sanitizeCell(data.passengers),
    sanitizeCell(data.luggage),
    sanitizeCell(data.paymentMode),
    sanitizeCell(data.notes),
    "", // Assigned Driver Code (fill in sheet to restrict per-driver visibility)
    "", // Driver Name
    "", // Driver Phone
    sanitizeCell(data.sourceUrl)
  ];

  sheet.appendRow(row);

  const props = PropertiesService.getScriptProperties();

  // Optional: also save an individual .txt receipt inside a Google Drive folder
  const folderId = (props.getProperty("DRIVE_FOLDER_ID") || "").trim();
  if (folderId) {
    try {
      const folder = DriveApp.getFolderById(folderId);
      const summary = [
        "Booking ID: " + bookingId,
        "Submitted At: " + nowStr,
        "Customer: " + customerName,
        "Phone: " + phone,
        "Trip Type: " + (data.tripType || "One-Way"),
        "Pickup: " + pickupLocation,
        "Drop: " + dropLocation,
        "Pickup Date & Time: " + pickupDate + " " + pickupTime,
        "Return: " + (data.returnDate ? data.returnDate + " " + (data.returnTime || "") : "N/A"),
        "Flight / Terminal: " + (data.flightNumber || "N/A"),
        "Package: " + (data.rentalPackage || "N/A"),
        "Cab Type: " + (data.cabType || ""),
        "Passengers: " + (data.passengers || ""),
        "Luggage: " + (data.luggage || ""),
        "Payment: " + (data.paymentMode || ""),
        "Notes: " + (data.notes || "")
      ].join("\n");
      folder.createFile(bookingId + ".txt", summary, MimeType.PLAIN_TEXT);
    } catch (driveErr) {
      Logger.log("Drive receipt save failed: " + driveErr);
    }
  }

  // Optional: email alert to business owner
  const adminEmail = (props.getProperty("ADMIN_EMAIL") || "").trim();
  if (adminEmail) {
    try {
      MailApp.sendEmail({
        to: adminEmail,
        subject: "New Cab Booking: " + bookingId + " (" + customerName + ")",
        body:
          "New booking received!\n\n" +
          "Booking ID: " + bookingId + "\n" +
          "Customer: " + customerName + "\n" +
          "Phone: " + phone + "\n" +
          "Trip: " + (data.tripType || "") + "\n" +
          "Pickup: " + pickupLocation + "\n" +
          "Drop: " + dropLocation + "\n" +
          "When: " + pickupDate + " at " + pickupTime + "\n" +
          "Cab: " + (data.cabType || "") + " (" + (data.passengers || "") + " pax)\n" +
          "Notes: " + (data.notes || "—") + "\n\n" +
          "Open Google Sheet: " + SpreadsheetApp.getActiveSpreadsheet().getUrl()
      });
    } catch (mailErr) {
      Logger.log("Admin email failed: " + mailErr);
    }
  }

  return jsonResponse({
    status: "success",
    bookingId: bookingId,
    message: "Booking saved successfully."
  });
}

/**
 * Verifies ADMIN_PIN or DRIVER_PINS from Script Properties.
 * Returns { role: "admin" | "driver", driverCode: string } or null if denied.
 */
function authenticatePin(submittedPin) {
  const pin = String(submittedPin || "").trim();
  if (!pin) return null;

  const props = PropertiesService.getScriptProperties();
  const adminPin = (props.getProperty("ADMIN_PIN") || "").trim();

  if (adminPin && pin === adminPin) {
    return { role: "admin", driverCode: "" };
  }

  const rawDriverPins = (props.getProperty("DRIVER_PINS") || "").trim();
  if (rawDriverPins) {
    try {
      const map = JSON.parse(rawDriverPins);
      if (map && typeof map === "object" && Object.prototype.hasOwnProperty.call(map, pin)) {
        return { role: "driver", driverCode: String(map[pin] || "").trim() };
      }
    } catch (err) {
      Logger.log("Invalid DRIVER_PINS JSON: " + err);
    }
  }

  return null;
}

function handleGetBookings(data) {
  const auth = authenticatePin(data.pin);
  if (!auth) {
    return jsonResponse({
      status: "error",
      message: "Invalid PIN. Set ADMIN_PIN (or DRIVER_PINS) in Apps Script -> Project Settings -> Script Properties."
    });
  }

  const sheet = getOrCreateSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return jsonResponse({ status: "success", role: auth.role, bookings: [] });
  }

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
  const bookings = [];

  // Return newest bookings first
  for (let i = values.length - 1; i >= 0; i--) {
    const r = values[i];
    const assignedCode = String(r[21] || "").trim();

    // If signed in as an individual driver, only return rides assigned to them
    if (auth.role === "driver" && assignedCode !== auth.driverCode) {
      continue;
    }

    bookings.push({
      bookingId: r[0],
      submittedAt: r[1],
      bookingStatus: r[2] || "New",
      customerName: r[3],
      phone: r[4],
      altPhone: r[5],
      email: r[6],
      tripType: r[7],
      pickupLocation: r[8],
      dropLocation: r[9],
      pickupDate: r[10],
      pickupTime: r[11],
      returnDate: r[12],
      returnTime: r[13],
      flightNumber: r[14],
      rentalPackage: r[15],
      cabType: r[16],
      passengers: r[17],
      luggage: r[18],
      paymentMode: r[19],
      notes: r[20],
      assignedDriverCode: assignedCode,
      driverName: r[22],
      driverPhone: r[23]
    });
  }

  return jsonResponse({
    status: "success",
    role: auth.role,
    driverCode: auth.driverCode,
    bookings: bookings
  });
}

function handleUpdateStatus(data) {
  const auth = authenticatePin(data.pin);
  if (!auth) {
    return jsonResponse({ status: "error", message: "Unauthorized PIN." });
  }

  const bookingId = String(data.bookingId || "").trim();
  const newStatus = String(data.status || "").trim();

  if (!bookingId || ALLOWED_STATUSES.indexOf(newStatus) === -1) {
    return jsonResponse({ status: "error", message: "Invalid booking ID or status." });
  }

  const sheet = getOrCreateSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return jsonResponse({ status: "error", message: "Booking not found." });
  }

  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === bookingId) {
      const rowNum = i + 2;
      if (auth.role === "driver") {
        const assignedCode = String(sheet.getRange(rowNum, 22).getDisplayValue() || "").trim();
        if (assignedCode !== auth.driverCode) {
          return jsonResponse({ status: "error", message: "You can only update your assigned rides." });
        }
      }
      sheet.getRange(rowNum, 3).setValue(newStatus);
      return jsonResponse({ status: "success", bookingId: bookingId, newStatus: newStatus });
    }
  }

  return jsonResponse({ status: "error", message: "Booking ID not found: " + bookingId });
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
