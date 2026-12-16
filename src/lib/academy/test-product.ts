export const PAYMENT_TEST_SLUG = "payment-test";
export const PAYMENT_TEST_TITLE = "בדיקת תשלום";
export const PAYMENT_TEST_ILS = 1;

export function testProductEnabled(): boolean {
  return process.env.ACADEMY_ENABLE_TEST_PRODUCT === "1";
}

export function isPaymentTest(slug: string | null | undefined): boolean {
  return slug === PAYMENT_TEST_SLUG;
}
