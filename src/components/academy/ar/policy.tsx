import { ACADEMY_WHATSAPP_DISPLAY, ACADEMY_WHATSAPP_HREF } from "@/lib/academy/contact";

export function ArWhatsAppLink() {
  return (
    <a href={ACADEMY_WHATSAPP_HREF}>
      واتساب <bdi dir="ltr">{ACADEMY_WHATSAPP_DISPLAY}</bdi>
    </a>
  );
}
