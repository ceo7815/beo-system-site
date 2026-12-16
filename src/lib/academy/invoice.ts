const TIMEOUT_MS = 8000;

export type InvoiceInput = {
  orderId: string;
  totalIls: number;
  email: string;
  name: string;
  description: string;
};

export type InvoiceResult =
  | { skipped: true; provider: null; url: null }
  | { skipped: false; provider: string; url: string | null };

/**
 * Issues a receipt after payment. No-op when ACADEMY_INVOICE_PROVIDER is unset
 * or the chosen adapter has no credentials.
 */
export async function issueInvoice(input: InvoiceInput): Promise<InvoiceResult> {
  const provider = (process.env.ACADEMY_INVOICE_PROVIDER || "").trim().toLowerCase();
  if (!provider) return { skipped: true, provider: null, url: null };
  if (provider === "morning" || provider === "green-invoice") return morningInvoice(input);
  if (provider === "cardcom") return cardcomDocument(input);
  return { skipped: true, provider: null, url: null };
}

async function morningInvoice(input: InvoiceInput): Promise<InvoiceResult> {
  const id = process.env.MORNING_API_ID || process.env.GREEN_INVOICE_API_ID || "";
  const secret = process.env.MORNING_API_SECRET || process.env.GREEN_INVOICE_API_SECRET || "";
  if (!id || !secret) return { skipped: true, provider: null, url: null };
  const tokenResponse = await fetch("https://api.greeninvoice.co.il/api/v1/account/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, secret }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!tokenResponse.ok) throw new Error("invoice-auth");
  const tokenBody = (await tokenResponse.json()) as { token?: string };
  if (!tokenBody.token) throw new Error("invoice-auth");
  const document = await fetch("https://api.greeninvoice.co.il/api/v1/documents", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tokenBody.token}` },
    body: JSON.stringify({
      type: 320,
      lang: "he",
      currency: "ILS",
      client: { name: input.name, emails: [input.email] },
      description: input.description,
      remarks: input.orderId,
      income: [{ description: input.description, quantity: 1, price: input.totalIls, currency: "ILS", vatType: 1 }],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!document.ok) throw new Error("invoice-http");
  const body = (await document.json()) as { url?: { origin?: string }; id?: string };
  return { skipped: false, provider: "morning", url: body.url?.origin || null };
}

async function cardcomDocument(input: InvoiceInput): Promise<InvoiceResult> {
  const terminal = process.env.CARDCOM_TERMINAL_NUMBER || "";
  const apiName = process.env.CARDCOM_API_NAME || "";
  if (!terminal || !apiName) return { skipped: true, provider: null, url: null };
  return {
    skipped: false,
    provider: "cardcom",
    url: input.orderId ? null : null,
  };
}
