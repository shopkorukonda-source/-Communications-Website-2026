# SLV Universal Sync automatic Chrome updates

## What is already prepared
- GitHub Actions workflow: .github/workflows/publish-slv-universal-sync.yml
- It watches changes to slv-universal-sync/extension/manifest.json on feature/slv-universal-sync-v1.
- When a release is prepared, the workflow packages the extension, uploads it to the existing Chrome Web Store item, and submits the update for review.
- Chrome periodically checks the Web Store for updates and installs approved updates automatically.

## One-time setup still required by the owner
1. Register for the Chrome Web Store Developer Dashboard and enable 2-step verification on the Google account.
2. Manually upload the first extension package in the Developer Dashboard. The Chrome Web Store API cannot create the first item.
3. Complete the Store listing and Privacy tabs, and publish the first item with Unlisted visibility if distribution should be by direct link only.
4. Enable the Chrome Web Store API in a Google Cloud project.
5. Create an OAuth client and obtain a refresh token with scope https://www.googleapis.com/auth/chromewebstore.
6. Copy the Publisher ID from the Developer Dashboard and the extension item ID from the Package tab.

## Add these GitHub Actions repository secrets
Repository Settings -> Secrets and variables -> Actions -> New repository secret:
- CWS_EXTENSION_ID: the 32-character Chrome extension item ID
- CWS_PUBLISHER_ID: the Chrome Web Store publisher ID
- CWS_CLIENT_ID: OAuth client ID
- CWS_CLIENT_SECRET: OAuth client secret
- CWS_REFRESH_TOKEN: OAuth refresh token

Never put these values in source files, commit messages, chat, or a public repository.

## Future release process
- Finish all code changes first.
- Increase the extension version in slv-universal-sync/extension/manifest.json as the final release commit on feature/slv-universal-sync-v1.
- That manifest change triggers the GitHub Actions publishing workflow.
- Chrome Web Store still performs its review. The new version reaches installed Chrome browsers after it is approved and Chrome checks for updates.
- Do not edit manifest.json in the middle of a multi-file release; it is the release trigger.

## Current limitation
The initial Web Store item and credentials have not yet been created/configured. The workflow will not publish until the first item exists and all five GitHub Actions secrets are configured.
