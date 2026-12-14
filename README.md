# Subtext

Subtext is a video player that can reveal captions word by word and attach small illustrations to what a speaker describes.

![Word activation during a short explanation of browser caching](examples/preview.gif)

This [original example](examples/browser.mp4) has synthesized speech. The moving image is part of the source. Cohere produced the [saved caption project](examples/browser.project.json) without editorial changes.

## How it works

```text
Local video -> mono PCM -> Transcribe 2 -> timestamped words -> Standard
                  |                           |
             word energy                  Command A+
                  |                           |
                  +----> validated motion plan and saved project
                                       |
                    media time -> Canvas overlay -> player or MP4
```

[Transcribe 2](https://docs.cohere.com/docs/transcribe) (`cohere-transcribe-2.0`) returns verbatim English words with start and end times. [Command A+](https://docs.cohere.com/docs/command-a-plus) (`command-a-plus-05-2026`) proposes semantic effects, anchors and optional drawings. Command reads the whole transcript and groups actions by setting. Code checks word IDs, anchor text and confidence, selects compatible drawings and schedules each gesture within its phrase. A short lead-in can land on a more stressed word in the same clause.

Enhanced captions measure complete lines before revealing each word. Word duration and local audio energy control entrances. The [shared renderer](lib/render/kinetic.ts) computes positions from media time. Standard shows complete phrases. Off removes the overlay.

## Quick start

Tested with Node 24.14.0 and pnpm 10.34.1.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [the player](http://127.0.0.1:3000), choose **Open video** and select `examples/browser.mp4`. Choose **Open saved project or VTT** and select `examples/browser.project.json`. This works without credentials.

## Generate new captions

Copy `.env.example` to `.env.local`. Set `SUBTEXT_LIVE_MODE=local`, supply a server-only `COHERE_API_KEY` and generate a separate `SUBTEXT_SIGNING_SECRET` with the following command.

```sh
node -p "require('crypto').randomBytes(32).toString('hex')"
```

Restart the server at the configured origin. Open a video you may process. **Generate new captions** runs transcription and planning. The default **Expressive** setting looks for linked actions and clause-level emphasis. **Subtle** spaces accents farther apart and reduces their strength. Either can return word motion alone. The server sends audio and text to Cohere. Video frames stay local. Provider quotas and charges may apply. Keep local mode on loopback.

For CLI generation, run `pnpm prepare:clip --video examples/browser.mp4 --out artifacts/new.project.json`. Add `--intensity subtle` for less motion. CLI responses are cached privately by source hash and request settings. Use `--cacheOnly` to prohibit requests.

## Reopen a project

**Download project** saves timestamps, corrections, phrase boundaries, energy, scene IDs and motion parameters. Use the original video. SHA-256, dimensions, duration and versions are checked on import. Renaming is fine. Re-encoding changes the hash. WebVTT carries plain captions only.

On upload the local player checks the approved registry first, then any browser copy saved on this origin. Both restore automatically without Cohere calls. **Save in browser** opts into persistent storage of the transcript and project. **Forget browser copy** removes that copy. **Open saved project or VTT** imports a file manually.

To install a reviewed V2 project on a trusted local machine, run the following command with the matching files.

```sh
pnpm approve:project --video examples/browser.mp4 --project examples/browser.project.json
```

This validates and writes one complete JSON file per source hash under the ignored `media-private/projects/` directory. Use `--force` to replace an approval. The loopback lookup sends only the source hash, dimensions and duration to the local server. Keep this directory out of deployments. Lookup is disabled in public mode.

The approved podcast has editorial corrections, timed interruptions and revised choreography. Its media and project are private. A clean clone needs both files and the registration step to restore it automatically. With live processing configured, **Regenerate with Cohere** requests new transcription and planning, bypassing saved results. It leaves the approval unchanged. Output varies across runs.

## Render and verify

```sh
pnpm render:clip --video examples/browser.mp4 --project examples/browser.project.json --out artifacts/example.mp4
pnpm verify:master --video examples/browser.mp4 --project examples/browser.project.json --out artifacts/example.mp4 --report artifacts/plan.json
```

Use new output paths. Verification targets unscaled constant-rate AAC sources. The renderer caps the long edge at 1920 pixels. Font rasterization, frame presentation and compression can differ between browser and export.

## Tests and limits

```sh
pnpm generate:fixtures
pnpm lint
pnpm typecheck
pnpm test
pnpm test:export
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Automated tests use local fixtures and mocked inference. The example project was generated with live Cohere calls. English clips must be 0.5 to 90 seconds and at most 100 MiB. Prefer zero-origin H.264 MP4 with AAC. Review overlapping speech, names and semantic choices. There is no automatic speaker identification.

## License

The [MIT License](LICENSE) applies only to original Subtext source code. Third-party dependencies, external assets, model weights and the Clavicular recording are excluded. See [notices and attributions](NOTICES.md).
