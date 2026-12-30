<div align="center">
  <img src="apps/site/assets/icon.png" alt="" width="88" height="88" />

# Active Next

**An offline workout tracker for Android and iOS**

Plan a routine, log each set, and see how your lifts change over time.<br />
Your training history stays on your device. No account required.

[**Get it on Google Play**](https://play.google.com/store/apps/details?id=com.alexspx.activenext) · [Website](https://alexspx.github.io/active-app/) · [Get started](#get-started) · [Project layout](#project-layout) · [Roadmap](#roadmap)

</div>

<p align="center">
  <img src="apps/site/assets/material/today-light.webp" width="23%" alt="Today’s upper body plan and recent strength trends" />
  <img src="apps/site/assets/material/exercise-detail.webp" width="23%" alt="Barbell squat demonstration and target muscles" />
  <img src="apps/site/assets/material/logging.webp" width="23%" alt="Bench press sets, drop sets, and a running rest timer" />
  <img src="apps/site/assets/material/progress-light.webp" width="23%" alt="Estimated bench press max and recent sessions over three months" />
</p>

## From one workout to the next

- **Plan your week.** Build reusable workouts and follow them in sequence or fit them around your week. Check today's plan from a home-screen widget.
- **Learn a movement.** Search by name, muscle group, or equipment. Open an exercise to watch a 3D demo and see which muscles it targets.
- **Log as you lift.** Record weights and reps, check off sets, and run a rest timer between efforts. Ask Coach for help mid-workout and review proposed changes in chat.
- **Choose your next target.** Review what changed since your last session, check personal records, and use the recap's suggested targets to plan your next lift.

**Coach is optional.** After a one-time model download of about 1.3 GB, Coach answers training questions and drafts routines on your device. You can plan and log workouts offline without downloading the model.

## Get started

Android is available on Google Play. You can build both Android and iOS locally. The app uses custom native modules, so use an Expo development build.

Use Node.js 24.6.0 and Yarn Classic 1.22.22 to match CI. For Android, set up Android Studio and an emulator or connected device. For iOS, use macOS with Xcode.

From the repository root, install dependencies and run the command for your platform.

```sh
corepack enable
yarn install --frozen-lockfile

yarn android  # Android
yarn ios      # iOS
```

Once the development build is installed, run `yarn start` to restart Metro. Use `yarn start:clear` to clear its cache.

You can run the native app without a server. The [native launch policy](apps/client/config/launchPolicy.ts) disables accounts, backend access, and sync.

For iPhone testing, see [AppDrop builds and updates](docs/testing/ios-appdrop.md).

For browser testing, run **iOS Appetize simulator** in GitHub Actions on a public repository. Download **ActiveNext-Simulator.zip** within one day and [upload it to Appetize](https://appetize.io/upload) without extracting it. The release build includes the JavaScript bundle and runs without Metro.

## Project layout

| Path                                        | What's inside                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------- |
| [apps/client](apps/client/)                 | Expo SDK 58 and React Native 0.88 app with Expo Router and local SQLite storage |
| [coach](coach/README.md)                    | On-device AI coach, [benchmarks](coach/benchmarks/README.md), and training data |
| [apps/site](apps/site/README.md)            | Static website, exercise viewer, and legal documents                            |
| [services/api](services/api/README.md)      | Self-hosted Rust API, SQLite storage, and server setup                          |
| [contracts/v1](contracts/v1/)               | Versioned API contract                                                          |
| [packages/api-client](packages/api-client/) | Generated TypeScript client                                                     |
| [tools/promo](tools/promo/README.md)        | Remotion video project                                                          |
| [scripts](scripts/)                         | Contract generation and legal content checks                                    |
| [docs](docs/)                               | Architecture, design reviews, and testing guides                                |

In the app, router screens compose feature workflows. Feature modules handle data access, and shared UI components receive data and callbacks through props. See [global.css](apps/client/global.css) for design tokens.

## Development checks

Run these commands from the repository root.

| Command               | Purpose                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| `yarn typecheck`      | Check app types                                                                |
| `yarn test:once`      | Run Jest once. Use `yarn test` for watch mode                                  |
| `yarn test:sync`      | Run the sync tests                                                             |
| `yarn format:check`   | Check formatting. Use `yarn format` to apply fixes                             |
| `yarn api:test`       | Run Rust workspace tests                                                       |
| `yarn contract:check` | Check the generated API client against the contract                            |
| `yarn site:check`     | Build and verify the site after running `npm ci --prefix tools/exercise-model` |
| `yarn legal:check`    | Test the legal content generator and verify its output                         |

See the [Android Maestro guide](docs/testing/android-maestro.md) for end-to-end tests. When editing [legal documents](apps/site/legal/), run `yarn legal:sync` and commit the generated files.

## Releases

<details>
<summary><strong>Android builds and Google Play submission</strong></summary>

Add the `Release` label before merging a pull request into `master`. The [release workflow](.github/workflows/eas-release.yml) builds the merged commit with the EAS `production` profile, increments the build number, and submits a draft to Google Play's internal testing track. Publish the draft in Play Console to make it available to testers.

The workflow requires the `EXPO_TOKEN` Actions secret and Android signing and Google Play submission credentials configured in EAS. Run local EAS commands from [apps/client](apps/client/). See the [build and submission profiles](apps/client/eas.json).

</details>

<details>
<summary><strong>Coach release checks</strong></summary>

Expo verifies the bundled Coach data locally in every build. For the independent review checks, set `COACH_EVIDENCE_ROOT` to the directory containing `evaluation/coach-v1/reviews/knowledge-review-01/`. From [apps/client](apps/client/), run both checks.

- `yarn coach:integrity` verifies the review archive.
- `yarn coach:release:check` checks the evidence for review, rights, quality, device performance, offline use, and persistence.

</details>

## Roadmap

- Connect the native app to the [self-hosted API](services/api/README.md) for workout import and sync.
- Bring workout planning, logging, and progress tracking to the browser.
- Explore watch support for following workouts and logging sets from your wrist.
