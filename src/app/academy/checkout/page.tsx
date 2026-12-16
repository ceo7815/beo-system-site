import type { Metadata } from "next";
import { CheckoutScreen } from "@/components/academy/checkout-screen";

export const metadata: Metadata = { title: "קופה", robots: { index: false, follow: false } };

export default function CheckoutPage() {
  return <CheckoutScreen />;
}
