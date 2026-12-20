# Active Next landing page

Static landing page in the app’s Cadence palette, with bundled DM Sans, an interactive training preview, and the 32-second Cadence Alive promo. The hero and closing call to action link directly to the [Android app on Google Play](https://play.google.com/store/apps/details?id=com.alexspx.activenext). Android is available now; an iOS release is planned. Project links point to `https://github.com/AlexSPx/active-app`.

## Preview

From the repository root:

```sh
npm ci --prefix tools/exercise-model
bash apps/site/build.sh
python3 -m http.server 4173 --directory _site --bind 127.0.0.1
```

Open `http://localhost:4173` for the landing page, `/exercises.html` for the exercise catalog, or `/workouts.html` for the built-in workout. Deploy the contents of a fresh `_site/` directory to the project’s GitHub Pages site.

## Content

- `index.html`, `styles.css`, `script.js`: page, responsive styling, keyboard-accessible tabs and sample set logging.
- `generate-library.py`, `library.css`, `library.js`: generate a complete crawlable exercise index and one static HTML page per exercise using the app catalog. A local search progressively enhances the same HTML links. Exercise pages load the interactive WebGL 2 viewer only on request.
- `exercise-viewer.html`, `exercises.css`: the full 3D viewer and credits. The site build bundles the shared viewer and model from `tools/exercise-model/`. Legacy `exercises.html#exercise=...` links still open the corresponding demo.
- The workout library reads the shipped **Bodyweight starter** recipe from the app’s `FirstWorkout.tsx`. The build fails if it can no longer identify the recipe instead of publishing outdated set targets. No user workouts or backups are used.
- `assets/`: self-contained copies of the app font and license, icon, home preview, promo poster, and rendered video. The video is copied from `tools/promo/out/active-cadence-alive.mp4`; replace that copy when the promo changes.
- `DESIGN.md`: palette, layout, and design decisions.
- `legal/privacy-policy.html` and `legal/terms-and-conditions.html`: standalone Cadence-styled legal pages, linked from the landing page. These HTML articles are the single source of truth for legal copy. After editing either article, run `yarn legal:sync` from the repository root. This generates `apps/client/features/legal/legalContent.json` (bundled for both native and web app screens) and the standalone `apps/client/public/privacy-policy.html` used by the app’s static export. Commit those generated files with the source changes. Do not edit generated copies directly. The app uses the bundled documents offline without fetching different terms from the API. `yarn legal:check` and the Pages workflow reject stale generated copies. The converter supports headings, paragraphs, lists, separators, emphasis, code, and absolute links; unsupported tags fail generation.

Video playback is user-controlled and includes music, sound effects, and on-screen text, with no spoken audio. Preview values are illustrative. The page does not collect data or offer a waitlist. The Google Play listing replaces the former beta enrollment flow.

## Store listing URLs

Serve the entire `_site/` directory from a public HTTPS host. Use `/legal/privacy-policy.html` for the Play Store privacy policy URL and `/legal/terms-and-conditions.html` for terms. Both documents load directly without JavaScript, sign-in, or opening the landing page first. Localhost preview URLs cannot be used in a store listing.

## Publish to GitHub Pages

1. In [the repository's Pages settings](https://github.com/AlexSPx/active-app/settings/pages), set **Build and deployment → Source** to **GitHub Actions**. Do not select a Jekyll template or branch source.
2. Merge the pull request containing `.github/workflows/pages.yml` into `master`.
3. Open **Actions → Publish landing page** and wait for the deployment to finish. If you enabled Pages after merging, select **Run workflow**, choose `master`, and run it once.
4. Open `https://alexspx.github.io/active-app/`.

The workflow builds and checks the static pages on pull requests and publishes site and exercise viewer changes after they merge into `master`. The artifact includes the pre-rendered MP4, the bundled viewer, and the model.

Use these URLs after the first successful deployment:

- Landing page: `https://alexspx.github.io/active-app/`
- Exercise catalog: `https://alexspx.github.io/active-app/exercises.html`
- Example direct exercise link: `https://alexspx.github.io/active-app/exercises/bodyweight-squat/`
- Workout library: `https://alexspx.github.io/active-app/workouts.html`
- Sitemap: `https://alexspx.github.io/active-app/sitemap.xml` (submit the deployed URL in Search Console if configured; generating a sitemap does not guarantee indexing).
- Play Store privacy policy: `https://alexspx.github.io/active-app/legal/privacy-policy.html`
- Terms of Service: `https://alexspx.github.io/active-app/legal/terms-and-conditions.html`

All site links and assets are relative, so the `/active-app/` prefix works on GitHub Pages. Run `yarn site:check` to build and verify the deployment files locally. For GitHub's setup instructions, see [Using custom workflows with GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

The landing and full 3D viewer stylesheet URLs include the first 12 characters of the referenced file’s SHA-256 hash. After editing either referenced stylesheet, update its `?v=…` on the corresponding page. The verifier rejects stale versions and incomplete catalog or sitemap output.
