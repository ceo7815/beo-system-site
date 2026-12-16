import { AR_AGENTS } from "@/lib/academy/ar/copy";
import { arWhatsAppHref } from "@/lib/academy/ar/contact";
import { site } from "@/lib/site";

export function ArWhatsAppLink() {
  return (
    <a href={arWhatsAppHref()}>
      واتساب <bdi dir="ltr">{site.phone}</bdi>
    </a>
  );
}

function Shield() {
  return (
    <svg className="academy-guarantee-icon" viewBox="0 0 48 48" aria-hidden>
      <path d="M24 4 8 10v12c0 10 6.8 16.8 16 20 9.2-3.2 16-10 16-20V10L24 4Z" fill="#efe8fb" stroke="#5b2bb5" strokeWidth="2.4" />
      <path d="m16 24 5 5 11-12" fill="none" stroke="#5b2bb5" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Same card as the Hebrew trust row. The sentence is the Arabic 7-day policy. */
export function ArPolicyMark({ size = "compact" }: { size?: "hero" | "compact" }) {
  return (
    <div className={size === "hero" ? "academy-guarantee-hero" : "academy-guarantee-badge"}>
      <Shield />
      <p>{AR_AGENTS.cancelPolicy}</p>
    </div>
  );
}
