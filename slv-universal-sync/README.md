# SLV Universal Sync — v0.1 foundation

## Current scope
- Chrome/Edge Manifest V3 extension scaffold.
- CSC Digital Seva web adapter for `digitalseva.csc.gov.in`.
- PhonePe Business web adapter for the currently configured PhonePe Business dashboard hosts.
- Limited local candidate capture: amount, possible transaction reference, detected status, source hostname/path, and timestamps.
- Local duplicate suppression and a review queue.

## Important limitations
- This version does **not** connect to Supabase and does **not** write to SLV wallets or billing records.
- A page-text heuristic is only a candidate detector. It is not proof of payment. Verify against the provider's transaction history before approving.
- Provider DOM structures and domains can change. Confirm the exact CSC and PhonePe Business URLs used by the shop before treating the adapters as production-ready.
- Standard Chrome on Android does not load desktop Chrome extensions. PhonePe Business Android app detection requires a separate Android companion app and explicit notification access. That app is not part of this extension scaffold.
- No OTP, PIN, password, full page HTML, or complete notification text is stored or transmitted.

## Install for local testing
1. Open `chrome://extensions` on a shop PC.
2. Enable Developer mode.
3. Choose Load unpacked and select this `extension` folder.
4. Open a supported CSC or PhonePe Business web page and complete a test transaction in a test/sandbox flow if available.
5. Open the extension popup to inspect local candidates.

## Next steps before production
1. Confirm the exact CSC Digital Seva URL and PhonePe Business dashboard URL.
2. Add provider-specific selectors after inspecting non-sensitive sample pages.
3. Apply the reviewed Supabase migration in a staging project.
4. Add authenticated device registration and Edge Function ingestion.
5. Add manual verification UI in SLV; only approved records may invoke existing accounting RPCs, with strict idempotency.
6. Build the Android companion for opt-in PhonePe Business app notification capture.
7. Test on one PC and one Android phone, then install on PC 2.

## Privacy
The extension only runs on explicitly listed host permissions. It captures a small candidate record and stores it in Chrome local storage. Do not use it to bypass provider controls or access hidden app data.