# Local Coach checks

For scored training quality, paired conversations and blind comparisons, see the [Active Coach benchmark](../benchmarks/README.md).

From the repository root, start a trusted llama.cpp server with the candidate GGUF on loopback. Use the same build, hardware and settings for each candidate.

```sh
llama-server -m "$MODEL" --host 127.0.0.1 --port 18081 -c 4096 -np 1
```

In another terminal, with the client dependencies installed, run

```sh
npx tsx@4.23.16 coach/scripts/cli.ts 'Build me a 20 minute beginner workout at home with no equipment' 'Make it 10 minutes and no jumping'
npx tsx@4.23.16 coach/scripts/v2Stress.ts 18081 42
```

The stress suite reports turn scores and latency, then exits with a nonzero status if any turn fails. Keep output local when using personal fixtures.

Compare the same prompts across candidates. Count repairs and look at the answer text independently. Empty generations indicate a local route. Timing excludes model startup and does not predict phone latency. Record the actual file's SHA-256 separately. The CLI's model information describes the app manifest, not the model loaded by the external server.

These checks cover known regressions. They do not establish clinical safety, broad answer quality, data rights, or Android performance. The normal release gate still applies.
