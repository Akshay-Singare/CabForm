/**
 * Central configuration for your Cab Booking site.
 * Update these values after deploying google-apps-script/Code.gs.
 *
 * IMPORTANT: Never put private passwords or DRIVER_PIN in this file.
 * Driver PINs are stored privately inside Google Apps Script.
 */
window.CAB_CONFIG = {
  // Paste your deployed Google Apps Script Web App URL here (ends with /exec)
  // Example: "https://script.google.com/macros/s/AKfycbx.../exec"
  GOOGLE_SCRIPT_URL: "",

  // Branding shown in the header and footer
  BUSINESS_NAME: "QuickRide Cabs",

  // Optional support phone number (shown in the header button), e.g. "+919876543210"
  SUPPORT_PHONE: "",

  // Optional WhatsApp number (digits only with country code, no + or spaces)
  // Used on the confirmation screen so customers can send their booking ID on WhatsApp
  // Example for India: "919876543210"
  WHATSAPP_NUMBER: ""
};
