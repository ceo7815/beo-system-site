import Image from "next/image";

export function CourseCover({
  src,
  alt,
  priority = false,
}: {
  src: string;
  alt: string;
  priority?: boolean;
}) {
  return (
    <div className="academy-cover">
      {src ? (
        <Image
          src={src}
          alt={alt}
          width={1280}
          height={720}
          priority={priority}
          sizes="(max-width: 768px) 100vw, 640px"
          className="academy-cover-img"
        />
      ) : (
        <div className="academy-cover-placeholder" role="img" aria-label={alt} />
      )}
    </div>
  );
}
