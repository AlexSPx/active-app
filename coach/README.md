# AI Coach

Start with [the turn loop](src/v2/coachLoop.ts) to follow a request from the conversation through planning and editing. The [local model adapter](src/v2/localCoachBrain.ts) uses the [runtime](src/runtime/) for inference.

- [src](src/) contains prompts, knowledge retrieval, workout planning, progression, and model management.
- [benchmarks](benchmarks/README.md) contains the cases, runner, scoring tools, judge rubric, and saved baseline. Keep local captures in the ignored `benchmarks/runs/` directory.
- [scripts](scripts/README.md) contains the desktop CLI, stress suite, and integrity gate.
- [data](data/) contains exercise planning annotations and their review records. The pinned manifest retains its original paths for verification.
- [training](training/) contains fine-tuning datasets. The training gate still requires independent review and rights clearance.

The Expo client owns [screens and hooks](../apps/client/features/coach/), [SQLite repositories](../apps/client/lib/repositories/), and [integration tests](../apps/client/tests/coach/). Coach uses the client's exercise catalog and workspace dependencies.

## Checks

From the repository root after installing dependencies, run the following without a model server.

```sh
node coach/scripts/gate.mjs local
npx tsx@4.23.16 --test coach/benchmarks/benchmark.checks.ts
yarn typecheck
yarn test:once
```

See the [benchmark quick start](benchmarks/README.md#quick-start) to capture and score a solver run or evaluate a local model.
