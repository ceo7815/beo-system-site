import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { accessExpiry, entitlementActive, REFUND_WINDOW_MS } from "./access";
import { defaultBundles, defaultCoupons, defaultSettings, DEV_ADMIN_EMAIL, DEV_ADMIN_NAME } from "./defaults";
import { hashPassword, readSession, signSession } from "./crypto";
import type {
  AcademySettings,
  Bundle,
  Cancellation,
  Certificate,
  ConsentRecord,
  Coupon,
  Entitlement,
  ExerciseNote,
  LessonNote,
  OnboardingMail,
  Order,
  OrderStatus,
  Page,
  PreviewLead,
  PriceOverride,
  ProgressRow,
  ProjectSubmission,
  PublicUser,
  QuizAttempt,
  User,
} from "./types";

export type DbShape = {
  users: User[];
  coupons: Coupon[];
  bundles: Bundle[];
  orders: Order[];
  entitlements: Entitlement[];
  progress: ProgressRow[];
  quizzes: QuizAttempt[];
  exercises: ExerciseNote[];
  prices: PriceOverride[];
  settings: AcademySettings;
  consents: ConsentRecord[];
  leads: PreviewLead[];
  notes: LessonNote[];
  submissions: ProjectSubmission[];
  certificates: Certificate[];
  onboarding: OnboardingMail[];
  cancellations: Cancellation[];
  webhookKeys: string[];
  sentMails: string[];
};

export function emptyDb(): DbShape {
  return {
    users: [],
    coupons: [],
    bundles: [],
    orders: [],
    entitlements: [],
    progress: [],
    quizzes: [],
    exercises: [],
    prices: [],
    settings: { ...defaultSettings },
    consents: [],
    leads: [],
    notes: [],
    submissions: [],
    certificates: [],
    onboarding: [],
    cancellations: [],
    webhookKeys: [],
    sentMails: [],
  };
}

function pageOf<T>(items: T[], page: number, pageSize: number): Page<T> {
  const size = Math.min(50, Math.max(1, pageSize || 20));
  const current = Math.max(1, page || 1);
  const start = (current - 1) * size;
  return { items: items.slice(start, start + size), total: items.length, page: current, pageSize: size };
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export class MemoryStore {
  protected db: DbShape;

  constructor(initial?: DbShape) {
    this.db = initial ?? emptyDb();
  }

  snapshot(): DbShape {
    return structuredClone(this.db);
  }

  async createUser(
    input: Omit<User, "id" | "createdAt" | "phone" | "loginNonce" | "passwordNonce"> &
      Partial<Pick<User, "phone" | "loginNonce" | "passwordNonce">>,
  ): Promise<User> {
    const email = input.email.trim().toLowerCase();
    if (this.db.users.some((user) => user.email === email)) {
      throw new Error("email-taken");
    }
    const user: User = {
      ...input,
      email,
      phone: input.phone?.trim() || "",
      loginNonce: input.loginNonce || randomBytes(16).toString("hex"),
      passwordNonce: input.passwordNonce || randomBytes(16).toString("hex"),
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    this.db.users.push(user);
    this.afterWrite();
    return user;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    return this.db.users.find((user) => user.email === email.trim().toLowerCase()) ?? null;
  }

  async findUserById(id: string): Promise<User | null> {
    return this.db.users.find((user) => user.id === id) ?? null;
  }

  async updateUserContact(id: string, patch: { phone?: string; name?: string }): Promise<User | null> {
    const user = this.db.users.find((row) => row.id === id);
    if (!user) return null;
    if (typeof patch.phone === "string" && patch.phone.trim()) user.phone = patch.phone.trim();
    if (typeof patch.name === "string" && patch.name.trim()) user.name = patch.name.trim();
    this.afterWrite();
    return user;
  }

  async setPassword(id: string, passwordHash: string): Promise<void> {
    const user = this.db.users.find((row) => row.id === id);
    if (!user) throw new Error("user-missing");
    user.passwordHash = passwordHash;
    user.passwordNonce = randomBytes(16).toString("hex");
    this.afterWrite();
  }

  async rotateNonce(id: string, purpose: "login" | "password"): Promise<void> {
    const user = this.db.users.find((row) => row.id === id);
    if (!user) return;
    if (purpose === "login") user.loginNonce = randomBytes(16).toString("hex");
    else user.passwordNonce = randomBytes(16).toString("hex");
    this.afterWrite();
  }

  async countUsers(): Promise<number> {
    return this.db.users.length;
  }

  async listUsers(page = 1, pageSize = 20): Promise<Page<PublicUser>> {
    const sorted = [...this.db.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const sliced = pageOf(sorted, page, pageSize);
    return { ...sliced, items: sliced.items.map(toPublicUser) };
  }

  async upsertCoupon(input: Omit<Coupon, "id" | "uses"> & { id?: string; uses?: number }): Promise<Coupon> {
    const code = input.code.trim().toUpperCase();
    const existing = input.id
      ? this.db.coupons.find((coupon) => coupon.id === input.id)
      : this.db.coupons.find((coupon) => coupon.code === code);
    if (existing) {
      existing.code = code;
      existing.kind = input.kind;
      existing.amount = input.amount;
      existing.expiresAt = input.expiresAt;
      existing.maxUses = input.maxUses;
      existing.courseSlugs = input.courseSlugs;
      existing.active = input.active;
      if (typeof input.uses === "number") existing.uses = input.uses;
      this.afterWrite();
      return existing;
    }
    const coupon: Coupon = {
      id: randomUUID(),
      code,
      kind: input.kind,
      amount: input.amount,
      expiresAt: input.expiresAt,
      maxUses: input.maxUses,
      uses: input.uses ?? 0,
      courseSlugs: input.courseSlugs,
      active: input.active,
    };
    this.db.coupons.push(coupon);
    this.afterWrite();
    return coupon;
  }

  async listCoupons(): Promise<Coupon[]> {
    return [...this.db.coupons];
  }

  async findCoupon(code: string): Promise<Coupon | null> {
    const normalized = code.trim().toUpperCase();
    return this.db.coupons.find((coupon) => coupon.code === normalized) ?? null;
  }

  async deleteCoupon(id: string): Promise<void> {
    this.db.coupons = this.db.coupons.filter((coupon) => coupon.id !== id);
    this.afterWrite();
  }

  async upsertBundle(input: Omit<Bundle, "id"> & { id?: string }): Promise<Bundle> {
    const existing = input.id
      ? this.db.bundles.find((bundle) => bundle.id === input.id)
      : this.db.bundles.find((bundle) => bundle.slug === input.slug);
    if (existing) {
      existing.slug = input.slug;
      existing.title = input.title;
      existing.description = input.description;
      existing.courseSlugs = [...input.courseSlugs];
      existing.priceIls = input.priceIls;
      existing.active = input.active;
      this.afterWrite();
      return existing;
    }
    const bundle: Bundle = { ...input, courseSlugs: [...input.courseSlugs], id: randomUUID() };
    this.db.bundles.push(bundle);
    this.afterWrite();
    return bundle;
  }

  async listBundles(): Promise<Bundle[]> {
    return [...this.db.bundles];
  }

  async findBundle(slug: string): Promise<Bundle | null> {
    return this.db.bundles.find((bundle) => bundle.slug === slug) ?? null;
  }

  async deleteBundle(id: string): Promise<void> {
    this.db.bundles = this.db.bundles.filter((bundle) => bundle.id !== id);
    this.afterWrite();
  }

  async setPrice(override: PriceOverride): Promise<void> {
    const index = this.db.prices.findIndex((row) => row.courseSlug === override.courseSlug);
    if (index >= 0) this.db.prices[index] = override;
    else this.db.prices.push(override);
    this.afterWrite();
  }

  async getPrice(courseSlug: string): Promise<PriceOverride | null> {
    return this.db.prices.find((row) => row.courseSlug === courseSlug) ?? null;
  }

  async listPrices(): Promise<PriceOverride[]> {
    return [...this.db.prices];
  }

  async findOrder(id: string): Promise<Order | null> {
    return this.db.orders.find((order) => order.id === id) ?? null;
  }

  async findOrderByIdempotency(userId: string, key: string): Promise<Order | null> {
    return this.db.orders.find((order) => order.userId === userId && order.idempotencyKey === key) ?? null;
  }

  async createOrder(
    input: Omit<
      Order,
      | "id"
      | "createdAt"
      | "paidAt"
      | "status"
      | "providerRef"
      | "installments"
      | "installmentIls"
      | "firstInstallmentIls"
      | "termsAcceptedAt"
      | "marketingOptIn"
      | "invoiceUrl"
      | "invoiceProvider"
      | "metaConsent"
      | "chargeFils"
      | "chargeCurrency"
      | "phone"
      | "utmSource"
      | "utmMedium"
      | "utmCampaign"
      | "utmContent"
      | "utmTerm"
      | "fbclid"
      | "fbp"
      | "fbc"
    > &
      Partial<
        Pick<
          Order,
          | "installments"
          | "installmentIls"
          | "firstInstallmentIls"
          | "termsAcceptedAt"
          | "termsVersion"
          | "marketingOptIn"
          | "invoiceUrl"
          | "invoiceProvider"
          | "metaConsent"
          | "chargeFils"
          | "chargeCurrency"
          | "phone"
          | "utmSource"
          | "utmMedium"
          | "utmCampaign"
          | "utmContent"
          | "utmTerm"
          | "fbclid"
          | "fbp"
          | "fbc"
          | "locale"
          | "currency"
          | "totalAed"
        >
      > & { providerRef?: string },
  ): Promise<Order> {
    const order: Order = {
      ...input,
      installments: input.installments ?? 1,
      installmentIls: input.installmentIls ?? input.totalIls,
      firstInstallmentIls: input.firstInstallmentIls ?? input.totalIls,
      termsAcceptedAt: input.termsAcceptedAt ?? null,
      termsVersion: input.termsVersion ?? null,
      marketingOptIn: input.marketingOptIn ?? false,
      invoiceUrl: input.invoiceUrl ?? null,
      invoiceProvider: input.invoiceProvider ?? null,
      metaConsent: input.metaConsent ?? false,
      chargeFils: input.chargeFils ?? null,
      chargeCurrency: input.chargeCurrency ?? null,
      phone: input.phone ?? "",
      utmSource: input.utmSource ?? "",
      utmMedium: input.utmMedium ?? "",
      utmCampaign: input.utmCampaign ?? "",
      utmContent: input.utmContent ?? "",
      utmTerm: input.utmTerm ?? "",
      fbclid: input.fbclid ?? "",
      fbp: input.fbp ?? "",
      fbc: input.fbc ?? "",
      locale: input.locale ?? "he",
      currency: input.currency ?? "ILS",
      totalAed: input.totalAed ?? null,
      id: randomUUID(),
      status: "pending",
      providerRef: input.providerRef ?? "",
      createdAt: new Date().toISOString(),
      paidAt: null,
    };
    this.db.orders.push(order);
    this.afterWrite();
    return order;
  }

  async listOrders(page = 1, pageSize = 20): Promise<Page<Order>> {
    const sorted = [...this.db.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return pageOf(sorted, page, pageSize);
  }

  async listOrdersForUser(userId: string): Promise<Order[]> {
    return this.db.orders.filter((order) => order.userId === userId);
  }

  /**
   * Marks a pending order paid, increments the coupon once, and grants courses.
   * A second call with the same order is a no-op success.
   */
  async markOrderPaid(orderId: string, providerRef: string, now = new Date()): Promise<{ order: Order; alreadyPaid: boolean }> {
    const order = this.db.orders.find((row) => row.id === orderId);
    if (!order) throw new Error("order-missing");
    if (order.status === "paid") {
      if (providerRef && !order.providerRef) order.providerRef = providerRef;
      return { order, alreadyPaid: true };
    }
    if (order.status !== "pending") throw new Error("order-not-pending");
    if (order.couponCode) {
      const coupon = this.db.coupons.find((row) => row.code === order.couponCode);
      if (!coupon || !coupon.active) throw new Error("coupon-invalid");
      if (coupon.expiresAt && Date.parse(coupon.expiresAt) < now.getTime()) throw new Error("coupon-expired");
      if (coupon.maxUses !== null && coupon.uses >= coupon.maxUses) throw new Error("coupon-exhausted");
      coupon.uses += 1;
    }
    order.status = "paid";
    order.providerRef = providerRef || order.providerRef;
    order.paidAt = now.toISOString();
    const expiresAt = accessExpiry(order.paidAt);
    for (const slug of order.courseSlugs) {
      if (slug === "payment-test") continue;
      const existing = this.db.entitlements.find((row) => row.userId === order.userId && row.courseSlug === slug);
      if (!existing) {
        this.db.entitlements.push({
          userId: order.userId,
          courseSlug: slug,
          orderId: order.id,
          grantedAt: order.paidAt,
          expiresAt,
        });
        continue;
      }
      const stillActive = entitlementActive(existing, now.getTime()) && existing.orderId !== order.id;
      if (!stillActive) {
        existing.orderId = order.id;
        existing.grantedAt = order.paidAt;
        existing.expiresAt = expiresAt;
      }
    }
    this.afterWrite();
    return { order, alreadyPaid: false };
  }

  async markOrderStatus(orderId: string, status: OrderStatus, providerRef = ""): Promise<Order> {
    const order = this.db.orders.find((row) => row.id === orderId);
    if (!order) throw new Error("order-missing");
    if (order.status === "paid") return order;
    order.status = status;
    if (providerRef) order.providerRef = providerRef;
    this.afterWrite();
    return order;
  }

  async hasEntitlement(userId: string, courseSlug: string, now = new Date()): Promise<boolean> {
    return this.db.entitlements.some(
      (row) => row.userId === userId && row.courseSlug === courseSlug && entitlementActive(row, now.getTime()),
    );
  }

  async findEntitlement(userId: string, courseSlug: string): Promise<Entitlement | null> {
    return this.db.entitlements.find((row) => row.userId === userId && row.courseSlug === courseSlug) ?? null;
  }

  async findOrderByProviderRef(providerRef: string): Promise<Order | null> {
    if (!providerRef) return null;
    return this.db.orders.find((order) => order.providerRef === providerRef) ?? null;
  }

  async setPaymentDraft(
    orderId: string,
    patch: { providerRef?: string; chargeFils?: number | null; chargeCurrency?: "AED" | null; metaConsent?: boolean },
  ): Promise<void> {
    const order = this.db.orders.find((row) => row.id === orderId);
    if (!order) return;
    if (patch.providerRef) order.providerRef = patch.providerRef;
    if (patch.chargeFils !== undefined) order.chargeFils = patch.chargeFils;
    if (patch.chargeCurrency !== undefined) order.chargeCurrency = patch.chargeCurrency;
    if (patch.metaConsent !== undefined) order.metaConsent = patch.metaConsent;
    this.afterWrite();
  }

  async listCancellations(userId: string): Promise<Cancellation[]> {
    return this.db.cancellations.filter((row) => row.userId === userId);
  }

  /**
   * Records a cancel request. Inside 14 days of purchase, access ends immediately
   * and a refund is due within 14 days of the request. A second call returns the same row.
   */
  async requestCancellation(
    userId: string,
    orderId: string,
    now = new Date(),
    options?: { windowMs?: number; allowRefund?: boolean },
  ): Promise<Cancellation> {
    const order = this.db.orders.find((row) => row.id === orderId && row.userId === userId);
    if (!order || order.status !== "paid" || !order.paidAt) throw new Error("cancel-not-allowed");
    const existing = this.db.cancellations.find((row) => row.orderId === orderId);
    if (existing) return existing;
    const windowMs = options?.windowMs ?? REFUND_WINDOW_MS;
    const within = now.getTime() <= Date.parse(order.paidAt) + windowMs && options?.allowRefund !== false;
    const requestedAt = now.toISOString();
    const row: Cancellation = {
      id: randomUUID(),
      userId,
      orderId,
      requestedAt,
      status: within ? "accepted" : "recorded",
      refundBy: within ? new Date(now.getTime() + windowMs).toISOString() : null,
      note: "",
    };
    if (within) {
      for (const entitlement of this.db.entitlements) {
        if (entitlement.orderId === order.id && entitlement.userId === userId) {
          entitlement.expiresAt = requestedAt;
        }
      }
    }
    this.db.cancellations.push(row);
    this.afterWrite();
    return row;
  }

  async listEntitlements(userId: string): Promise<Entitlement[]> {
    return this.db.entitlements.filter((row) => row.userId === userId);
  }

  async upsertProgress(row: Omit<ProgressRow, "updatedAt"> & { updatedAt?: string }): Promise<ProgressRow> {
    const updatedAt = row.updatedAt ?? new Date().toISOString();
    const existing = this.db.progress.find(
      (item) => item.userId === row.userId && item.courseSlug === row.courseSlug && item.lessonSlug === row.lessonSlug,
    );
    if (existing) {
      existing.completed = row.completed;
      existing.updatedAt = updatedAt;
      this.afterWrite();
      return existing;
    }
    const created: ProgressRow = { ...row, updatedAt };
    this.db.progress.push(created);
    this.afterWrite();
    return created;
  }

  async listProgress(userId: string, courseSlug?: string): Promise<ProgressRow[]> {
    return this.db.progress.filter((row) => row.userId === userId && (!courseSlug || row.courseSlug === courseSlug));
  }

  async addQuizAttempt(input: Omit<QuizAttempt, "id" | "createdAt">): Promise<QuizAttempt> {
    const attempt: QuizAttempt = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
    this.db.quizzes.push(attempt);
    this.afterWrite();
    return attempt;
  }

  async listQuizAttempts(userId: string, courseSlug: string, moduleSlug?: string): Promise<QuizAttempt[]> {
    return this.db.quizzes.filter(
      (row) => row.userId === userId && row.courseSlug === courseSlug && (!moduleSlug || row.moduleSlug === moduleSlug),
    );
  }

  async saveExercise(input: Omit<ExerciseNote, "id" | "updatedAt">): Promise<ExerciseNote> {
    const existing = this.db.exercises.find(
      (row) => row.userId === input.userId && row.courseSlug === input.courseSlug && row.lessonSlug === input.lessonSlug,
    );
    const updatedAt = new Date().toISOString();
    if (existing) {
      existing.text = input.text;
      existing.updatedAt = updatedAt;
      this.afterWrite();
      return existing;
    }
    const note: ExerciseNote = { ...input, id: randomUUID(), updatedAt };
    this.db.exercises.push(note);
    this.afterWrite();
    return note;
  }

  async findExercise(userId: string, courseSlug: string, lessonSlug: string): Promise<ExerciseNote | null> {
    return (
      this.db.exercises.find(
        (row) => row.userId === userId && row.courseSlug === courseSlug && row.lessonSlug === lessonSlug,
      ) ?? null
    );
  }

  async getSettings(): Promise<AcademySettings> {
    return { ...defaultSettings, ...this.db.settings };
  }

  async saveSettings(next: AcademySettings): Promise<AcademySettings> {
    this.db.settings = { ...next };
    this.afterWrite();
    return this.db.settings;
  }

  async addConsent(input: Omit<ConsentRecord, "id" | "createdAt">): Promise<ConsentRecord> {
    const row: ConsentRecord = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
    this.db.consents.push(row);
    this.afterWrite();
    return row;
  }

  async listConsents(page = 1, pageSize = 20): Promise<Page<ConsentRecord>> {
    const sorted = [...this.db.consents].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return pageOf(sorted, page, pageSize);
  }

  async addLead(email: string, courseSlug: string): Promise<PreviewLead> {
    const row: PreviewLead = {
      id: randomUUID(),
      email: email.trim().toLowerCase(),
      courseSlug,
      createdAt: new Date().toISOString(),
    };
    this.db.leads.push(row);
    this.afterWrite();
    return row;
  }

  async saveNote(input: Omit<LessonNote, "id" | "updatedAt">): Promise<LessonNote> {
    const existing = this.db.notes.find(
      (row) => row.userId === input.userId && row.courseSlug === input.courseSlug && row.lessonSlug === input.lessonSlug,
    );
    const updatedAt = new Date().toISOString();
    if (existing) {
      existing.text = input.text;
      existing.updatedAt = updatedAt;
      this.afterWrite();
      return existing;
    }
    const note: LessonNote = { ...input, id: randomUUID(), updatedAt };
    this.db.notes.push(note);
    this.afterWrite();
    return note;
  }

  async findNote(userId: string, courseSlug: string, lessonSlug: string): Promise<LessonNote | null> {
    return (
      this.db.notes.find((row) => row.userId === userId && row.courseSlug === courseSlug && row.lessonSlug === lessonSlug) ??
      null
    );
  }

  async saveSubmission(input: Omit<ProjectSubmission, "id" | "updatedAt">): Promise<ProjectSubmission> {
    const existing = this.db.submissions.find((row) => row.userId === input.userId && row.courseSlug === input.courseSlug);
    const updatedAt = new Date().toISOString();
    if (existing) {
      existing.text = input.text;
      existing.link = input.link;
      existing.updatedAt = updatedAt;
      this.afterWrite();
      return existing;
    }
    const row: ProjectSubmission = { ...input, id: randomUUID(), updatedAt };
    this.db.submissions.push(row);
    this.afterWrite();
    return row;
  }

  async findSubmission(userId: string, courseSlug: string): Promise<ProjectSubmission | null> {
    return this.db.submissions.find((row) => row.userId === userId && row.courseSlug === courseSlug) ?? null;
  }

  async listSubmissions(page = 1, pageSize = 20): Promise<Page<ProjectSubmission>> {
    return pageOf([...this.db.submissions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), page, pageSize);
  }

  async addCertificate(input: Omit<Certificate, "id" | "verificationId" | "issuedAt">): Promise<Certificate> {
    const existing = this.db.certificates.find((row) => row.userId === input.userId && row.courseSlug === input.courseSlug);
    if (existing) return existing;
    const row: Certificate = {
      ...input,
      id: randomUUID(),
      verificationId: randomUUID().replace(/-/g, "").slice(0, 12),
      issuedAt: new Date().toISOString(),
    };
    this.db.certificates.push(row);
    this.afterWrite();
    return row;
  }

  async findCertificate(verificationId: string): Promise<Certificate | null> {
    return this.db.certificates.find((row) => row.verificationId === verificationId || row.id === verificationId) ?? null;
  }

  async findCertificateFor(userId: string, courseSlug: string): Promise<Certificate | null> {
    return this.db.certificates.find((row) => row.userId === userId && row.courseSlug === courseSlug) ?? null;
  }

  async listCertificates(page = 1, pageSize = 20): Promise<Page<Certificate>> {
    return pageOf([...this.db.certificates].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)), page, pageSize);
  }

  async scheduleMail(input: Omit<OnboardingMail, "id" | "sentAt" | "skipped">): Promise<void> {
    const exists = this.db.onboarding.some((row) => row.userId === input.userId && row.kind === input.kind);
    if (exists) return;
    this.db.onboarding.push({ ...input, id: randomUUID(), sentAt: null, skipped: false });
    this.afterWrite();
  }

  async dueMails(now: string): Promise<OnboardingMail[]> {
    return this.db.onboarding.filter((row) => !row.sentAt && row.scheduledFor <= now);
  }

  async markMail(id: string, skipped: boolean): Promise<void> {
    const row = this.db.onboarding.find((item) => item.id === id);
    if (!row) return;
    row.sentAt = new Date().toISOString();
    row.skipped = skipped;
    this.afterWrite();
  }

  async setInvoice(orderId: string, provider: string | null, url: string | null): Promise<void> {
    const order = this.db.orders.find((row) => row.id === orderId);
    if (!order) return;
    order.invoiceProvider = provider;
    order.invoiceUrl = url;
    this.afterWrite();
  }

  async issueSession(userId: string): Promise<string> {
    return signSession(userId);
  }

  async userIdForSession(token: string | null): Promise<string | null> {
    return readSession(token);
  }

  async revokeSession(_token: string | null): Promise<void> {}

  /** Returns false when this provider event was already accepted. */
  async claimWebhook(provider: string, eventKey: string): Promise<boolean> {
    const key = `${provider}:${eventKey}`;
    if (this.db.webhookKeys.includes(key)) return false;
    this.db.webhookKeys.push(key);
    this.afterWrite();
    return true;
  }

  async releaseWebhook(provider: string, eventKey: string): Promise<void> {
    const key = `${provider}:${eventKey}`;
    this.db.webhookKeys = this.db.webhookKeys.filter((item) => item !== key);
    this.afterWrite();
  }

  /** One row per order and mail kind. False means that email was already accepted. */
  async claimSentMail(orderId: string, kind: string): Promise<boolean> {
    const key = `${orderId}:${kind}`;
    if (this.db.sentMails.includes(key)) return false;
    this.db.sentMails.push(key);
    this.afterWrite();
    return true;
  }

  async releaseSentMail(orderId: string, kind: string): Promise<void> {
    const key = `${orderId}:${kind}`;
    this.db.sentMails = this.db.sentMails.filter((item) => item !== key);
    this.afterWrite();
  }

  async unsubscribe(email: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const user = this.db.users.find((row) => row.email === normalized);
    this.db.consents.push({
      id: randomUUID(),
      email: normalized,
      userId: user?.id ?? null,
      kind: "marketing",
      accepted: false,
      createdAt: new Date().toISOString(),
      source: "unsubscribe",
    });
    this.afterWrite();
  }

  protected afterWrite() {}
}

export class FileStore extends MemoryStore {
  constructor(private readonly filePath: string) {
    super(emptyDb());
    mkdirSync(dirname(filePath), { recursive: true });
    try {
      const parsed = JSON.parse(readFileSync(filePath, "utf8")) as Partial<DbShape>;
      const base = emptyDb();
      this.db = {
        ...base,
        ...parsed,
        settings: { ...defaultSettings, ...(parsed.settings || {}) },
        consents: parsed.consents || [],
        leads: parsed.leads || [],
        notes: parsed.notes || [],
        submissions: parsed.submissions || [],
        certificates: parsed.certificates || [],
        onboarding: parsed.onboarding || [],
        cancellations: parsed.cancellations || [],
        prices: parsed.prices || [],
        webhookKeys: parsed.webhookKeys || [],
        sentMails: parsed.sentMails || [],
      };
    } catch {
      this.db = emptyDb();
      this.persist();
    }
  }

  protected override afterWrite() {
    this.persist();
  }

  private persist() {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(this.db), "utf8");
  }
}

let singleton: MemoryStore | null = null;
let queue: Promise<unknown> = Promise.resolve();

export function dataFilePath(): string {
  const dir = process.env.ACADEMY_DATA_DIR || "/tmp/beo-academy-data";
  return `${dir}/db.json`;
}

export const DATABASE_ENV_ERROR =
  "Academy production requires ACADEMY_DATABASE_URL, ACADEMY_SUPABASE_URL and ACADEMY_SUPABASE_SERVICE_ROLE_KEY. The JSON store is only for development. Apply supabase/academy/migrations to schema academy on Supabase project beo-os. Do not use the anon key.";

export function productionAcademy(): boolean {
  return process.env.NODE_ENV === "production" && process.env.ACADEMY_SERVER === "1";
}

export function databaseRequested(): boolean {
  return productionAcademy() || process.env.ACADEMY_DB_DRIVER === "postgres";
}

/** Rejects the anon key. The service role value stays in server memory. */
export function assertServiceRoleKey(key: string) {
  const payload = key.split(".")[1] || "";
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { role?: string };
    if (parsed.role === "service_role") return;
  } catch {
    /* fall through */
  }
  throw new Error("ACADEMY_SUPABASE_SERVICE_ROLE_KEY must be the service role key. Do not use the anon key.");
}

export async function ensureSeed(store: MemoryStore, options?: { adminPasswordHash?: string }) {
  if ((await store.countUsers()) > 0) return;
  for (const coupon of defaultCoupons) {
    await store.upsertCoupon({ ...coupon, uses: 0 });
  }
  for (const bundle of defaultBundles) {
    await store.upsertBundle(bundle);
  }
  const email = (process.env.ACADEMY_ADMIN_EMAIL || (process.env.NODE_ENV === "production" ? "" : DEV_ADMIN_EMAIL))
    .trim()
    .toLowerCase();
  const password = process.env.ACADEMY_ADMIN_PASSWORD || (process.env.NODE_ENV === "production" ? "" : "");
  if (!email) return;
  const passwordHash =
    options?.adminPasswordHash ||
    (password ? await hashPassword(password) : process.env.NODE_ENV === "production" ? "" : await hashPassword("academy-admin-dev"));
  if (!passwordHash) return;
  await store.createUser({
    email,
    name: process.env.ACADEMY_ADMIN_NAME || DEV_ADMIN_NAME,
    passwordHash,
    role: "admin",
  });
}

export async function getStore(): Promise<MemoryStore> {
  if (databaseRequested()) {
    const databaseUrl = (process.env.ACADEMY_DATABASE_URL || "").trim();
    const supabaseUrl = (process.env.ACADEMY_SUPABASE_URL || "").trim();
    const serviceKey = (process.env.ACADEMY_SUPABASE_SERVICE_ROLE_KEY || "").trim();
    if (productionAcademy()) {
      if (!databaseUrl || !supabaseUrl || !serviceKey) throw new Error(DATABASE_ENV_ERROR);
      assertServiceRoleKey(serviceKey);
    } else if (!databaseUrl) {
      throw new Error(
        "ACADEMY_DATABASE_URL is required when ACADEMY_DB_DRIVER=postgres. Leave ACADEMY_DB_DRIVER unset to use the development JSON store.",
      );
    }
    if (serviceKey) assertServiceRoleKey(serviceKey);
    if (!singleton) {
      const { PostgresStore } = await import("./postgres-store");
      const store = new PostgresStore(databaseUrl);
      await store.ping();
      await ensureSeed(store);
      singleton = store;
    }
    return singleton;
  }
  if (process.env.ACADEMY_STORE === "memory") {
    if (!singleton) {
      singleton = new MemoryStore();
      await ensureSeed(singleton);
    }
    return singleton;
  }
  if (!singleton || !(singleton instanceof FileStore)) {
    const run = queue.then(async () => {
      if (singleton instanceof FileStore) return singleton;
      const store = new FileStore(dataFilePath());
      await ensureSeed(store);
      singleton = store;
      return store;
    });
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
  return singleton;
}

export function resetStoreForTests() {
  singleton = null;
}
