# iPhone simulator screenshots

In GitHub Actions, open **iOS Appetize simulator**, select **Run workflow**, choose a branch, and enable **Capture the iPhone screenshot suite**. The job builds the app once, runs the launch check, and captures screenshots on an iPhone 17 Pro in light mode. It uses a fresh simulator and a local profile. No Apple signing, account credentials, or Coach model download is needed.

Download **iphone-screenshots** from the run. It contains named PNGs and a `coverage.md` inventory. A failed job can still produce partial screenshots. **iphone-screenshot-diagnostics** contains the Maestro report and simulator logs.

The [Maestro workspace](../../apps/client/maestro/ios-screenshots) covers welcome and onboarding, Home, the workout and routine libraries and editors, live workout logging, rest, recap and share, history, exercise browsing and details, progress, Coach's first-run screen, local settings, and legal pages. The scripted flows create their sample workout, history record, routine, and progress widget through the app. Add directly reachable screens to [routes.json](../../apps/client/maestro/ios-screenshots/routes.json), or extend a Maestro flow for a screen that needs navigation or data.

Native account registration, the auth callback, and sync routes resolve to other screens in the local launch configuration. Signed-in and connected-server states, Coach conversations with a downloaded model, and physical-device behavior are outside this run.
