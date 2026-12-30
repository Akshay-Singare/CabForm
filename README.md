# Cab Booking Form (HTML, CSS, JS → Google Drive → GitHub Pages)

A clean, mobile-friendly **Cab Booking Website** built with pure HTML, CSS, and JavaScript.
Customer bookings are saved automatically to a **Google Sheet inside your Google Drive** (free, no paid server required), and includes a PIN-protected **Driver Portal** (`driver.html`) so drivers can view ride details and call/navigate to pickup locations.

---

## Project Structure

```text
CabCoustomerForms/
├── index.html                  # Customer booking form
├── driver.html                 # PIN-protected Driver Portal
├── css/
│   └── style.css               # Shared responsive styles
├── js/
│   ├── config.js               # Paste your Google Apps Script URL & branding here
│   ├── booking.js              # Form validation, dynamic fields & submission
│   └── driver.js               # Driver portal login, search, filter & status updates
├── google-apps-script/
│   └── Code.gs                 # Backend script pasted into Google Sheets
└── README.md                   # This setup guide
```

---

## How It Works

1. You host this folder on **GitHub Pages** (free public HTTPS link to send to customers).
2. Customers open the form, fill in their trip details, and click **Confirm & Submit Booking**.
3. JavaScript sends the data to your **Google Apps Script Web App URL**.
4. Google Apps Script appends the booking as a new row in your **Google Sheet** (which is stored directly in your **Google Drive**), creates a unique Booking ID (like `CAB-20261231-A7K2`), and optionally:
   - Saves a `.txt` receipt file inside a Google Drive folder.
   - Emails you an instant booking alert.
5. **Drivers** see the details through `driver.html` (with a PIN), Google Sheets (Viewer access), WhatsApp dispatch, or Google AppSheet.

---

## Step-by-Step Setup

### Step 1: Create the Google Sheet in Google Drive
1. Go to [Google Drive](https://drive.google.com) and create a folder named **`Cab Bookings`**.
2. Inside that folder, click **New → Google Sheets** and name it **`Cab Bookings Database`**.

### Step 2: Add the Google Apps Script Backend
1. Inside your new Google Sheet, click **Extensions → Apps Script**.
2. Delete the default `myFunction()` code and paste everything from `google-apps-script/Code.gs`.
3. Click the **Save** icon (Ctrl+S).
4. Click **Project Settings** (gear icon on the left) → scroll to **Script Properties** → add:
   - `ADMIN_PIN` — a strong PIN for you to see all rides (e.g., `CabAdmin@2026`).
   - `DRIVER_PINS` *(optional)* — JSON mapping each driver's PIN to their Driver Code, e.g. `{"1111":"D01","2222":"D02"}`. Each driver only sees rides where the `Assigned Driver Code` column matches their code.
   - `ADMIN_EMAIL` *(optional)* — your email address to receive instant alerts when a customer books.
   - `DRIVE_FOLDER_ID` *(optional)* — the ID from your Drive folder URL (`drive.google.com/drive/folders/THIS_PART`) if you also want a `.txt` receipt file saved per booking inside Drive.

### Step 3: Deploy as a Web App
1. Click **Deploy → New deployment** (top right).
2. Click the gear icon next to *Select type* → choose **Web app**.
3. Set:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Click **Deploy**, authorize permissions (`Advanced → Go to ... (unsafe) → Allow` if prompted because it's your own script).
5. Copy the **Web app URL** (ends with `/exec`).

> **Note:** If you edit `Code.gs` later, go to **Deploy → Manage deployments → Edit → New version → Deploy** so the live URL picks up your changes.

### Step 4: Connect the Frontend (`js/config.js`)
Open `js/config.js` and fill in:
```js
window.CAB_CONFIG = {
  GOOGLE_SCRIPT_URL: "https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec",
  BUSINESS_NAME: "Your Cab Business Name",
  SUPPORT_PHONE: "+919876543210",
  WHATSAPP_NUMBER: "919876543210"
};
```

### Step 5: Deploy on GitHub Pages
1. Create a new repository on [GitHub](https://github.com/new) (e.g., `cab-booking-form`).
2. Upload/push all files from this folder to the `main` branch.
3. On GitHub, go to **Settings → Pages**.
4. Under *Build and deployment*:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)` → click **Save**.
5. After ~1 minute, your live URL will be:
   - Customer form: `https://<your-username>.github.io/<repo-name>/`
   - Driver portal: `https://<your-username>.github.io/<repo-name>/driver.html`

---

## How Drivers Can View Booking Details

| Method | Best For | Setup |
| --- | --- | --- |
| **`driver.html` (Included)** | Small teams (1–15 drivers) | Assign `Assigned Driver Code` (e.g., `D01`) in the Sheet, give drivers their PIN from `DRIVER_PINS`. They get one-tap **Call**, **WhatsApp**, **Pickup/Drop Maps**, and status updates. |
| **WhatsApp Dispatch** | Fast daily dispatch | Use the Sheet or Driver Portal and send ride details to the driver on WhatsApp. |
| **Filtered Google Sheet** | View-only access | Create a separate Sheet per driver using `IMPORTRANGE` + `FILTER` so they can't see other drivers' rides or edit your master sheet. |
| **Google AppSheet (Free tier)** | Full mobile app feel | In Google Sheets, click **Extensions → AppSheet → Create an app** to turn the Sheet into an Android/iOS driver app without coding. |

---

## Privacy & Security Reminders
- **Never commit `ADMIN_PIN` or driver PINs into GitHub.** They belong only in Apps Script **Script Properties**.
- **Never share your master Google Sheet with Editor access** to all drivers.
- Because `index.html` is public, consider adding basic spam monitoring (you'll see timestamps in the Sheet and optional email alerts).
