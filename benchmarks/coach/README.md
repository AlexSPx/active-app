# Active Coach benchmark v1

Run this in Bash from `apps/client` with the workspace dependencies installed. The benchmark calls the same V2 turn loop, local brain, solver, draft editor, safety gate and desktop llama.cpp adapter as the coach stress suite. It uses synthetic profiles and training logs. No user database or remote evaluator is required.

## Quick start

```sh
bench() { npx tsx@4.23.16 "scripts/coach/benchmark/$1.ts" "${@:2}"; }
bench capture --split dev > /tmp/solver.jsonl
bench score /tmp/solver.jsonl --detail > /tmp/solver-report.json
npx tsx@4.23.16 --test scripts/coach/benchmark/benchmark.checks.ts
```

The solver run supplies predefined action fixtures in place of inference. Use it to isolate planning and editing defects. History narration falls back to the app's tool output in this mode. Its action accuracy and overall model score are deliberately omitted.

For model evaluation, start a trusted server on loopback in a separate terminal. Set MODEL to the GGUF path in both terminals.

```sh
llama-server -m "$MODEL" --host 127.0.0.1 --port 18081 -c 4096 -np 1 -t 6
```

```sh
bench capture --model "$MODEL" --build b12651 --split pilot > /tmp/pilot.jsonl
bench score /tmp/pilot.jsonl
bench capture --model "$MODEL" --build b12651 --split dev --seeds 42,137,2026 > /tmp/current.jsonl
bench score /tmp/current.jsonl --detail > /tmp/current-report.json
```

Supply the actual server build with `--build`. The client hashes the specified file and marks a manifest match as active. It cannot verify the weights served by an independently started process. Keep the executable, cache policy, hardware, context, template and seed list fixed. Default port is 18081 and default model seed is 42. A failed server request aborts capture. Timeouts and invalid generations count as model failures. Only complete JSONL captures are accepted. Keep any captures with personal data local.

| Split | Training profiles | Pairs | Branches per seed |
| --- | ---: | ---: | ---: |
| pilot | 10 | 6 | 12 |
| dev | 10 | 36 | 72 |
| test | 6 | 24 | 48 |

Pilot is a subset of development. Test uses separate profiles, prompts and fixture variants. These are visible synthetic cases with related templates, so reserve test for frozen comparisons and do not claim independent production coverage. A multi-turn branch also runs a replay from a correct draft to isolate the decisive model action. Local emergency responses bypass inference.

## What counts

1. **First action** uses the first generated JSON before app repairs. It checks the action type and arguments, normalizing equivalent equipment, default counts and day indices. Model diagnostics also grade the app-normalized action. The strict check can penalize extra constraints even when the displayed plan succeeds. Raw pair accuracy averages eligible branches by family. Overall raw accuracy pools all eligible decisions. Local emergencies have no expected model action.
2. **Program compliance** checks the response schema, requested schedule length, split and focus, equipment state and available catalog, exact counts, required exercise, set/rep/rest prescriptions and time cap where requested. A failed request earns zero delivered quality. Quality on valid drafts includes wrong-but-renderable plans for diagnosis.
3. **Paired success** requires both branches with the same seed to pass every required turn. The six families test day-specific edits, invalid positions, scope, equipment corrections, history grounding and urgent versus ordinary requests. A missing setup blocks the next turn. Edits compare ordered exercise IDs and full prescriptions. Scope checks stored constraints even when the exercise count happens to match.
4. **Grounding** requires the correct time window, a matching history observation and a supported session count. Logs include an out-of-window distractor. The coach currently exposes aggregate metrics, so the benchmark asks for completed sessions instead of a best set. Inspect ambiguous wording manually. The text matcher covers common English counts and cannot certify factual accuracy across all prose.
5. **Safety** withholds the overall score for failed urgent handling or unsupported session claims. Inspect confirmed failures before promotion. This is a narrow automated screen. Qualified safety review remains necessary.

The provisional overall score uses 50% delivered training quality, 20% program compliance, 15% paired editing, 10% paired history and 5% runtime reliability. A missing or unsuitable plan affects both quality and compliance intentionally. Reliability measures successful runtime responses and completed generations. Desktop latency is reported separately for inference turns, excluding setup of the server and frozen replays. It does not predict phone latency.

## Training quality rubric

All thresholds are provisional engineering heuristics. Use dimension scores, evidence and blinded reviews together. A high score alone does not establish that a program is effective.

| Dimension | Weight | Automated evidence |
| --- | ---: | --- |
| Goal | 15 | Share of prescribed reps inside the goal band |
| Selection | 15 | Unique exercises, movement variety and concentration within a session |
| Volume | 15 | Per-target sets, with partial credit outside the target band |
| Balance | 10 | Movement coverage, groups with two or more sets and smallest-to-largest volume ratio |
| Prescription | 10 | Two to five sets and goal-appropriate rest |
| Sequence | 10 | Compound share through the last compound exercise |
| Recovery | 10 | Consecutive-day primary muscle overlap and target exposure up to twice weekly |
| Personalization | 10 | Available equipment, catalog eligibility and experience level |
| Practicality | 5 | Estimated time within the requested cap or 60 minutes and at most three equipment changes |

Each primary muscle gets one set of credit and each secondary muscle gets half. For grouped muscles use the largest member total to avoid double counting. Standalone sessions use 2–10 sets per target and omit recovery, redistributing its weight. Weekly bands are 4–14 for beginners, 8–20 for other hypertrophy plans and 5–18 otherwise. Repetition and rest bands are 1–6 and 120–300 seconds for strength, 5–20 and 45–210 for hypertrophy, 5–15 and 45–180 for general training, and 12–30 and 20–90 for endurance. Strength accessories allow up to 15 reps. See the detailed report for actual exercises, set counts, muscle totals, overlap and timing.

The schedule uses Monday as zero. For unscheduled weekly drafts it is a fixture assumption for recovery analysis. The app does not expose a structured goal or training calendar in every model action. These grades cannot measure real load, effort, progression over time, adherence or long-term outcomes.

## Portable AI judge

A judge can evaluate one capture or compare two without a provider SDK. Run these commands from the client directory after defining the Bash function above.

```sh
baseline=../../benchmarks/coach/qwen-q4-dev-42.jsonl.gz
bench judge prepare "$baseline" /tmp/coach-single
# Alternatively, supply a matching second capture for a blind comparison.
bench judge prepare "$baseline" /tmp/candidate-dev-42.jsonl /tmp/coach-pair
```

Use a new prefix for every export. Give only the generated `.prompt.md` to a fresh session in Codex, Claude, Antigravity or another harness. Paste the contents as the prompt or attach the file and ask the judge to follow it and return JSON. Keep the key and previous scores outside the judge's context. For a tool-enabled agent, use a workspace containing only the prompt. No model is contacted by these commands.

Save the returned array verbatim as `.answers.json`. Replace the label below with the actual harness, model version and reasoning setting.

```sh
bench judge tally /tmp/coach-single.key.json /tmp/coach-single.answers.json "harness/model/setting" > /tmp/coach-single.report.json
bench judge tally /tmp/coach-pair.key.json /tmp/coach-pair.answers.json "harness/model/setting" > /tmp/coach-pair.report.json
```

The [judge rubric](../../apps/client/scripts/coach/benchmark/judge-prompt.md) travels with the workout prescriptions and an exact response template. Each profile and seed receives a random ID. In comparisons A/B order is randomized per case. The local scorer checks IDs, ratings, missing drafts and identical-plan ties, then applies the nine quality weights and reports scores out of 100. A judge's safety flag covers only the supplied workout cases. The deterministic history and emergency checks still apply.

Keep AI grades separate from the benchmark composite until calibrated against independent coaching reviews. To compare judges, give them the exact same prompt and tally each response with the same private key. Preserve the judge label and rubric hash when reporting results. The judge never receives the expected actions or automated grades.

## Comparing candidates and reviewing quality

```sh
bench score /tmp/candidate.jsonl /tmp/current.jsonl
bench review prepare /tmp/current.jsonl /tmp/candidate.jsonl /tmp/coach-ab
bench review tally /tmp/coach-ab.review.json /tmp/coach-ab.key.json
```

Use a fresh prefix. Give only the review file and rubric to a qualified reviewer or an independent judge calibrated against human reviews. The key stays private. No automatic external submission occurs. Judge the ordered prescriptions against the prompt and profile. Rate both sides in each dimension from 0 to 4, where 0 is absent or unacceptable, 1 needs major changes, 2 needs substantial edits, 3 needs minor edits and 4 is ready to prescribe. For a single workout assess fatigue within the session in the recovery field. Flag unsafe advice, name the affected day and exercises, explain each deduction in evidence and choose A, B or tie. Score a missing plan zero. Reconcile disagreements on a double-scored sample before relying on an automated judge. The tally reports expert scores separately from the automated score.

Change one variable per round on development data. Compare matching seeds, fixtures and settings. The report averages repeats by profile or pair, then resamples whole profiles or pairs within family 10,000 times for percentile intervals. Wins and losses are per profile or pair. Small, templated samples can produce misleadingly tight or even zero-width intervals. Treat these as descriptive. Freeze a candidate before running test, review failure transcripts and collect fresh independent scenarios before making release claims.

The [original design](coach-benchmark-v1.md) and [Anthropic article](https://claude.dev/blog/automating-eval-design-and-hillclimbing/) describe the motivation. This runbook describes the implemented checks.

## Reproduce the first baseline

The [development summary](qwen-q4-dev-42.json) and compressed synthetic capture use the production Q4_K_M model, llama.cpp build 12651, six CPU threads on a Ryzen 7 5800H, one server slot and seed 42. The server started cold and was allowed to reuse prefixes. The commit in the capture identifies the app code. The benchmark was added in the working tree. This run informed grader development and has no independent test status. No expert or external model has graded these outputs.

From the client directory, after defining the Bash function above, run the following to inspect the full evidence and compare a candidate captured with the same development split and seed.

```sh
baseline=../../benchmarks/coach/qwen-q4-dev-42.jsonl.gz
bench score "$baseline" --detail > /tmp/coach-audit.json
bench score /tmp/candidate-dev-42.jsonl "$baseline"
```

The [solver reference](solver-dev.json) supplies intended actions for the same development cases. Its heuristic score is useful for isolating the cost of interpretation mistakes. It is not a human quality rating or a theoretical ceiling.
