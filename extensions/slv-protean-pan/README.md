# SLV Protean PAN Detector (MVP)
Chrome Manifest V3 extension for SLV Communications.

## Automatic in-page popup (v0.2.0)
- On the exact HTTPS Protean PAAM portal, watches visible page text for a submission-success message.
- Looks for exactly one 15-digit number next to an acknowledgement/reference label.
- When both conditions match, a small SLV popup appears inside the Protean page. SLV website does not open.
- Employee verifies the number and clicks **Confirm & Copy ACK**. Nothing is copied automatically.
- If no clear success message and one unambiguous labelled 15-digit number are present, no popup appears.

## Safety and limitations
- Runs only on `https://onlineservices.proteantech.in/paam/*`.
- Does not automate login, passwords, OTPs, CAPTCHA, machine registration, PAN forms, or submission.
- Does not read applicant documents or collect Aadhaar or other applicant personal details.
- Does not perform billing, call Supabase, or debit a wallet.
- Detection is a text heuristic and must be tested against a redacted successful Protean receipt before relying on it.
- Manual toolbar popup scan remains available as fallback.

## Install
1. Download/clone this repository branch.
2. Open Chrome and visit `chrome://extensions`; turn on **Developer mode**.
3. Select **Load unpacked** and choose `extensions/slv-protean-pan`.
4. Test using a non-sensitive test receipt. Do not share passwords, OTPs, Aadhaar, or customer documents.

## Next integration
Connecting the confirmed ACK to the matching pending PAN Quick Billing item and authenticated SLV workflow is a separate step. Never put a Supabase service-role key in the extension or write wallet balances directly.
