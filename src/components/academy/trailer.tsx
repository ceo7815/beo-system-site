"use client";

import { useRef, useState } from "react";

export function CourseTrailer({
  videoUrl,
  poster,
  title,
  playLabel = "הפעלת טריילר",
  labelPrefix = "טריילר",
}: {
  videoUrl: string;
  poster: string;
  title: string;
  playLabel?: string;
  labelPrefix?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function play() {
    setStarted(true);
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    void video.play().catch(() => undefined);
  }

  return (
    <div className="academy-cover academy-trailer">
      <video
        ref={videoRef}
        className="h-full w-full"
        poster={poster}
        preload="none"
        playsInline
        muted
        controls={started}
        src={started ? videoUrl : undefined}
        aria-label={`${labelPrefix}: ${title}`}
      />
      {started ? null : (
        <button type="button" className="academy-trailer-play" onClick={play}>
          {playLabel}
        </button>
      )}
    </div>
  );
}

/** Renders nothing until a real quote exists. Do not pass invented reviews. */
export function Testimonials({ items }: { items: { quote: string; name: string }[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-12">
      <h2 className="text-3xl font-semibold">מה אומרים בוגרי הקורס</h2>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.name} className="academy-card">
            <p className="leading-8">{item.quote}</p>
            <p className="mt-2 text-sm text-muted">{item.name}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
