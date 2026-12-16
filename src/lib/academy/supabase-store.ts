import { randomBytes, randomUUID } from "node:crypto";
import { accessExpiry, entitlementActive } from "./access";
import { defaultSettings } from "./defaults";
import { MemoryStore, toPublicUser } from "./store";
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

type Row = Record<string, unknown>;

/**
 * Server-side Supabase adapter. Uses the service role against the `academy` schema.
 * The anon key cannot read these tables. Expose the schema in the Supabase API settings.
 */
export class SupabaseStore extends MemoryStore {
  constructor(
    private readonly baseUrl: string,
    private readonly serviceKey: string,
  ) {
    super();
  }

  async ping(): Promise<void> {
    await this.rows("users?select=id&limit=1");
  }

  private async raw(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("apikey", this.serviceKey);
    headers.set("authorization", `Bearer ${this.serviceKey}`);
    headers.set("accept-profile", "academy");
    headers.set("content-profile", "academy");
    if (!headers.has("accept")) headers.set("accept", "application/json");
    if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/rest/v1/${path}`, { ...init, headers });
    if (!response.ok) {
      const detail = await response.text();
      const error = new Error(`supabase-${response.status}:${detail.slice(0, 300)}`);
      if (response.status === 409 || detail.includes("23505")) (error as Error & { code?: string }).code = "unique";
      throw error;
    }
    return response;
  }

  private async rows(path: string, init: RequestInit = {}): Promise<Row[]> {
    const response = await this.raw(path, init);
    if (response.status === 204) return [];
    const data = (await response.json()) as Row[] | Row | null;
    if (!data) return [];
    return Array.isArray(data) ? data : [data];
  }

  private async one(path: string, init: RequestInit = {}): Promise<Row | null> {
    const list = await this.rows(path, init);
    return list[0] ?? null;
  }

  private q(value: string): string {
    return encodeURIComponent(value);
  }

  async countUsers(): Promise<number> {
    const response = await this.raw("users?select=id&limit=1", { headers: { Prefer: "count=exact" } });
    const total = (response.headers.get("content-range") || "").split("/")[1];
    return Number(total) || 0;
  }

  async createUser(input: Omit<User, "id" | "createdAt" | "phone" | "loginNonce" | "passwordNonce"> & Partial<Pick<User, "phone" | "loginNonce" | "passwordNonce">>): Promise<User> {
    try {
      const row = await this.one("users", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          email: input.email.trim().toLowerCase(),
          name: input.name,
          phone: input.phone?.trim() || "",
          password_hash: input.passwordHash,
          role: input.role,
          login_nonce: input.loginNonce || randomBytes(16).toString("hex"),
          password_nonce: input.passwordNonce || randomBytes(16).toString("hex"),
        }),
      });
      if (!row) throw new Error("supabase-empty");
      return mapUser(row);
    } catch (error) {
      if (error instanceof Error && (error as Error & { code?: string }).code === "unique") throw new Error("email-taken");
      throw error;
    }
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const row = await this.one(`users?email=eq.${this.q(email.trim().toLowerCase())}&limit=1`);
    return row ? mapUser(row) : null;
  }

  async findUserById(id: string): Promise<User | null> {
    const row = await this.one(`users?id=eq.${this.q(id)}&limit=1`);
    return row ? mapUser(row) : null;
  }

  async updateUserContact(id: string, patch: { phone?: string; name?: string }): Promise<User | null> {
    const body: Row = {};
    if (patch.phone?.trim()) body.phone = patch.phone.trim();
    if (patch.name?.trim()) body.name = patch.name.trim();
    if (!Object.keys(body).length) return this.findUserById(id);
    const row = await this.one(`users?id=eq.${this.q(id)}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(body),
    });
    return row ? mapUser(row) : null;
  }

  async setPassword(id: string, passwordHash: string): Promise<void> {
    await this.rows(`users?id=eq.${this.q(id)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ password_hash: passwordHash, password_nonce: randomBytes(16).toString("hex") }),
    });
  }

  async rotateNonce(id: string, purpose: "login" | "password"): Promise<void> {
    const column = purpose === "login" ? "login_nonce" : "password_nonce";
    await this.rows(`users?id=eq.${this.q(id)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ [column]: randomBytes(16).toString("hex") }),
    });
  }

  async listUsers(page = 1, pageSize = 20): Promise<Page<PublicUser>> {
    const size = Math.min(50, Math.max(1, pageSize || 20));
    const current = Math.max(1, page || 1);
    const list = await this.rows(`users?select=*&order=created_at.desc&limit=${size}&offset=${(current - 1) * size}`);
    const total = await this.countUsers();
    return { items: list.map((row) => toPublicUser(mapUser(row))), total, page: current, pageSize: size };
  }

  async upsertCoupon(input: Omit<Coupon, "id" | "uses"> & { id?: string; uses?: number }): Promise<Coupon> {
    const code = input.code.trim().toUpperCase();
    const existing = input.id
      ? await this.one(`coupons?id=eq.${this.q(input.id)}&limit=1`)
      : await this.one(`coupons?code=eq.${this.q(code)}&limit=1`);
    const body = {
      code,
      kind: input.kind,
      amount: input.amount,
      expires_at: input.expiresAt,
      max_uses: input.maxUses,
      course_slugs: input.courseSlugs,
      active: input.active,
      ...(typeof input.uses === "number" ? { uses: input.uses } : {}),
    };
    const row = existing
      ? await this.one(`coupons?id=eq.${this.q(String(existing.id))}`, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(body),
        })
      : await this.one("coupons", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...body, uses: input.uses ?? 0 }) });
    if (!row) throw new Error("supabase-empty");
    return mapCoupon(row);
  }

  async listCoupons(): Promise<Coupon[]> {
    return (await this.rows("coupons?select=*")).map(mapCoupon);
  }

  async findCoupon(code: string): Promise<Coupon | null> {
    const row = await this.one(`coupons?code=eq.${this.q(code.trim().toUpperCase())}&limit=1`);
    return row ? mapCoupon(row) : null;
  }

  async deleteCoupon(id: string): Promise<void> {
    await this.rows(`coupons?id=eq.${this.q(id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  }

  async upsertBundle(input: Omit<Bundle, "id"> & { id?: string }): Promise<Bundle> {
    const existing = input.id
      ? await this.one(`bundles?id=eq.${this.q(input.id)}&limit=1`)
      : await this.one(`bundles?slug=eq.${this.q(input.slug)}&limit=1`);
    const body = {
      slug: input.slug,
      title: input.title,
      description: input.description,
      course_slugs: input.courseSlugs,
      price_ils: input.priceIls,
      active: input.active,
    };
    const row = existing
      ? await this.one(`bundles?id=eq.${this.q(String(existing.id))}`, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(body),
        })
      : await this.one("bundles", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
    if (!row) throw new Error("supabase-empty");
    return mapBundle(row);
  }

  async listBundles(): Promise<Bundle[]> {
    return (await this.rows("bundles?select=*")).map(mapBundle);
  }

  async findBundle(slug: string): Promise<Bundle | null> {
    const row = await this.one(`bundles?slug=eq.${this.q(slug)}&limit=1`);
    return row ? mapBundle(row) : null;
  }

  async deleteBundle(id: string): Promise<void> {
    await this.rows(`bundles?id=eq.${this.q(id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  }

  async setPrice(override: PriceOverride): Promise<void> {
    await this.rows("price_overrides?on_conflict=course_slug", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        course_slug: override.courseSlug,
        price_ils: override.priceIls,
        compare_at_ils: override.compareAtIls,
        max_installments: override.maxInstallments ?? null,
      }),
    });
  }

  async getPrice(courseSlug: string): Promise<PriceOverride | null> {
    const row = await this.one(`price_overrides?course_slug=eq.${this.q(courseSlug)}&limit=1`);
    return row ? mapPrice(row) : null;
  }

  async listPrices(): Promise<PriceOverride[]> {
    return (await this.rows("price_overrides?select=*")).map(mapPrice);
  }

  async findOrder(id: string): Promise<Order | null> {
    const row = await this.one(`orders?id=eq.${this.q(id)}&limit=1`);
    return row ? mapOrder(row) : null;
  }

  async findOrderByIdempotency(userId: string, key: string): Promise<Order | null> {
    const row = await this.one(`orders?user_id=eq.${this.q(userId)}&idempotency_key=eq.${this.q(key)}&limit=1`);
    return row ? mapOrder(row) : null;
  }

  async findOrderByProviderRef(providerRef: string): Promise<Order | null> {
    if (!providerRef) return null;
    const row = await this.one(`orders?provider_ref=eq.${this.q(providerRef)}&limit=1`);
    return row ? mapOrder(row) : null;
  }

  async createOrder(input: Parameters<MemoryStore["createOrder"]>[0]): Promise<Order> {
    const row = await this.one("orders", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        user_id: input.userId,
        status: "pending",
        provider: input.provider,
        provider_ref: input.providerRef ?? "",
        currency: "ILS",
        subtotal_ils: input.subtotalIls,
        discount_ils: input.discountIls,
        total_ils: input.totalIls,
        coupon_code: input.couponCode,
        items: input.items,
        course_slugs: input.courseSlugs,
        event_id: input.eventId,
        idempotency_key: input.idempotencyKey,
        installments: input.installments ?? 1,
        installment_ils: input.installmentIls ?? input.totalIls,
        first_installment_ils: input.firstInstallmentIls ?? input.totalIls,
        terms_accepted_at: input.termsAcceptedAt ?? null,
        marketing_opt_in: input.marketingOptIn ?? false,
        invoice_url: input.invoiceUrl ?? null,
        invoice_provider: input.invoiceProvider ?? null,
        meta_consent: input.metaConsent ?? false,
        charge_fils: input.chargeFils ?? null,
        charge_currency: input.chargeCurrency ?? null,
        phone: input.phone ?? "",
        utm_source: input.utmSource ?? "",
        utm_medium: input.utmMedium ?? "",
        utm_campaign: input.utmCampaign ?? "",
        utm_content: input.utmContent ?? "",
        utm_term: input.utmTerm ?? "",
        fbclid: input.fbclid ?? "",
        fbp: input.fbp ?? "",
        fbc: input.fbc ?? "",
      }),
    });
    if (!row) throw new Error("supabase-empty");
    return mapOrder(row);
  }

  async listOrders(page = 1, pageSize = 20): Promise<Page<Order>> {
    return this.page("orders", page, pageSize, "created_at", mapOrder);
  }

  async listOrdersForUser(userId: string): Promise<Order[]> {
    return (await this.rows(`orders?user_id=eq.${this.q(userId)}&order=created_at.desc`)).map(mapOrder);
  }

  async markOrderPaid(orderId: string, providerRef: string, now = new Date()): Promise<{ order: Order; alreadyPaid: boolean }> {
    const existing = await this.findOrder(orderId);
    if (!existing) throw new Error("order-missing");
    if (existing.status === "paid") return { order: existing, alreadyPaid: true };
    if (existing.status !== "pending") throw new Error("order-not-pending");
    if (existing.couponCode) {
      const coupon = await this.findCoupon(existing.couponCode);
      if (!coupon || !coupon.active) throw new Error("coupon-invalid");
      if (coupon.expiresAt && Date.parse(coupon.expiresAt) < now.getTime()) throw new Error("coupon-expired");
      if (coupon.maxUses !== null && coupon.uses >= coupon.maxUses) throw new Error("coupon-exhausted");
      await this.rows(`coupons?id=eq.${this.q(coupon.id)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ uses: coupon.uses + 1 }),
      });
    }
    const paidAt = now.toISOString();
    const row = await this.one(`orders?id=eq.${this.q(orderId)}&status=eq.pending`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status: "paid", provider_ref: providerRef || existing.providerRef, paid_at: paidAt }),
    });
    const order = row ? mapOrder(row) : await this.findOrder(orderId);
    if (!order) throw new Error("order-missing");
    if (!row && order.status === "paid") return { order, alreadyPaid: true };
    const expiresAt = accessExpiry(order.paidAt || paidAt);
    for (const slug of order.courseSlugs) {
      if (slug === "payment-test") continue;
      const current = await this.findEntitlement(order.userId, slug);
      if (current && entitlementActive(current, now.getTime()) && current.orderId !== order.id) continue;
      await this.rows("entitlements?on_conflict=user_id,course_slug", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: order.userId,
          course_slug: slug,
          order_id: order.id,
          granted_at: order.paidAt || paidAt,
          expires_at: expiresAt,
        }),
      });
    }
    return { order, alreadyPaid: false };
  }

  async markOrderStatus(orderId: string, status: OrderStatus, providerRef = ""): Promise<Order> {
    const existing = await this.findOrder(orderId);
    if (!existing) throw new Error("order-missing");
    if (existing.status === "paid") return existing;
    const row = await this.one(`orders?id=eq.${this.q(orderId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status, ...(providerRef ? { provider_ref: providerRef } : {}) }),
    });
    if (!row) throw new Error("order-missing");
    return mapOrder(row);
  }

  async setPaymentDraft(orderId: string, patch: { providerRef?: string; chargeFils?: number | null; chargeCurrency?: "AED" | null; metaConsent?: boolean }): Promise<void> {
    const body: Row = {};
    if (patch.providerRef) body.provider_ref = patch.providerRef;
    if (patch.chargeFils !== undefined) body.charge_fils = patch.chargeFils;
    if (patch.chargeCurrency !== undefined) body.charge_currency = patch.chargeCurrency;
    if (patch.metaConsent !== undefined) body.meta_consent = patch.metaConsent;
    if (!Object.keys(body).length) return;
    await this.rows(`orders?id=eq.${this.q(orderId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(body),
    });
  }

  async hasEntitlement(userId: string, courseSlug: string, now = new Date()): Promise<boolean> {
    const row = await this.findEntitlement(userId, courseSlug);
    return Boolean(row && entitlementActive(row, now.getTime()));
  }

  async findEntitlement(userId: string, courseSlug: string): Promise<Entitlement | null> {
    const row = await this.one(`entitlements?user_id=eq.${this.q(userId)}&course_slug=eq.${this.q(courseSlug)}&limit=1`);
    return row ? mapEntitlement(row) : null;
  }

  async listEntitlements(userId: string): Promise<Entitlement[]> {
    return (await this.rows(`entitlements?user_id=eq.${this.q(userId)}`)).map(mapEntitlement);
  }

  async requestCancellation(userId: string, orderId: string, now = new Date()): Promise<Cancellation> {
    const order = await this.findOrder(orderId);
    if (!order || order.userId !== userId || order.status !== "paid" || !order.paidAt) throw new Error("cancel-not-allowed");
    const existing = await this.one(`cancellations?order_id=eq.${this.q(orderId)}&limit=1`);
    if (existing) return mapCancellation(existing);
    const within = now.getTime() <= Date.parse(order.paidAt) + 14 * 24 * 60 * 60 * 1000;
    const requestedAt = now.toISOString();
    const row = await this.one("cancellations", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        user_id: userId,
        order_id: orderId,
        requested_at: requestedAt,
        status: within ? "accepted" : "recorded",
        refund_by: within ? new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString() : null,
        note: "",
      }),
    });
    if (!row) throw new Error("supabase-empty");
    if (within) {
      await this.rows(`entitlements?order_id=eq.${this.q(orderId)}&user_id=eq.${this.q(userId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ expires_at: requestedAt }),
      });
    }
    return mapCancellation(row);
  }

  async listCancellations(userId: string): Promise<Cancellation[]> {
    return (await this.rows(`cancellations?user_id=eq.${this.q(userId)}`)).map(mapCancellation);
  }

  async upsertProgress(row: Omit<ProgressRow, "updatedAt"> & { updatedAt?: string }): Promise<ProgressRow> {
    const saved = await this.one("progress?on_conflict=user_id,course_slug,lesson_slug", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        user_id: row.userId,
        course_slug: row.courseSlug,
        lesson_slug: row.lessonSlug,
        completed: row.completed,
        updated_at: row.updatedAt ?? new Date().toISOString(),
      }),
    });
    if (!saved) throw new Error("supabase-empty");
    return mapProgress(saved);
  }

  async listProgress(userId: string, courseSlug?: string): Promise<ProgressRow[]> {
    const filter = courseSlug ? `&course_slug=eq.${this.q(courseSlug)}` : "";
    return (await this.rows(`progress?user_id=eq.${this.q(userId)}${filter}`)).map(mapProgress);
  }

  async addQuizAttempt(input: Omit<QuizAttempt, "id" | "createdAt">): Promise<QuizAttempt> {
    const row = await this.one("quiz_attempts", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        user_id: input.userId,
        course_slug: input.courseSlug,
        module_slug: input.moduleSlug,
        score: input.score,
        total: input.total,
        answers: input.answers,
      }),
    });
    if (!row) throw new Error("supabase-empty");
    return mapQuiz(row);
  }

  async listQuizAttempts(userId: string, courseSlug: string, moduleSlug?: string): Promise<QuizAttempt[]> {
    const moduleFilter = moduleSlug ? `&module_slug=eq.${this.q(moduleSlug)}` : "";
    return (await this.rows(`quiz_attempts?user_id=eq.${this.q(userId)}&course_slug=eq.${this.q(courseSlug)}${moduleFilter}&order=created_at.desc`)).map(mapQuiz);
  }

  async saveExercise(input: Omit<ExerciseNote, "id" | "updatedAt">): Promise<ExerciseNote> {
    const row = await this.one("exercises?on_conflict=user_id,course_slug,lesson_slug", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        user_id: input.userId,
        course_slug: input.courseSlug,
        lesson_slug: input.lessonSlug,
        text: input.text,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!row) throw new Error("supabase-empty");
    return mapExercise(row);
  }

  async findExercise(userId: string, courseSlug: string, lessonSlug: string): Promise<ExerciseNote | null> {
    const row = await this.one(`exercises?user_id=eq.${this.q(userId)}&course_slug=eq.${this.q(courseSlug)}&lesson_slug=eq.${this.q(lessonSlug)}&limit=1`);
    return row ? mapExercise(row) : null;
  }

  async getSettings(): Promise<AcademySettings> {
    const row = await this.one("settings?id=eq.true&limit=1");
    return row ? mapSettings(row) : { ...defaultSettings };
  }

  async saveSettings(next: AcademySettings): Promise<AcademySettings> {
    const row = await this.one("settings?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        id: true,
        guarantee_text: next.guaranteeText,
        instructor_name: next.instructorName,
        instructor_role: next.instructorRole,
        instructor_photo: next.instructorPhoto,
        instructor_bio: next.instructorBio,
        instructor_is_placeholder: next.instructorIsPlaceholder,
      }),
    });
    return row ? mapSettings(row) : next;
  }

  async addConsent(input: Omit<ConsentRecord, "id" | "createdAt">): Promise<ConsentRecord> {
    const row = await this.one("consents", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ email: input.email, user_id: input.userId, kind: input.kind, accepted: input.accepted, source: input.source }),
    });
    if (!row) throw new Error("supabase-empty");
    return mapConsent(row);
  }

  async listConsents(page = 1, pageSize = 20): Promise<Page<ConsentRecord>> {
    return this.page("consents", page, pageSize, "created_at", mapConsent);
  }

  async addLead(email: string, courseSlug: string): Promise<PreviewLead> {
    const row = await this.one("preview_leads", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), course_slug: courseSlug }),
    });
    if (!row) throw new Error("supabase-empty");
    return { id: String(row.id), email: String(row.email), courseSlug: String(row.course_slug), createdAt: String(row.created_at) };
  }

  async saveNote(input: Omit<LessonNote, "id" | "updatedAt">): Promise<LessonNote> {
    const row = await this.one("lesson_notes?on_conflict=user_id,course_slug,lesson_slug", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        user_id: input.userId,
        course_slug: input.courseSlug,
        lesson_slug: input.lessonSlug,
        text: input.text,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!row) throw new Error("supabase-empty");
    return mapNote(row);
  }

  async findNote(userId: string, courseSlug: string, lessonSlug: string): Promise<LessonNote | null> {
    const row = await this.one(`lesson_notes?user_id=eq.${this.q(userId)}&course_slug=eq.${this.q(courseSlug)}&lesson_slug=eq.${this.q(lessonSlug)}&limit=1`);
    return row ? mapNote(row) : null;
  }

  async saveSubmission(input: Omit<ProjectSubmission, "id" | "updatedAt">): Promise<ProjectSubmission> {
    const row = await this.one("project_submissions?on_conflict=user_id,course_slug", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        user_id: input.userId,
        course_slug: input.courseSlug,
        text: input.text,
        link: input.link,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!row) throw new Error("supabase-empty");
    return mapSubmission(row);
  }

  async findSubmission(userId: string, courseSlug: string): Promise<ProjectSubmission | null> {
    const row = await this.one(`project_submissions?user_id=eq.${this.q(userId)}&course_slug=eq.${this.q(courseSlug)}&limit=1`);
    return row ? mapSubmission(row) : null;
  }

  async listSubmissions(page = 1, pageSize = 20): Promise<Page<ProjectSubmission>> {
    return this.page("project_submissions", page, pageSize, "updated_at", mapSubmission);
  }

  async addCertificate(input: Omit<Certificate, "id" | "verificationId" | "issuedAt">): Promise<Certificate> {
    const existing = await this.findCertificateFor(input.userId, input.courseSlug);
    if (existing) return existing;
    const row = await this.one("certificates", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        verification_id: randomUUID().replace(/-/g, "").slice(0, 12),
        user_id: input.userId,
        student_name: input.studentName,
        course_slug: input.courseSlug,
        course_title: input.courseTitle,
      }),
    });
    if (!row) throw new Error("supabase-empty");
    return mapCertificate(row);
  }

  async findCertificate(verificationId: string): Promise<Certificate | null> {
    const byCode = await this.one(`certificates?verification_id=eq.${this.q(verificationId)}&limit=1`);
    if (byCode) return mapCertificate(byCode);
    if (!/^[0-9a-f-]{36}$/i.test(verificationId)) return null;
    const byId = await this.one(`certificates?id=eq.${this.q(verificationId)}&limit=1`);
    return byId ? mapCertificate(byId) : null;
  }

  async findCertificateFor(userId: string, courseSlug: string): Promise<Certificate | null> {
    const row = await this.one(`certificates?user_id=eq.${this.q(userId)}&course_slug=eq.${this.q(courseSlug)}&limit=1`);
    return row ? mapCertificate(row) : null;
  }

  async listCertificates(page = 1, pageSize = 20): Promise<Page<Certificate>> {
    return this.page("certificates", page, pageSize, "issued_at", mapCertificate);
  }

  async scheduleMail(input: Omit<OnboardingMail, "id" | "sentAt" | "skipped">): Promise<void> {
    const existing = await this.one(`onboarding_mails?user_id=eq.${this.q(input.userId)}&kind=eq.${this.q(input.kind)}&limit=1`);
    if (existing) return;
    await this.rows("onboarding_mails", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: input.userId, email: input.email, name: input.name, kind: input.kind, scheduled_for: input.scheduledFor }),
    });
  }

  async dueMails(now: string): Promise<OnboardingMail[]> {
    return (await this.rows(`onboarding_mails?sent_at=is.null&scheduled_for=lte.${this.q(now)}`)).map(mapMail);
  }

  async markMail(id: string, skipped: boolean): Promise<void> {
    await this.rows(`onboarding_mails?id=eq.${this.q(id)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ sent_at: new Date().toISOString(), skipped }),
    });
  }

  async setInvoice(orderId: string, provider: string | null, url: string | null): Promise<void> {
    await this.rows(`orders?id=eq.${this.q(orderId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ invoice_provider: provider, invoice_url: url }),
    });
  }

  async unsubscribe(email: string): Promise<void> {
    const user = await this.findUserByEmail(email);
    await this.addConsent({ email: email.trim().toLowerCase(), userId: user?.id ?? null, kind: "marketing", accepted: false, source: "unsubscribe" });
  }

  private async page<T>(table: string, page: number, pageSize: number, orderColumn: string, map: (row: Row) => T): Promise<Page<T>> {
    const size = Math.min(50, Math.max(1, pageSize || 20));
    const current = Math.max(1, page || 1);
    const response = await this.raw(`${table}?select=*&order=${orderColumn}.desc&limit=${size}&offset=${(current - 1) * size}`, {
      headers: { Prefer: "count=exact" },
    });
    const data = (await response.json()) as Row[];
    const total = Number((response.headers.get("content-range") || "").split("/")[1]) || data.length;
    return { items: data.map(map), total, page: current, pageSize: size };
  }
}

function mapUser(row: Row): User {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    phone: String(row.phone || ""),
    passwordHash: String(row.password_hash),
    role: row.role === "admin" ? "admin" : "student",
    loginNonce: String(row.login_nonce || ""),
    passwordNonce: String(row.password_nonce || ""),
    createdAt: String(row.created_at),
  };
}

function mapCoupon(row: Row): Coupon {
  return {
    id: String(row.id),
    code: String(row.code),
    kind: row.kind === "fixed" ? "fixed" : "percent",
    amount: Number(row.amount),
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    maxUses: row.max_uses === null || row.max_uses === undefined ? null : Number(row.max_uses),
    uses: Number(row.uses || 0),
    courseSlugs: Array.isArray(row.course_slugs) ? row.course_slugs.map(String) : null,
    active: Boolean(row.active),
  };
}

function mapBundle(row: Row): Bundle {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    description: String(row.description || ""),
    courseSlugs: Array.isArray(row.course_slugs) ? row.course_slugs.map(String) : [],
    priceIls: Number(row.price_ils),
    active: Boolean(row.active),
  };
}

function mapPrice(row: Row): PriceOverride {
  return {
    courseSlug: String(row.course_slug),
    priceIls: Number(row.price_ils),
    compareAtIls: row.compare_at_ils === null || row.compare_at_ils === undefined ? null : Number(row.compare_at_ils),
    maxInstallments: row.max_installments === null || row.max_installments === undefined ? null : Number(row.max_installments),
  };
}

function mapOrder(row: Row): Order {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    status: String(row.status) as OrderStatus,
    provider: String(row.provider) as Order["provider"],
    providerRef: String(row.provider_ref || ""),
    currency: "ILS",
    subtotalIls: Number(row.subtotal_ils),
    discountIls: Number(row.discount_ils),
    totalIls: Number(row.total_ils),
    couponCode: row.coupon_code ? String(row.coupon_code) : null,
    items: Array.isArray(row.items) ? (row.items as Order["items"]) : [],
    courseSlugs: Array.isArray(row.course_slugs) ? row.course_slugs.map(String) : [],
    eventId: String(row.event_id),
    idempotencyKey: String(row.idempotency_key),
    installments: Number(row.installments || 1),
    installmentIls: Number(row.installment_ils || row.total_ils || 0),
    firstInstallmentIls: Number(row.first_installment_ils || row.total_ils || 0),
    termsAcceptedAt: row.terms_accepted_at ? String(row.terms_accepted_at) : null,
    marketingOptIn: Boolean(row.marketing_opt_in),
    invoiceUrl: row.invoice_url ? String(row.invoice_url) : null,
    invoiceProvider: row.invoice_provider ? String(row.invoice_provider) : null,
    metaConsent: Boolean(row.meta_consent),
    chargeFils: row.charge_fils === null || row.charge_fils === undefined ? null : Number(row.charge_fils),
    chargeCurrency: row.charge_currency === "AED" ? "AED" : null,
    phone: String(row.phone || ""),
    utmSource: String(row.utm_source || ""),
    utmMedium: String(row.utm_medium || ""),
    utmCampaign: String(row.utm_campaign || ""),
    utmContent: String(row.utm_content || ""),
    utmTerm: String(row.utm_term || ""),
    fbclid: String(row.fbclid || ""),
    fbp: String(row.fbp || ""),
    fbc: String(row.fbc || ""),
    createdAt: String(row.created_at),
    paidAt: row.paid_at ? String(row.paid_at) : null,
  };
}

function mapEntitlement(row: Row): Entitlement {
  return {
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    orderId: String(row.order_id),
    grantedAt: String(row.granted_at),
    expiresAt: row.expires_at ? String(row.expires_at) : undefined,
  };
}

function mapCancellation(row: Row): Cancellation {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    orderId: String(row.order_id),
    requestedAt: String(row.requested_at),
    status: row.status === "accepted" ? "accepted" : "recorded",
    refundBy: row.refund_by ? String(row.refund_by) : null,
    note: String(row.note || ""),
  };
}

function mapProgress(row: Row): ProgressRow {
  return {
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    lessonSlug: String(row.lesson_slug),
    completed: Boolean(row.completed),
    updatedAt: String(row.updated_at),
  };
}

function mapQuiz(row: Row): QuizAttempt {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    moduleSlug: String(row.module_slug),
    score: Number(row.score),
    total: Number(row.total),
    answers: Array.isArray(row.answers) ? row.answers.map(Number) : [],
    createdAt: String(row.created_at),
  };
}

function mapExercise(row: Row): ExerciseNote {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    lessonSlug: String(row.lesson_slug),
    text: String(row.text || ""),
    updatedAt: String(row.updated_at),
  };
}

function mapSettings(row: Row): AcademySettings {
  return {
    guaranteeText: String(row.guarantee_text || defaultSettings.guaranteeText),
    instructorName: String(row.instructor_name || defaultSettings.instructorName),
    instructorRole: String(row.instructor_role || defaultSettings.instructorRole),
    instructorPhoto: String(row.instructor_photo || ""),
    instructorBio: String(row.instructor_bio || ""),
    instructorIsPlaceholder: Boolean(row.instructor_is_placeholder),
  };
}

function mapConsent(row: Row): ConsentRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    userId: row.user_id ? String(row.user_id) : null,
    kind: row.kind === "marketing" ? "marketing" : "terms",
    accepted: Boolean(row.accepted),
    createdAt: String(row.created_at),
    source: String(row.source || ""),
  };
}

function mapNote(row: Row): LessonNote {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    lessonSlug: String(row.lesson_slug),
    text: String(row.text || ""),
    updatedAt: String(row.updated_at),
  };
}

function mapSubmission(row: Row): ProjectSubmission {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    text: String(row.text || ""),
    link: String(row.link || ""),
    updatedAt: String(row.updated_at),
  };
}

function mapCertificate(row: Row): Certificate {
  return {
    id: String(row.id),
    verificationId: String(row.verification_id),
    userId: String(row.user_id),
    studentName: String(row.student_name),
    courseSlug: String(row.course_slug),
    courseTitle: String(row.course_title),
    issuedAt: String(row.issued_at),
  };
}

function mapMail(row: Row): OnboardingMail {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    email: String(row.email),
    name: String(row.name),
    kind: String(row.kind) as OnboardingMail["kind"],
    scheduledFor: String(row.scheduled_for),
    sentAt: row.sent_at ? String(row.sent_at) : null,
    skipped: Boolean(row.skipped),
  };
}
