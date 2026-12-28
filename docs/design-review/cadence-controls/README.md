# Preview Cadence shared controls

Run the preview outside the production route tree with `PORT=8083 ./apps/client/scripts/preview-cadence-native.sh`. The launcher temporarily changes the package entry, rejects overlapping preview launches, and restores the entry on exit. Stop it before running the production app. After an unclean termination, inspect `package.json.main` and `.cadence-preview.lock` before restarting.
