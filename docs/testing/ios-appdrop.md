# iPhone testing with AppDrop

Run **iOS AppDrop release** in GitHub Actions on `master`. Leave **Update the existing AppDrop link** unchecked for a build without publication. The unsigned IPA is downloadable from the public run for one day. The workflow skips nonpublic repositories and uses [standard runners](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

## Create the first link once

From this repository on a trusted computer with Node, GitHub CLI and jq, replace RUN_ID with the numeric ID of the successful build. The following commands upload the IPA to AppDrop and save its private management URL as a repository secret. Anyone with that URL can publish an update. Keep shell tracing off.

```bash
set -eo pipefail
dir=$(mktemp -d)
gh run download RUN_ID -n ActiveNext-iOS -D "$dir"
result=$(npx --yes appdrop@0.14.1 "$dir/ActiveNext.ipa" --json)
jq -erj '.manageUrl' <<<"$result" | gh secret set APPDROP_UPDATE_URL
jq -er '.url' <<<"$result"
unset result
```

Share only the printed install URL. If secret setup fails, recover the private URL with `npx --yes appdrop@0.14.1 links` on the same computer.

## Release updates

Start a **new run** on `master` with the update checkbox selected. The workflow uses the run number for the app and widget build numbers. A rerun reuses the number. The publish job updates the same link and puts the install URL in the run summary. Expo OTA updates are disabled for these builds so testers run the bundled code.

## Check on an iPhone

Open the [AppDrop](https://docs.appdrop.app/) link, follow the Apple ID signing steps and enable Developer Mode if asked. A free Apple ID signs for seven days. AppDrop changes the bundle identifier and removes widgets for free accounts. Treat this as a separate install with separate local data. Log a test workout, reopen offline, then install an update from the same link and verify the workout remains.
