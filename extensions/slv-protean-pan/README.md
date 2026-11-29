# SLV Protean PAN Detector (MVP)

Chrome Manifest V3 extension for SLV Communications.

## Current MVP behavior
- Runs only when the employee clicks **Scan current Protean page**.
- Uses Chrome's `activeTab` permission; it does not continuously monitor browsing.
- Accepts HTTPS pages only on `onlineservices.proteantech.in` under `/paam`.
- Looks for acknowledgement/reference labels and nearby 15-digit values in visible page text.
- Shows the candidate for employee verification.
- **Confirm & copy ACK** copies only the verified acknowledgement number.
- **Open SLV Manager** opens the existing Shop Manager.

## Important limitations
This MVP does not submit PAN forms, interact with Protean controls, read passwords/OTPs/CAPTCHA, collect applicant documents, or debit a wallet. It does not claim a PAN submission succeeded unless the employee verifies the official receipt.

The current Shop Manager has an existing PAN processing workflow in Supabase:
- `pan_application_processing`
- `mark_pan_application_submitted(...)`

The next integration step is to connect the confirmed ACK to the matching pending PAN billing item and invoke the existing authenticated workflow from the SLV application. The extension must never call wallet tables directly or contain a Supabase service-role key.

## Install on each shop PC
1. Download/clone this repository branch.
2. Open Chrome and visit `chrome://extensions`.
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Choose this folder: `extensions/slv-protean-pan`.
6. Pin **SLV Protean PAN Detector** to the toolbar.
7. Test with a non-sensitive test receipt or a test acknowledgement.

Install the same version on all three PCs. The extension currently has no device registration or employee authentication of its own; those belong in the SLV app integration phase.

## Protean domains
The official Protean PAN pages currently include:
- `https://onlineservices.proteantech.in/paam/` (the user-confirmed PAAM login portal)


If Protean redirects to another domain, do not broaden permissions blindly. Verify the official destination first and update the host check deliberately.
