import Image from "next/image";

const coverStyle = { width: "100%", height: "100%", objectFit: "cover" as const };

export function CourseCover({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="academy-cover">
      {src ? (
        <Image src={src} alt={alt} width={1600} height={900} loading="lazy" sizes="(max-width: 768px) 100vw, 640px" style={coverStyle} />
      ) : (
        <div className="academy-cover-placeholder" role="img" aria-label={alt} />
      )}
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
        <Image
          key={course.slug}
          src={course.coverUrl}
          alt={`תמונת השער של הקורס ${course.title}`}
          width={800}
          height={450}
          loading="lazy"
          sizes="(max-width: 768px) 50vw, 240px"
          style={coverStyle}
        />
      ))}
    </div>
  );
}
