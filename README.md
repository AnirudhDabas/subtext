# Subtext

*Context-aware subtitles that turn spoken language into synchronized visual animations.*

<p align="center">
  <img src="examples/preview.gif" width="420" alt="As the narrator explains browser caching, a document slips into a tray above saves and comes back out above loads.">
</p>

Watch the words **saves** and **loads**. The browser diagram and synthesized narration are part of the [original clip](examples/browser.mp4). The document and tray above the captions come from the [saved project](examples/browser.project.json), generated with Cohere without editorial adjustments.

## How it works

Standard captions show complete phrases. Enhanced reveals each word as it is spoken and can illustrate a relationship, movement or change in scale. Both use the video's playback clock.

```text
Video → mono audio → Transcribe 2 → timed words → Standard captions
           │                             │
           │                         Command A+
           ↓                             ↓
      word energy                 proposed events
           └───────────┬─────────────────┘
                validate and schedule
                       ↓
               saved motion plan
                       ↓
         media time → Canvas → player or MP4
```

1. **Transcription.** The browser decodes audio locally. [Cohere Transcribe 2](lib/server/cohere.ts) (`cohere-transcribe-2.0`) supplies word timestamps. Subtext measures [relative RMS energy](lib/media/energy.ts) over each interval to adjust word entrances.
2. **Planning.** [Command A+](lib/server/motion.ts) (`command-a-plus-05-2026`) reads the transcript in context and proposes actions, anchor words and scene relationships as structured JSON.
3. **Compilation.** The [planner](lib/server/sequence.ts) filters competing proposals, assigns gestures and fits them to phrase boundaries. A [validated motion plan](lib/core/motion.ts) stores word IDs, timing parameters and drawing choices. A phrase can have word motion alone.
4. **Playback.** The [shared renderer](lib/render/kinetic.ts) measures whole lines before revealing words. Seeking and export evaluate the same plan at an absolute media time. Playback makes no model calls.

## Run locally

Use Node.js 24.14.0 and pnpm 10.34.1.

```sh
git clone https://github.com/AnirudhDabas/subtext.git
cd subtext
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm dev
```

Open [the player](http://127.0.0.1:3000). Choose **Open video** and select `examples/browser.mp4`. Choose **Open saved project or VTT** and select `examples/browser.project.json`. Play with **Enhanced** enabled. Import, playback and export work without credentials.

## Generate new captions

Copy `.env.example` to `.env.local`. Set `SUBTEXT_LIVE_MODE=local`, supply a server-only `COHERE_API_KEY` and set `SUBTEXT_SIGNING_SECRET` to a separate random value. Generate one locally.

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Restart the server on the configured loopback origin. Open a video you have permission to process and choose **Generate new captions**. **Expressive** is the default. **Subtle** reduces emphasis and spaces events farther apart. The server sends audio and transcript text to Cohere. Video frames stay local. Model access, quotas and charges depend on your account.

For CLI generation, run `pnpm prepare:clip --video examples/browser.mp4 --out artifacts/new.project.json`. The CLI caches responses by source hash, model and settings. Add `--cacheOnly` to prohibit requests.

## Reopen a project

**Download project** saves the transcript, corrections, phrase boundaries, energy and scene plan. Keep it private. Imports check the source SHA-256, dimensions, duration and compatible schema and renderer versions. Renaming the video is safe. Re-encoding changes its hash. WebVTT carries plain captions only.

To restore a reviewed project automatically on a trusted local machine, register it once.

```sh
pnpm approve:project --video examples/browser.mp4 --project examples/browser.project.json
```

On video selection the player checks the local `media-private/projects/` registry first, then any copy saved with **Save in browser** on this origin. Registry lookup is disabled in public mode. **Regenerate with Cohere** bypasses saved results and leaves approvals intact.

A saved project reproduces the exact timeline. The private podcast demo includes manual transcript corrections, timed interruptions and revised choreography. Its recording and project are excluded. Fresh inference can produce different choices.

## Export and verify

```sh
pnpm render:clip --video examples/browser.mp4 --project examples/browser.project.json --out artifacts/example.mp4
pnpm verify:master --video examples/browser.mp4 --project examples/browser.project.json --out artifacts/example.mp4 --report artifacts/plan.json
```

Use new output paths. Verification checks timing, audio and caption bounds for unscaled constant-rate AAC sources. Export caps the long edge at 1920 pixels. Font rasterization, frame presentation and encoding can vary by browser and platform.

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
pnpm audit
```

Automated tests use local fixtures and mocked inference. Use English clips of 0.5 to 90 seconds, up to 100 MiB. Prefer H.264 MP4 with AAC starting at zero. Review names, overlapping speech and semantic choices. Speakers are not identified automatically.

## License

The [MIT License](LICENSE) covers original Subtext code only. Third-party dependencies, external assets, model weights and the Clavicular recording are excluded. See [notices and attributions](NOTICES.md).
