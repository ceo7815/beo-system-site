import { site } from "@/lib/site";

/** The published number is WhatsApp only. Same digits as site.phone. */
export function arWhatsAppHref(): string {
  return `https://wa.me/${site.phone.replace(/\D/g, "")}`;
}

export function arWhatsAppLabel(): string {
  return `واتساب ${site.phone}`;
}
