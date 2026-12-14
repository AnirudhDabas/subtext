# Subtext

Making subtitles a little more fun.

<p align="center">
  <img src="examples/preview.gif" width="420" alt="Subtext demo">
</p>

A little experiment using [Cohere](https://cohere.com)'s **Transcribe 2** and **Command A+** to give subtitles some imagination.

Transcribe 2 handles word-level timing. Command A+ figures out what might be worth visualizing. Subtext brings it together with synchronized captions and tiny animations.

## Run locally

Requires Node.js 24 and pnpm 10.

```bash
git clone https://github.com/AnirudhDabas/subtext.git
cd subtext
corepack enable pnpm
pnpm install
pnpm dev
```

Open `http://127.0.0.1:3000`.

Try the included video and saved project in `examples/` without an API key.

To generate captions for your own videos, configure `.env.local` using `.env.example` and your Cohere API key.

Generated animations can be refined and saved for reproducible playback.

## License

MIT. See [LICENSE](LICENSE) and [NOTICES.md](NOTICES.md).
