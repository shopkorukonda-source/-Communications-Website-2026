# SLV Universal Sync — PC 1 foundation v0.3

## PC 1 scope
- Chrome Manifest V3 extension for the first shop PC.
- CSC Digital Seva page adapter for digitalseva.csc.gov.in.
- Limited transaction candidate capture: visible amount, possible reference, candidate status, page path, and timestamps.
- CSC wallet dashboard balance observation from the visible page, including a separate wallet page or tab on the same CSC domain.
- Latest observed balance, observation time, and change from the previous distinct observation are shown in the extension popup.
- Local duplicate suppression and a manual transaction review queue.

## Wallet balance behavior
- Reads a visible page tile labelled Balance / Wallet Balance.
- Watches visible page changes and checks again after refresh or when the tab becomes visible.
- Stores the observed amount locally with timestamp and page path.
- The screenshot showed the CSC wallet dashboard with a Balance tile. The full URL path was not legible, so the adapter matches pages on the CSC domain and looks for the labelled visible tile instead of assuming a URL.
- A balance difference is only a signal. It is not proof of a transaction and never creates a wallet debit or credit by itself.
- This is a visible-page observation, not a guaranteed real-time provider balance.

## Not enabled yet
- No Supabase upload, no SLV wallet posting, and no billing or transaction mutation.
- The local I verified in CSC action is only a review label. It does not prove payment and does not update an SLV balance.
- PhonePe means the regular PhonePe Android app, not PhonePe Business. Android notification capture must be implemented in the separate companion app and paired to this PC; a desktop Chrome extension cannot read notifications from an Android app by itself.

## Install / update on PC 1
1. Download the ZIP for branch feature/slv-universal-sync-v1.
2. Extract it, then open Chrome and visit chrome://extensions.
3. Turn on Developer mode.
4. If already installed, replace the extracted extension folder with the updated files and click Reload. Otherwise click Load unpacked and select slv-universal-sync/extension.
5. Open the CSC Wallet dashboard in Chrome and wait a few seconds.
6. Click the SLV Universal Sync extension icon. The latest observed balance should appear above the transaction queue.

## Safety
- Main production branch is not changed. Work is on feature/slv-universal-sync-v1.
- Existing SLV wallet balances and transaction records are not changed.
- No OTP, PIN, password, full page HTML, or complete notification text is captured.
- Provider page layouts can change; validate the detected amount against CSC before relying on it.
