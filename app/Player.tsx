"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Captions,
  Settings2,
  RotateCcw,
} from "lucide-react";
import type { Project, Mode } from "../lib/core/project";
import { type Cue, vtt } from "../lib/core/cues";
import { contained, drawOverlay, invalidate } from "../lib/render/overlay";

type Props = {
  external?: Cue[];
  src: string;
  project?: Project;
  mode: Mode;
  choose: (m: Mode) => void;
  loaded: (v: HTMLVideoElement) => void;
  failed: () => void;
};
const time = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
export function Player({ external, src, project, mode, choose, loaded, failed }: Props) {
  const wrapper = useRef<HTMLElement>(null),
    video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const transcript = useRef<HTMLDialogElement>(null);
  const [playing, play] = useState(false),
    [now, update] = useState(0),
    [duration, length] = useState(0);
  const [volume, level] = useState(1),
    [rate, speed] = useState(1),
    [full, expand] = useState(false),
    [menu, show] = useState(""),
    [still, freeze] = useState(false);
  const [cue, text] = useState(""),
    [fallback, native] = useState(false);
  const ready = project?.enhancement.status === "ready";
  useEffect(() => {
    if (fallback && mode === "enhanced") choose("standard");
  }, [fallback, mode, choose]);
  useEffect(() => {
    const changed = () => expand(document.fullscreenElement === wrapper.current);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  useEffect(() => {
    const v = video.current,
      cvs = canvas.current;
    if (!v || !cvs || fallback) return;
    const c = cvs.getContext("2d");
    if (!c) {
      native(true);
      return;
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0,
      h = 0,
      frame = 0,
      last = "",
      alive = true;
    function paint(seconds: number) {
      if (!c || !v || !alive) return;
      const t = v.ended ? -1 : Math.round(seconds * 1000);
      drawOverlay(c, project, t, w, h, mode, still || reduce.matches);
      const s =
        mode === "off"
          ? ""
          : (project?.cues.find((q) => q.startMs <= t && t < q.endMs)?.text ?? "");
      if (last !== s) {
        last = s;
        text(s);
      }
    }
    text("");
    function resize() {
      if (!v || !cvs || !c || !v.videoWidth) return;
      const rect = contained(v.clientWidth, v.clientHeight, v.videoWidth, v.videoHeight);
      const d = project?.kinetic
        ? Math.min(3, Math.max(devicePixelRatio, 1080 / Math.max(rect.width, rect.height, 1)))
        : Math.min(2, devicePixelRatio);
      w = rect.width;
      h = rect.height;
      Object.assign(cvs.style, {
        left: rect.left + "px",
        top: rect.top + "px",
        width: w + "px",
        height: h + "px",
      });
      cvs.width = Math.round(w * d);
      cvs.height = Math.round(h * d);
      c.setTransform(d, 0, 0, d, 0, 0);
      paint(v.currentTime);
    }
    const rv = typeof v.requestVideoFrameCallback === "function";
    const stop = () => {
      if (rv) v.cancelVideoFrameCallback(frame);
      else cancelAnimationFrame(frame);
    };
    function tick() {
      if (!alive || !v || v.paused || v.seeking || v.ended) return;
      frame = rv
        ? v.requestVideoFrameCallback((_, meta) => {
            paint(meta.mediaTime);
            tick();
          })
        : requestAnimationFrame(() => {
            paint(v.currentTime);
            tick();
          });
    }
    const reset = () => {
      stop();
      paint(v.currentTime);
      tick();
    };
    const events = ["pause", "play", "seeked", "seeking", "ended", "ratechange", "loadeddata"];
    for (const e of events) v.addEventListener(e, reset);
    v.addEventListener("loadedmetadata", resize);
    reduce.addEventListener("change", reset);
    const observer = new ResizeObserver(resize);
    observer.observe(v);
    Promise.all([
      document.fonts.load("600 20px Inter"),
      document.fonts.load("800 20px SubtextDisplay"),
    ])
      .then(() => {
        if (alive) {
          invalidate(c);
          resize();
        }
      })
      .catch(() => {
        if (alive) native(true);
      });
    resize();
    reset();
    return () => {
      alive = false;
      stop();
      observer.disconnect();
      reduce.removeEventListener("change", reset);
      for (const e of events) v.removeEventListener(e, reset);
      v.removeEventListener("loadedmetadata", resize);
    };
  }, [project, mode, still, fallback]);
  useEffect(() => {
    const list = external ?? (fallback ? project?.cues : undefined);
    if (!list || mode === "off" || !video.current) return;
    const track = document.createElement("track"),
      url = URL.createObjectURL(new Blob([vtt(list)], { type: "text/vtt" }));
    track.kind = "captions";
    track.src = url;
    track.srclang = "en";
    video.current.append(track);
    track.track.mode = "showing";
    return () => {
      track.remove();
      URL.revokeObjectURL(url);
    };
  }, [external, fallback, project, mode]);
  function toggle() {
    const v = video.current;
    if (v?.paused) v.play().catch(() => {});
    else v?.pause();
  }
  function fullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (full) {
      expand(false);
      return;
    }
    const el = wrapper.current;
    if (el?.requestFullscreen) el.requestFullscreen().catch(() => expand(true));
    else expand(true);
  }
  function mute() {
    const v = video.current;
    if (v) {
      if (!v.volume) v.volume = 1;
      v.muted = !v.muted;
    }
  }
  function keys(e: KeyboardEvent) {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const v = video.current;
    if (!v) return;
    if (e.key === "Escape") {
      show("");
      if (full && !document.fullscreenElement) expand(false);
      return;
    }
    if (e.target !== e.currentTarget) return;
    switch (e.key.toLowerCase()) {
      case " ":
        toggle();
        break;
      case "f":
        fullscreen();
        break;
      case "m":
        mute();
        break;
      case "c":
        if (project || external)
          choose(
            mode === "off"
              ? "standard"
              : mode === "standard" && ready && !fallback
                ? "enhanced"
                : "off",
          );
        break;
      case "arrowleft":
        v.currentTime = Math.max(0, v.currentTime - 5);
        break;
      case "arrowright":
        v.currentTime = Math.min(duration, v.currentTime + 5);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
  return (
    <section
      className={"player " + (full ? "full" : "")}
      ref={wrapper}
      aria-label="Video player"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Focus scopes media shortcuts to the player.
      tabIndex={0}
      onKeyDown={keys}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show("");
      }}
    >
      <div className="frame">
        {/* biome-ignore lint/a11y/useMediaCaption: Synchronized text is adjacent and the native fallback track loads dynamically. */}
        <video
          ref={video}
          src={src}
          playsInline
          preload="auto"
          onLoadedMetadata={(e) => {
            e.currentTarget.classList.toggle(
              "portrait",
              e.currentTarget.videoHeight > e.currentTarget.videoWidth,
            );
            e.currentTarget.classList.toggle(
              "square",
              e.currentTarget.videoHeight === e.currentTarget.videoWidth,
            );
            length(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0);
            loaded(e.currentTarget);
          }}
          onError={failed}
          onTimeUpdate={(e) => update(e.currentTarget.currentTime)}
          onPlay={() => play(true)}
          onPause={() => play(false)}
          onVolumeChange={(e) => level(e.currentTarget.muted ? 0 : e.currentTarget.volume)}
        />
        {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: Canvas has no interactive descendants or tab stop. */}
        <canvas ref={canvas} aria-hidden="true" hidden={fallback} />
        <button
          className="surface"
          type="button"
          tabIndex={-1}
          aria-label="Toggle video"
          onClick={() => {
            wrapper.current?.focus();
            if (menu) show("");
            else toggle();
          }}
          onDoubleClick={fullscreen}
        />
        <span className="sr">{cue}</span>
      </div>
      <div className="controls">
        <input
          className="seek"
          aria-label="Seek"
          type="range"
          min="0"
          max={duration || 1}
          value={now}
          step=".01"
          aria-valuetext={time(now)}
          style={{ "--progress": (100 * now) / (duration || 1) + "%" } as React.CSSProperties}
          onChange={(e) => {
            if (video.current) video.current.currentTime = Number(e.target.value);
            update(Number(e.target.value));
          }}
        />
        <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
          {playing ? (
            <Pause fill="currentColor" />
          ) : now === duration ? (
            <RotateCcw />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <button type="button" aria-label={volume ? "Mute" : "Unmute"} onClick={mute}>
          {volume ? <Volume2 /> : <VolumeX />}
        </button>
        <input
          aria-label="Volume"
          className="volume"
          type="range"
          min="0"
          max="1"
          step=".01"
          value={volume}
          onChange={(e) => {
            const v = video.current;
            if (v) {
              v.muted = false;
              v.volume = Number(e.target.value);
            }
          }}
        />
        <span className="time">
          {time(now)} <span>/ {time(duration)}</span>
        </span>
        <button
          type="button"
          aria-label={"Captions: " + mode}
          aria-expanded={menu === "cc"}
          disabled={!project && !external}
          className={mode === "off" ? "" : "on"}
          onClick={() => show(menu === "cc" ? "" : "cc")}
        >
          <Captions />
          <span className="mode">{mode}</span>
        </button>
        <button
          type="button"
          aria-label="Playback settings"
          aria-expanded={menu === "settings"}
          onClick={() => show(menu === "settings" ? "" : "settings")}
        >
          <Settings2 />
          <span className="mode">{rate}×</span>
        </button>
        <button
          type="button"
          aria-label={full ? "Exit fullscreen" : "Fullscreen"}
          onClick={fullscreen}
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
        {menu && (
          <div className="pop">
            {menu === "cc" ? (
              (["off", "standard", "enhanced"] as const).map((m) => (
                <button
                  type="button"
                  aria-pressed={mode === m}
                  disabled={m === "enhanced" && (!ready || fallback)}
                  key={m}
                  onClick={() => {
                    choose(m);
                    show("");
                  }}
                >
                  {m}
                </button>
              ))
            ) : (
              <>
                <label>
                  Speed
                  <select
                    aria-label="Playback rate"
                    value={rate}
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      speed(r);
                      if (video.current) video.current.playbackRate = r;
                    }}
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
                      <option value={n} key={n}>
                        {n}×
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mobile-volume">
                  Volume
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step=".01"
                    value={volume}
                    onChange={(e) => {
                      if (video.current) {
                        video.current.muted = false;
                        video.current.volume = Number(e.target.value);
                      }
                    }}
                  />
                </label>
                <label>
                  Static visuals
                  <input
                    type="checkbox"
                    checked={still}
                    onChange={(e) => freeze(e.target.checked)}
                  />
                </label>
                {(project || external) && (
                  <button
                    type="button"
                    onClick={() => {
                      show("");
                      transcript.current?.showModal();
                    }}
                  >
                    Transcript
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {fallback && project && (
        <small role="status">
          Caption canvas or bundled fonts unavailable. Using native captions.
        </small>
      )}
      <dialog ref={transcript} aria-label="Transcript">
        <button type="button" onClick={() => transcript.current?.close()}>
          Close transcript
        </button>
        {(external ?? project?.cues)?.map((q) => (
          <button
            className="jump"
            type="button"
            key={q.id}
            onClick={() => {
              if (video.current) video.current.currentTime = q.startMs / 1000;
              transcript.current?.close();
              wrapper.current?.focus();
            }}
          >
            {time(q.startMs / 1000)} {q.text}
          </button>
        ))}
      </dialog>
    </section>
  );
}
