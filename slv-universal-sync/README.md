# SLV Universal Sync — PC 1 foundation v0.2

## PC 1 scope
- Chrome Manifest V3 extension for the first shop PC.
- CSC Digital Seva page adapter for `digitalseva.csc.gov.in`.
- Limited candidate capture: visible amount, possible transaction reference, candidate status, source page path, and timestamps.
- Local duplicate suppression and a manual review queue.
- The operator can mark a candidate as verified locally or reject it.

## Not enabled yet
- No Supabase upload, no SLV wallet posting, and no billing/transaction mutation.
- A local "I verified in CSC" action is only a review label. It does not prove payment and does not update an SLV balance.
- PhonePe here means the regular PhonePe Android app, not PhonePe Business. Android notification capture must be implemented in the separate companion app and paired to this PC; a desktop Chrome extension cannot read notifications from an Android app by itself.
- CSC wallet information may appear on another tab or page. This first build does not yet correlate separate tabs or infer wallet debit rules.

## Install on PC 1
1. Open Chrome and visit `chrome://extensions`.
2. Turn on Developer mode.
3. Click Load unpacked.
4. Select this repository folder: `slv-universal-sync/extension`.
5. Pin "SLV Universal Sync - PC 1" from Chrome's Extensions menu.
6. Open the CSC Digital Seva website and perform a normal transaction.
7. Click the extension icon to review candidates. Verify the amount/reference in CSC before marking it verified.

## Safety
- Main production branch is not changed. Work is on `feature/slv-universal-sync-v1`.
- Existing SLV wallet balances and transaction records are not changed.
- No OTP, PIN, password, full page HTML, or complete notification text is captured.
- Provider page layouts can change; validate with test transactions before relying on detection.