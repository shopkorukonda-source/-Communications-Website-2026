# SLV Android Companion — v0.1 source scaffold

This is an Android Studio source scaffold for opt-in notification candidate capture. It is not yet a signed APK and it does not connect to Supabase.

## What it does
- Lets the user select installed launcher apps explicitly.
- Requires the user to enable Android Notification Access in system settings.
- Processes notifications only from selected packages.
- Extracts a candidate amount, possible transaction reference, status and timestamp.
- Stores limited candidates locally for later manual review.
- Does not persist raw notification text, OTPs, PINs, passwords or message bodies.

## PhonePe Business setup
1. Install/build this companion on the user's own Android phone.
2. Select the installed PhonePe Business app from the app list. Do not assume a package ID; the app reads the installed package name from Android.
3. Enable Notification Access only after the user reviews the permission.
4. Make a small test payment and compare the candidate against PhonePe Business transaction history.

## Current limitations
- Notifications may omit amounts or references; such events are not captured by this first parser.
- Some Android versions or app notification settings may hide transaction details.
- This is candidate detection, not payment verification.
- No cloud sync, SLV approval UI, or wallet posting is implemented.
- A signed APK, app icon, signing configuration, Android build test, and privacy review are required before installation at the shop.

## Build
Open this directory in Android Studio with a compatible JDK/Android SDK, sync Gradle, then build the app debug variant. Validate on the actual phone before enabling Notification Access.