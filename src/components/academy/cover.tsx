"use client";

import { useState } from "react";

const coverStyle = { width: "100%", height: "100%", objectFit: "cover" as const };

function CoverImage({
  src,
  alt,
  width,
  height,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
}) {
  const [failed, setFailed] = useState(!src);
  if (failed) return <div className="academy-cover-fallback" role="img" aria-label={alt} />;
  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      style={coverStyle}
      onError={() => setFailed(true)}
    />
  );
}

export function CourseCover({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="academy-cover">
      <CoverImage src={src} alt={alt} width={1600} height={900} />
    </div>
  );
}

export function BundleCover({
  covers,
}: {
  covers: { slug: string; title: string; coverUrl: string }[];
}) {
  const count = covers.length > 4 ? 6 : covers.length > 1 ? 2 : 1;
  return (
    <div className={`academy-cover academy-collage collage-${count}`}>
      {covers.map((course) => (
        <CoverImage
          key={course.slug}
          src={course.coverUrl}
          alt={course.title}
          width={800}
          height={450}
        />
      ))}
    </div>
  );
}
