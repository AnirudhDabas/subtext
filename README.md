# subtext

Subtext is a video player with Off, Standard and Enhanced caption modes. Standard preserves speech. Enhanced can add a small drawing above or beside the captions when a size, action or spatial relationship is easier to see than read. Related scenes reuse the same figures. Dialogue can run without any illustrations.

## Run locally

Use Node 24 and pnpm 10.34.1. The lockfile pins Next.js 16.5.1, React 19.3.1 and Mediabunny 1.66.7.

```sh
pnpm install --frozen-lockfile
pnpm generate:fixtures
pnpm dev
```

Open [the player](http://127.0.0.1:3000). The optional development [story](http://127.0.0.1:3000/?fixture=story) and [technical example](http://127.0.0.1:3000/?fixture=concept) use original test patterns, tones and manually timed captions. No podcast footage is distributed.

Open a video and import its matching project JSON to play offline. Plain WebVTT uses native captions. Focus the player for Space, arrows, C, M and F. Settings include speed, static visuals and a transcript with seek buttons.

## Process speech

Copy `.env.example` to `.env.local`. Set `SUBTEXT_LIVE_MODE=local`, your server-only `COHERE_API_KEY` and a random `SUBTEXT_SIGNING_SECRET` of at least 32 characters. Generate one with `node -p "require('crypto').randomBytes(32).toString('hex')"`. Restart the loopback server and use the exact configured origin.

1. Generate captions extracts mono 16 kHz audio using Mediabunny and Web Audio. Timestamped buffers preserve silence and delayed starts. Video stays local.
2. [Cohere Transcribe 2](https://docs.cohere.com/docs/transcribe) (`cohere-transcribe-2.0`) returns verbatim words with timestamps. Standard is available immediately.
3. [Command A+](https://docs.cohere.com/docs/command-a-plus) (`command-a-plus-05-2026`) receives the transcript and proposes structured events. Code checks anchors, parses quantities and schedules nonoverlapping scenes. Failed planning leaves Standard usable.
4. Playback and local export draw the same Canvas paths from media time. Neither calls a model.

Up to ten local word corrections keep the original timings and clear stale scenes. A signed transcript allows two planning attempts within 30 minutes. Imported projects require fresh processing to replan.

## Prepare and export

Use media you have permission to process. CLI inference may incur charges outside web quotas.

```sh
pnpm prepare:clip --video media-private/clip.mp4 --out artifacts/clip.json
pnpm render:clip --video media-private/clip.mp4 --project artifacts/clip.json --out artifacts/clip.mp4 --mode enhanced
pnpm verify:master --video media-private/clip.mp4 --project artifacts/clip.json --out artifacts/clip.mp4
```

A downloaded browser project can replace preparation. Use `--mode standard` without visuals. FFmpeg preserves supported constant frame rates and copies AAC. Other inputs use 30 fps or AAC encoding as needed. The long edge is capped at 1920 pixels. Master verification targets unscaled, source-rate AAC recordings. Installer packages provide binaries. Set `FFMPEG_PATH` and `FFPROBE_PATH` in your shell to override them.

Prepare with `--transcriptOnly` to review speech first. Pass `--corrections fixes.json` with an array of `{id,text}` replacements. Optional `--review review.json` follows [the review schema](lib/core/review.ts) for cue breaks, overlapping speech, cuts, placement and bounded holds. The CLI caches private results under `artifacts/cohere-cache` by media hash and request settings. Use `--cacheOnly` to prohibit network calls. Delete local artifacts when no longer needed.

## Limits and checks

English clips, 0.5 to 90 seconds, 100 MiB. Use zero-origin square-pixel H.264/AAC MP4 or supported WebM. Review overlapping voices, names and interpretations manually. No diarization or fact checking.

Live access defaults to disabled. Public mode requires approved access, HTTPS origin, explicit approval, secrets and shared Upstash Redis quotas. Never expose local mode publicly.

Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm exec playwright install chromium` and `pnpm test:e2e`. Both pinned models and a reviewed 56.064-second export were exercised locally. Hosted Redis remains unverified.

[Inter](public/fonts/LICENSE.txt) and [Lucide](public/lucide-LICENSE.txt) are bundled locally.
