"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type LucideIcon,
  Bookmark,
  BookmarkMinus,
  History,
  FolderOpen,
  Download,
  FileInput,
  TextCursorInput,
  X,
  ArrowUpFromLine,
} from "lucide-react";
import { z } from "zod";
import { Player } from "./Player";
import {
  type Media,
  type Fixes,
  transcript,
  patches,
  corrected,
  MODEL,
} from "../lib/core/transcript";
import { ProjectError, type Project, type Mode, verify, project } from "../lib/core/project";
import { parseVtt } from "../lib/core/vtt";
import { type Cue, vtt } from "../lib/core/cues";
import { motionIntensity } from "../lib/core/motion";
import { wordEnergy } from "../lib/media/energy";
import { audio, identify, conversion } from "../lib/media/browser";

type Source = { file: File; rights?: string; data?: unknown };
export default function Workspace({ live, demo }: { live: boolean; demo: string }) {
  const picker = useRef<HTMLInputElement>(null),
    pending = useRef<AbortController | null>(null);
  const [source, set] = useState<Source>(),
    [id, next] = useState(0),
    [error, warn] = useState(""),
    [drag, over] = useState(false);
  const open = useCallback((s?: Source) => {
    pending.current?.abort();
    if (s && (!s.file.size || s.file.size > 104857600 || !/[.](mp4|webm)$/i.test(s.file.name))) {
      warn("Choose an MP4 or WebM up to 100 MiB.");
      return;
    }
    warn("");
    set(s);
    next((x) => x + 1);
  }, []);
  useEffect(() => {
    if (!demo) return;
    const job = new AbortController();
    pending.current = job;
    async function sample() {
      const get = async (name: string) => {
        const r = await fetch(demo + name, { signal: job.signal });
        if (!r.ok) throw Error();
        return r;
      };
      const manifest = z
        .object({ video: z.enum(["clip.mp4", "clip.webm"]), rights: z.string().max(500) })
        .parse(await (await get("manifest.json")).json());
      const data = await (await get("project.json")).json();
      const file = new File([await (await get(manifest.video)).blob()], manifest.video);
      if (!job.signal.aborted) open({ file, data, rights: manifest.rights });
    }
    sample().catch(() => {
      if (!job.signal.aborted) warn("Sample unavailable. Open a local video.");
    });
    return () => job.abort();
  }, [demo, open]);
  const button = (
    <button
      type="button"
      className={source ? "secondary" : "primary"}
      onClick={() => picker.current?.click()}
    >
      <FolderOpen />
      Open video
    </button>
  );
  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        over(true);
      }}
      onDragLeave={() => over(false)}
      onDrop={(e) => {
        e.preventDefault();
        over(false);
        if (e.dataTransfer.files[0]) open({ file: e.dataTransfer.files[0] });
      }}
    >
      <input
        hidden
        ref={picker}
        type="file"
        aria-label="Video file"
        accept=".mp4,.webm"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) open({ file });
          e.target.value = "";
        }}
      />
      <header>
        <h1>
          <svg width="29" height="24" viewBox="0 0 29 24" aria-hidden="true">
            <rect
              x="1"
              y="2"
              width="27"
              height="20"
              rx="5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path
              d="M7 11h5m4 0h6M7 16h15"
              stroke="#e7b77f"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </svg>
          subtext
        </h1>
        {source ? (
          <div>
            {button}
            <button type="button" aria-label="Close video" onClick={() => open()}>
              <X />
            </button>
          </div>
        ) : (
          <span>English clips up to 90 seconds</span>
        )}
      </header>
      {source ? (
        <Clip key={id} source={source} live={live} />
      ) : (
        <section className={"empty " + (drag ? "drag" : "")}>
          <div className="emblem">
            <svg
              viewBox="0 0 104 82"
              width="104"
              height="82"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="6" width="86" height="68" rx="12" stroke="#4c4e51" strokeWidth="2" />
              <path d="M45 22 Q43 21 43 24V41Q43 44 46 42L61 34Q64 32 61 31Z" fill="#eeeae4" />
              <path d="M27 54H49 M56 54H77 M33 62H71" stroke="#e7b77f" strokeWidth="3.5" />
            </svg>
          </div>
          <h2>Captions that illustrate what is being said.</h2>
          {button}
          <span>or drop an MP4 or WebM here</span>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>Powered by Cohere Transcribe 2 and Command A+</footer>
    </main>
  );
}
function save(name: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
class Failure extends Error {}
async function post(path: string, body: BodyInit, signal: AbortSignal) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": path === "annotate" ? "application/json" : "audio/wav" },
    body,
    signal,
  });
  const data = await r.json();
  if (!r.ok) {
    const wait = r.status === 429 && data.error.retryAfterSeconds;
    throw new Failure(data.error.message + (wait ? " Retry in " + wait + " seconds." : ""));
  }
  return data;
}
const origins = {
  approved: "Approved project restored.",
  browser: "Browser copy restored.",
  import: "Saved project loaded.",
  edited: "Edited captions.",
  transcribed: "New transcription from Cohere.",
  generated: "New captions generated with Cohere.",
};
function ProjectButton({
  label,
  short,
  icon: Icon,
  onClick,
}: {
  label: string;
  short: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="project-action"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon />
      <span>{label}</span>
      <span className="short">{short}</span>
    </button>
  );
}

function Clip({ source, live }: { source: Source; live: boolean }) {
  const { file, data, rights } = source;
  const [external, track] = useState<Cue[]>();
  const [url, setURL] = useState(""),
    [m, setMedia] = useState<Media>(),
    [p, set] = useState<Project>(),
    [mode, select] = useState<Mode>("off");
  const [remembered, remember] = useState(false);
  const [intensity, setIntensity] = useState<z.infer<typeof motionIntensity>>("expressive");
  const [origin, describe] = useState<keyof typeof origins>();
  const [busy, stage] = useState(""),
    [message, tell] = useState(""),
    [attempts, count] = useState(0);
  const token = useRef(""),
    job = useRef<AbortController | null>(null),
    choice = useRef(false),
    importer = useRef<HTMLInputElement>(null),
    cached = useRef<Uint8Array<ArrayBuffer> | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setURL(u);
    return () => {
      job.current?.abort();
      URL.revokeObjectURL(u);
    };
  }, [file]);
  // Only cache on explicit request. A hit never authorizes inference or automatic replacement.
  const storageKey = (media: Media) => "subtext:project:" + media.sha256;
  function storeLocal(media: Media, project?: Project) {
    try {
      if (project) localStorage.setItem(storageKey(media), JSON.stringify(project));
      else localStorage.removeItem(storageKey(media));
      remember(!!project);
      tell(project ? "Project and transcript saved in this browser." : "Browser copy removed.");
    } catch {
      tell("Browser storage unavailable. Download the project JSON instead.");
    }
  }
  function openLocal(media: Media) {
    try {
      const raw = localStorage.getItem(storageKey(media));
      if (!raw || raw.length > 524288) throw Error();
      restore(JSON.parse(raw), media, "browser");
    } catch {
      tell("Cannot read the browser copy. Open the saved project JSON.");
    }
  }
  function restore(input: unknown, media: Media, label: keyof typeof origins = "import") {
    try {
      const q = verify(input, media);
      track(undefined);
      set(q);
      token.current = "";
      select(q.enhancement.status === "ready" ? "enhanced" : "standard");
      describe(label);
      tell(q.cues.length ? "" : "No speech found.");
    } catch (err) {
      tell(err instanceof ProjectError ? err.message : "Invalid project.");
    }
  }
  async function loaded(v: HTMLVideoElement) {
    if (!Number.isFinite(v.duration)) return tell(conversion);
    try {
      const info = await identify(file, v);
      if (!v.isConnected) return;
      if (data) restore(data, info);
      else {
        let saved = false;
        try {
          saved = localStorage.getItem(storageKey(info)) !== null;
        } catch {
          /* Browser storage is optional. */
        }
        remember(saved);
        if (
          location.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(location.hostname)
        ) {
          const controller = new AbortController();
          job.current = controller;
          try {
            const response = await fetch("/approved-project", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(info),
              signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
            });
            if (response.status === 200) {
              const input = await response.json();
              if (!v.isConnected) return;
              restore(input, info, "approved");
              setMedia(info);
              return;
            }
            if (response.status !== 204) throw Error();
          } catch {
            if (!v.isConnected) return;
            tell(
              "Cannot load the local approved project. Check its media and version or open the JSON.",
            );
            setMedia(info);
            return;
          }
        }
        if (saved) openLocal(info);
      }
      setMedia(info);
    } catch (err) {
      tell(err instanceof Error && err.message.startsWith("Use a") ? err.message : conversion);
    }
  }
  async function processClip(previous?: Project) {
    if (!m) return;
    const controller = new AbortController();
    job.current = controller;
    const signal = controller.signal;
    choice.current = false;
    tell("");
    let current = previous;
    try {
      if (!current) {
        stage("Preparing audio");
        const bytes = cached.current ?? (await audio(file, m, signal));
        signal.throwIfAborted();
        cached.current = bytes;
        stage("Transcribing with Cohere");
        const result = await post("transcribe", bytes, signal);
        signal.throwIfAborted();
        current = project(m, transcript.parse(result.transcript), "cohere");
        token.current = z.string().min(1).parse(result.token);
        count(0);
        track(undefined);
        set(current);
        describe("transcribed");
        if (!choice.current) select("standard");
        if (!current.cues.length) {
          tell("No speech found.");
          return;
        }
      }
      stage("Adding visual context");
      count(previous ? attempts + 1 : 1);
      const answer = await post(
        "annotate",
        JSON.stringify({
          plannerVersion: 2,
          intensity,
          transcript: current.transcript,
          token: token.current,
          corrections: current.corrections,
        }),
        signal,
      );
      signal.throwIfAborted();
      if (
        answer.model !== MODEL ||
        ![1, 2].includes(answer.plannerVersion) ||
        answer.status !== "ready"
      )
        throw Error();
      const plan =
        answer.plannerVersion === 2 && cached.current
          ? {
              kinetic: {
                version: 2,
                model: MODEL,
                groups: answer.groups,
                events: answer.events,
                overlaps: [],
                energy: wordEnergy(cached.current, current.transcript.words),
              },
              scenes: [],
            }
          : { scenes: answer.scenes };
      const q = verify({ ...current, enhancement: { model: MODEL, status: "ready" }, ...plan }, m);
      set(q);
      describe("generated");
      if (!choice.current) select("enhanced");
      if (!q.scenes.length && !q.kinetic?.events.length)
        tell("No additional visual context needed.");
    } catch (err) {
      if (signal.aborted) return;
      if (current) set({ ...current, enhancement: { status: "unavailable" } });
      tell(
        (current ? "Visual captions unavailable. " : "") +
          (err instanceof Failure
            ? err.message
            : current
              ? "Try again."
              : err instanceof Error && /^(No audio|Audio decoding)/.test(err.message)
                ? err.message
                : conversion),
      );
    } finally {
      if (!signal.aborted) stage("");
    }
  }
  function edit(f: Fixes) {
    if (!p) return;
    set(project(p.media, p.transcript, p.provenance, f));
    select("standard");
    describe("edited");
    tell("Saved locally. Visuals cleared.");
  }
  return (
    <div className="clip">
      {url && (
        <Player
          external={external}
          src={url}
          loaded={loaded}
          project={p}
          mode={mode}
          choose={(x) => {
            choice.current = true;
            select(x);
          }}
          failed={() => {
            setMedia(undefined);
            tell("Cannot play this file. " + conversion);
          }}
        />
      )}
      <div className="tools">
        <div className="notices">
          {origin && <small role="status">{origins[origin]}</small>}
          <div role="status">{message}</div>
          {p?.provenance === "synthetic-fixture" && (
            <small>Synthetic fixture. Manually timed test captions.</small>
          )}
          {!!p?.corrections.length && <small>Locally corrected captions</small>}
          {rights && <small>{rights}</small>}
        </div>
        <div className="actions">
          {busy ? (
            <>
              <span role="status">{busy}</span>
              <button
                type="button"
                onClick={() => {
                  job.current?.abort();
                  stage("");
                  tell("Cancelled.");
                }}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              {m && remembered && origin !== "browser" && (
                <ProjectButton
                  icon={History}
                  label="Open browser copy"
                  short="Reopen"
                  onClick={() => openLocal(m)}
                />
              )}
              {m && (
                <ProjectButton
                  icon={FileInput}
                  label="Open saved project or VTT"
                  short="Import"
                  onClick={() => importer.current?.click()}
                />
              )}
              {m && (remembered || p) && !data && (
                <ProjectButton
                  icon={remembered ? BookmarkMinus : Bookmark}
                  label={remembered ? "Forget browser copy" : "Save in browser"}
                  short={remembered ? "Forget" : "Save"}
                  onClick={() => storeLocal(m, remembered ? undefined : p)}
                />
              )}
              {p && (
                <>
                  <Correction p={p} edit={edit} />
                  <ProjectButton
                    icon={Download}
                    label="Download captions"
                    short="VTT"
                    onClick={() => save("captions.vtt", vtt(p.cues), "text/vtt")}
                  />
                  <ProjectButton
                    icon={Download}
                    label="Download project"
                    short="Project"
                    onClick={() =>
                      save("subtext.project.json", JSON.stringify(p), "application/json")
                    }
                  />
                </>
              )}
              {live && m && (
                <div className="consent">
                  <span>
                    Generating captions sends audio and text to Cohere. Your video stays on this
                    device.
                  </span>
                  <label>
                    <span>Animation intensity</span>
                    <select
                      aria-label="Animation intensity"
                      value={intensity}
                      onChange={(e) => setIntensity(motionIntensity.parse(e.target.value))}
                    >
                      <option value="expressive">Expressive</option>
                      <option value="subtle">Subtle</option>
                    </select>
                  </label>
                  {p &&
                  p.enhancement.status !== "ready" &&
                  token.current &&
                  attempts < 2 &&
                  p.cues.length ? (
                    <button className="primary" type="button" onClick={() => processClip(p)}>
                      Retry enhancement
                    </button>
                  ) : (
                    <button className="primary" type="button" onClick={() => processClip()}>
                      <ArrowUpFromLine />
                      {p ? "Regenerate with Cohere" : "Generate new captions"}
                    </button>
                  )}
                </div>
              )}
              <input
                hidden
                type="file"
                aria-label="Project file"
                accept=".json,.vtt"
                ref={importer}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (m && f) {
                    if (!f.size) return tell("The project file is empty.");
                    if (f.size > 524288) return tell("Project exceeds 512 KiB.");
                    try {
                      const raw = await f.text();
                      if (/\.vtt$/i.test(f.name)) {
                        track(parseVtt(raw, m.durationMs));
                        set(undefined);
                        describe(undefined);
                        token.current = "";
                        select("standard");
                        tell("Local WebVTT captions.");
                      } else restore(JSON.parse(raw), m);
                    } catch {
                      tell("Choose matching project JSON or plain WebVTT.");
                    }
                  }
                }}
              />
              {!live && !external && !data && m && (
                <details>
                  <summary>Live captions disabled</summary>Open a saved project or plain WebVTT, or{" "}
                  <a href="/local.txt">set up local processing</a>.
                </details>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
function Correction({ p, edit }: { p: Project; edit: (f: Fixes) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fixes, change] = useState<Fixes>([]),
    [err, warn] = useState("");
  return (
    <>
      <ProjectButton
        icon={TextCursorInput}
        label="Correct captions"
        short="Edit"
        onClick={() => {
          change(p.corrections);
          warn("");
          dialog.current?.showModal();
        }}
      />
      <dialog ref={dialog} aria-label="Correct captions">
        <h2>Correct captions</h2>
        <p>Replace up to 10 words. Saving clears illustrations and keeps the timing.</p>
        <div className="words">
          {corrected(p.transcript, []).words.map((w) => {
            const value = fixes.find((x) => x.id === w.id)?.text ?? w.text;
            return (
              <input
                key={w.id}
                aria-label={"Word " + (w.id + 1)}
                maxLength={128}
                style={{ width: Math.min(28, Math.max(4, value.length + 2)) + "ch" }}
                value={value}
                onChange={(e) => {
                  const text = e.target.value,
                    a = fixes.filter((x) => x.id !== w.id);
                  if (w.text !== text) a.push({ id: w.id, text });
                  change(a);
                }}
              />
            );
          })}
        </div>
        <p role="alert">{err}</p>
        <button type="button" onClick={() => dialog.current?.close()}>
          Cancel
        </button>
        <button
          className="primary"
          type="button"
          onClick={() => {
            if (!patches.safeParse(fixes).success)
              return warn("Use one word per field, up to 32 characters and 10 changes.");
            if (JSON.stringify(fixes) !== JSON.stringify(p.corrections)) edit(fixes);
            dialog.current?.close();
          }}
        >
          Save changes
        </button>
      </dialog>
    </>
  );
}
