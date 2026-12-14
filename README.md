# subtext

Captions that illustrate what is being said.

Subtext is a video player with Off, Standard and Enhanced caption modes. Enhanced can add a short definition, scale drawing, spatial sketch, action or diagram above a caption. The words and playback position stay the same when you switch modes.

## Run locally

Use Node 24 and pnpm 10.34.1. The lockfile pins Next.js 16.5.1, React 19.3.1 and Mediabunny 1.66.7.

```sh
pnpm install --frozen-lockfile
pnpm generate:fixtures
pnpm dev
```

Open [the player](http://127.0.0.1:3000) or try the development [story](http://127.0.0.1:3000/?fixture=story) and [technical example](http://127.0.0.1:3000/?fixture=concept). Both use original test patterns, tones and manually timed synthetic captions. Fixture generation is optional. No authorized recording is bundled.

Open an MP4 or WebM and import its matching project JSON for offline playback. Plain WebVTT imports use native captions. Focus the player for Space, arrow keys, C, M and F. Settings include speed, static visuals and a transcript with seek buttons.

## Generate captions

Copy `.env.example` to `.env.local`. Set `SUBTEXT_LIVE_MODE=local`, your server-only `COHERE_API_KEY` and a random `SUBTEXT_SIGNING_SECRET` of at least 32 characters. Generate one with `node -p "require('crypto').randomBytes(32).toString('hex')"`. Restart the loopback server.

1. Choose Generate captions. Mediabunny and Web Audio extract mono 16 kHz audio while retaining gaps. The video stays on your device.
2. [Cohere Transcribe 2](https://docs.cohere.com/docs/transcribe) (`cohere-transcribe-2.0`) returns verbatim words and timestamps. Standard becomes available immediately.
3. [Command A+](https://docs.cohere.com/docs/command-a-plus) (`command-a-plus-05-2026`) proposes sparse events from the transcript. Code checks anchors, parses measurements and resolves conflicts. A failed plan leaves Standard usable.
4. Playback and MP4 export draw the same Canvas paths from media time. Neither calls a model.

Correct up to ten words locally. Changes clear visuals. A signed transcript permits two planning attempts within 30 minutes, including the original. Imported projects require fresh processing for a new plan. JSON includes the original words and corrections. Treat downloads as private.

## Prepare and render

Use recordings you can process and share. The first two commands call Cohere directly and may incur charges outside web quotas. Supply canonical mono 16 kHz PCM16 WAV for the smoke test.

```sh
pnpm check:live --audio media-private/sample.wav
pnpm prepare:clip --video media-private/clip.mp4 --out artifacts/clip.project.json
pnpm render:clip --video media-private/clip.mp4 --project artifacts/clip.project.json --out artifacts/clip.mp4 --mode enhanced
pnpm build:demo --video media-private/clip.mp4 --project artifacts/clip.project.json --rights "Owner permission and source attribution"
```

A browser project download can replace preparation. Use `--mode standard` without visuals. Rendering checks SHA-256 and metadata, then streams overlays to FFmpeg at 30 fps. The installer packages supply binaries on supported systems. Set `FFMPEG_PATH` and `FFPROBE_PATH` in your shell to override them. Building a demo copies reviewed files into `public/demo`. Restart the app to serve them. Viewers need no inference.

## Limits and verification

English single-speaker clips, 0.5 to 90 seconds, 100 MiB. Use zero-origin square-pixel H.264/AAC MP4 or supported WebM. Browser decoders vary. Illustrations require human review. No diarization or fact checking.

Live access defaults to disabled. Never expose local mode publicly. Public processing requires approved provider access, explicit public mode and approval flag, HTTPS origin, signing secret and shared Upstash Redis credentials. Global defaults are 12 calls per minute, 80 per day and 800 per rolling 30 days. Cancellation may still consume quota.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm render:clip --video artifacts/fixtures/delayed.mp4 --project artifacts/fixtures/delayed.json --out artifacts/delayed.mp4 --mode enhanced
pnpm test:export
```

Tested with synthetic media, Chromium, mocked HTTP contracts and local H.264/AAC export. Live Cohere and hosted Redis remain unverified. Inter is bundled under the [SIL Open Font License](public/fonts/LICENSE.txt). Controls use [Lucide](https://lucide.dev/license).
