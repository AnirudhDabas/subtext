# Notices

The [MIT License](LICENSE) applies only to original Subtext source code, copyright 2026 Anirudh Dabas. It grants no rights to third-party dependencies, external assets, model weights, example media or the Clavicular recording. Third-party licenses, attribution requirements and redistribution conditions remain in effect.

## Included assets

- The bundled Inter Latin 600 and 800 WOFF files come from @fontsource/inter 5.3.2 under the [SIL Open Font License 1.1](public/fonts/LICENSE.txt).
- The [Lucide notice](public/lucide-LICENSE.txt) covers lucide-react 1.91.0 and the Feather-derived icons.
- The example clip contains an original script and vector diagram with neutral eSpeak NG synthetic narration. The preview GIF is an excerpt of the captioned export. The [eSpeak NG](https://github.com/espeak-ng/espeak-ng) synthesizer was used offline and is not bundled. The JSON is a recorded project from Cohere Transcribe 2 and Command A+. The private podcast, its transcript and live credentials are excluded.

## Dependencies

The lockfile pins the packages. Run `pnpm licenses list` after installation for the platform-specific inventory.

| Direct packages | Package license |
| --- | --- |
| Next.js, React, React DOM, server-only, Zod | MIT |
| Mediabunny | [MPL 2.0](https://github.com/Vanilagy/mediabunny) |
| @fontsource/inter, lucide-react | OFL 1.1 and ISC respectively, with the bundled notices above |
| @napi-rs/canvas, tsx, Vitest and @types packages | MIT |
| Playwright and TypeScript | Apache 2.0 |
| Biome | MIT or Apache 2.0 |
| FFmpeg and ffprobe installer wrappers | LGPL 2.1 |

Native tools may have different licenses from their installers. The Windows FFmpeg and ffprobe executables tested here report GPL version 3 or later. They run as separate processes. Their binaries are not checked in. Review the exact distributions before redistributing a build. Set `FFMPEG_PATH` and `FFPROBE_PATH` to use compatible local binaries. The installed Windows tree also includes Lightning CSS (MPL 2.0), source-map-js (BSD 3-Clause), picocolors and semver (ISC). The Windows dependency tree includes Sharp with libvips and caniuse-lite data. Consult their Apache 2.0, LGPL and CC BY 4.0 notices when distributing those components.
