import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool, type QueryResultRow } from "pg";
import { accessExpiry, entitlementActive, REFUND_WINDOW_MS } from "./access";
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

type Row = QueryResultRow;

const pools = new Map<string, Pool>();

function poolFor(connectionString: string): Pool {
  const existing = pools.get(connectionString);
  if (existing) return existing;
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    application_name: "beo-academy",
    options: "-c search_path=academy",
  });
  pools.set(connectionString, pool);
  return pool;
}

/**
 * Postgres driver for schema academy on project beo-os.
 * Every statement is schema-qualified so public and other schemas are not written.
 */
export class PostgresStore extends MemoryStore {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    super();
    this.pool = poolFor(connectionString);
  }

  async ping(): Promise<void> {
    await this.one("select id from academy.users limit 1");
  }

  private async rows<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await this.pool.query<T>(sql, params);
    return result.rows;
  }

  private async one<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
    const list = await this.rows<T>(sql, params);
    return list[0] ?? null;
  }

  async countUsers(): Promise<number> {
    const row = await this.one<{ count: number }>("select count(*)::int as count from academy.users");
    return row?.count ?? 0;
  }

  async createUser(input: Omit<User, "id" | "createdAt" | "phone" | "loginNonce" | "passwordNonce"> & Partial<Pick<User, "phone" | "loginNonce" | "passwordNonce">>): Promise<User> {
    try {
      const row = await this.one(
        `insert into academy.users (email, name, phone, password_hash, role, login_nonce, password_nonce)
         values ($1, $2, $3, $4, $5, $6, $7) returning *`,
        [
          input.email.trim().toLowerCase(),
          input.name,
          input.phone?.trim() || "",
          input.passwordHash,
          input.role,
          input.loginNonce || randomBytes(16).toString("hex"),
          input.passwordNonce || randomBytes(16).toString("hex"),
        ],
      );
      if (!row) throw new Error("postgres-empty");
      return mapUser(row);
    } catch (error) {
      if (isUnique(error)) throw new Error("email-taken");
      throw error;
    }
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const row = await this.one("select * from academy.users where email = $1 limit 1", [email.trim().toLowerCase()]);
    return row ? mapUser(row) : null;
  }

  async findUserById(id: string): Promise<User | null> {
    const row = await this.one("select * from academy.users where id = $1 limit 1", [id]);
    return row ? mapUser(row) : null;
  }

  async updateUserContact(id: string, patch: { phone?: string; name?: string }): Promise<User | null> {
    const row = await this.one(
      `update academy.users set
         phone = case when $2::text <> '' then $2 else phone end,
         name = case when $3::text <> '' then $3 else name end
       where id = $1 returning *`,
      [id, patch.phone?.trim() || "", patch.name?.trim() || ""],
    );
    return row ? mapUser(row) : null;
  }

  async setPassword(id: string, passwordHash: string): Promise<void> {
    const row = await this.one(
      "update academy.users set password_hash = $2, password_nonce = $3 where id = $1 returning id",
      [id, passwordHash, randomBytes(16).toString("hex")],
    );
    if (!row) throw new Error("user-missing");
  }

  async rotateNonce(id: string, purpose: "login" | "password"): Promise<void> {
    const column = purpose === "login" ? "login_nonce" : "password_nonce";
    await this.rows(`update academy.users set ${column} = $2 where id = $1`, [id, randomBytes(16).toString("hex")]);
  }

  async listUsers(page = 1, pageSize = 20): Promise<Page<PublicUser>> {
    const result = await this.page("users", "created_at", mapUser, page, pageSize);
    return { ...result, items: result.items.map(toPublicUser) };
  }

  async upsertCoupon(input: Omit<Coupon, "id" | "uses"> & { id?: string; uses?: number }): Promise<Coupon> {
    const code = input.code.trim().toUpperCase();
    const row = await this.one(
      `insert into academy.coupons (id, code, kind, amount, expires_at, max_uses, uses, course_slugs, active)
       values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, coalesce($7, 0), $8, $9)
       on conflict (code) do update set
         kind = excluded.kind, amount = excluded.amount, expires_at = excluded.expires_at,
         max_uses = excluded.max_uses,
         uses = case when $7::int is null then academy.coupons.uses else excluded.uses end,
         course_slugs = excluded.course_slugs, active = excluded.active
       returning *`,
      [input.id ?? null, code, input.kind, input.amount, input.expiresAt, input.maxUses, input.uses ?? null, input.courseSlugs, input.active],
    );
    if (!row) throw new Error("postgres-empty");
    return mapCoupon(row);
  }

  async listCoupons(): Promise<Coupon[]> {
    return (await this.rows("select * from academy.coupons")).map(mapCoupon);
  }

  async findCoupon(code: string): Promise<Coupon | null> {
    const row = await this.one("select * from academy.coupons where code = $1 limit 1", [code.trim().toUpperCase()]);
    return row ? mapCoupon(row) : null;
  }

  async deleteCoupon(id: string): Promise<void> {
    await this.rows("delete from academy.coupons where id = $1", [id]);
  }

  async upsertBundle(input: Omit<Bundle, "id"> & { id?: string }): Promise<Bundle> {
    const row = await this.one(
      `insert into academy.bundles (id, slug, title, description, course_slugs, price_ils, active)
       values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7)
       on conflict (slug) do update set
         title = excluded.title, description = excluded.description, course_slugs = excluded.course_slugs,
         price_ils = excluded.price_ils, active = excluded.active
       returning *`,
      [input.id ?? null, input.slug, input.title, input.description, input.courseSlugs, input.priceIls, input.active],
    );
    if (!row) throw new Error("postgres-empty");
    return mapBundle(row);
  }

  async listBundles(): Promise<Bundle[]> {
    return (await this.rows("select * from academy.bundles")).map(mapBundle);
  }

  async findBundle(slug: string): Promise<Bundle | null> {
    const row = await this.one("select * from academy.bundles where slug = $1 limit 1", [slug]);
    return row ? mapBundle(row) : null;
  }

  async deleteBundle(id: string): Promise<void> {
    await this.rows("delete from academy.bundles where id = $1", [id]);
  }

  async setPrice(override: PriceOverride): Promise<void> {
    await this.rows(
      `insert into academy.price_overrides (course_slug, price_ils, compare_at_ils, max_installments)
       values ($1, $2, $3, $4)
       on conflict (course_slug) do update set
         price_ils = excluded.price_ils, compare_at_ils = excluded.compare_at_ils, max_installments = excluded.max_installments`,
      [override.courseSlug, override.priceIls, override.compareAtIls, override.maxInstallments ?? null],
    );
  }

  async getPrice(courseSlug: string): Promise<PriceOverride | null> {
    const row = await this.one("select * from academy.price_overrides where course_slug = $1 limit 1", [courseSlug]);
    return row ? mapPrice(row) : null;
  }

  async listPrices(): Promise<PriceOverride[]> {
    return (await this.rows("select * from academy.price_overrides")).map(mapPrice);
  }

  async findOrder(id: string): Promise<Order | null> {
    const row = await this.one("select * from academy.orders where id = $1 limit 1", [id]);
    return row ? mapOrder(row) : null;
  }

  async findOrderByIdempotency(userId: string, key: string): Promise<Order | null> {
    const row = await this.one("select * from academy.orders where user_id = $1 and idempotency_key = $2 limit 1", [userId, key]);
    return row ? mapOrder(row) : null;
  }

  async findOrderByProviderRef(providerRef: string): Promise<Order | null> {
    if (!providerRef) return null;
    const row = await this.one("select * from academy.orders where provider_ref = $1 limit 1", [providerRef]);
    return row ? mapOrder(row) : null;
  }

  async createOrder(input: Parameters<MemoryStore["createOrder"]>[0]): Promise<Order> {
    const row = await this.one(
      `insert into academy.orders (
         user_id, status, provider, provider_ref, currency, subtotal_ils, discount_ils, total_ils, coupon_code,
         items, course_slugs, event_id, idempotency_key, installments, installment_ils, first_installment_ils,
         terms_accepted_at, marketing_opt_in, invoice_url, invoice_provider, meta_consent, charge_fils, charge_currency,
         phone, utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, fbp, fbc, locale, total_aed, terms_version
       ) values (
         $1, 'pending', $2, $3, $31, $4, $5, $6, $7,
         $8::jsonb, $9, $10, $11, $12, $13, $14,
         $15, $16, $17, $18, $19, $20, $21,
         $22, $23, $24, $25, $26, $27, $28, $29, $30, $32, $33, $34
       ) returning *`,
      [
        input.userId,
        input.provider,
        input.providerRef ?? "",
        input.subtotalIls,
        input.discountIls,
        input.totalIls,
        input.couponCode,
        JSON.stringify(input.items),
        input.courseSlugs,
        input.eventId,
        input.idempotencyKey,
        input.installments ?? 1,
        input.installmentIls ?? input.totalIls,
        input.firstInstallmentIls ?? input.totalIls,
        input.termsAcceptedAt ?? null,
        input.marketingOptIn ?? false,
        input.invoiceUrl ?? null,
        input.invoiceProvider ?? null,
        input.metaConsent ?? false,
        input.chargeFils ?? null,
        input.chargeCurrency ?? null,
        input.phone ?? "",
        input.utmSource ?? "",
        input.utmMedium ?? "",
        input.utmCampaign ?? "",
        input.utmContent ?? "",
        input.utmTerm ?? "",
        input.fbclid ?? "",
        input.fbp ?? "",
        input.fbc ?? "",
        input.currency ?? "ILS",
        input.locale ?? "he",
        input.totalAed ?? null,
        input.termsVersion ?? null,
      ],
    );
    if (!row) throw new Error("postgres-empty");
    return mapOrder(row);
  }

  async listOrders(page = 1, pageSize = 20): Promise<Page<Order>> {
    return this.page("orders", "created_at", mapOrder, page, pageSize);
  }

  async listOrdersForUser(userId: string): Promise<Order[]> {
    return (await this.rows("select * from academy.orders where user_id = $1 order by created_at desc", [userId])).map(mapOrder);
  }

  async markOrderPaid(orderId: string, providerRef: string, now = new Date()): Promise<{ order: Order; alreadyPaid: boolean }> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      const current = await client.query("select * from academy.orders where id = $1 for update", [orderId]);
      const existing = current.rows[0] ? mapOrder(current.rows[0]) : null;
      if (!existing) throw new Error("order-missing");
      if (existing.status === "paid") {
        await client.query("commit");
        return { order: existing, alreadyPaid: true };
      }
      if (existing.status !== "pending") throw new Error("order-not-pending");
      if (existing.couponCode) {
        const couponRow = await client.query("select * from academy.coupons where code = $1 for update", [existing.couponCode]);
        const coupon = couponRow.rows[0] ? mapCoupon(couponRow.rows[0]) : null;
        if (!coupon || !coupon.active) throw new Error("coupon-invalid");
        if (coupon.expiresAt && Date.parse(coupon.expiresAt) < now.getTime()) throw new Error("coupon-expired");
        if (coupon.maxUses !== null && coupon.uses >= coupon.maxUses) throw new Error("coupon-exhausted");
        await client.query("update academy.coupons set uses = uses + 1 where id = $1", [coupon.id]);
      }
      const paidAt = now.toISOString();
      const updated = await client.query(
        "update academy.orders set status = 'paid', provider_ref = $2, paid_at = $3 where id = $1 and status = 'pending' returning *",
        [orderId, providerRef || existing.providerRef, paidAt],
      );
      const order = updated.rows[0] ? mapOrder(updated.rows[0]) : null;
      if (!order) throw new Error("order-missing");
      const expiresAt = accessExpiry(order.paidAt || paidAt);
      for (const slug of order.courseSlugs) {
        if (slug === "payment-test") continue;
        const held = await client.query(
          "select * from academy.entitlements where user_id = $1 and course_slug = $2 limit 1",
          [order.userId, slug],
        );
        const currentEntitlement = held.rows[0] ? mapEntitlement(held.rows[0]) : null;
        if (currentEntitlement && entitlementActive(currentEntitlement, now.getTime()) && currentEntitlement.orderId !== order.id) continue;
        await client.query(
          `insert into academy.entitlements (user_id, course_slug, order_id, granted_at, expires_at)
           values ($1, $2, $3, $4, $5)
           on conflict (user_id, course_slug) do update set order_id = excluded.order_id, granted_at = excluded.granted_at, expires_at = excluded.expires_at`,
          [order.userId, slug, order.id, order.paidAt || paidAt, expiresAt],
        );
      }
      await client.query("commit");
      return { order, alreadyPaid: false };
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async markOrderStatus(orderId: string, status: OrderStatus, providerRef = ""): Promise<Order> {
    const existing = await this.findOrder(orderId);
    if (!existing) throw new Error("order-missing");
    if (existing.status === "paid") return existing;
    const row = await this.one(
      "update academy.orders set status = $2, provider_ref = case when $3 <> '' then $3 else provider_ref end where id = $1 returning *",
      [orderId, status, providerRef],
    );
    if (!row) throw new Error("order-missing");
    return mapOrder(row);
  }

  async setPaymentDraft(orderId: string, patch: { providerRef?: string; chargeFils?: number | null; chargeCurrency?: "AED" | null; metaConsent?: boolean }): Promise<void> {
    await this.rows(
      `update academy.orders set
         provider_ref = coalesce($2, provider_ref),
         charge_fils = case when $3::boolean then $4::int else charge_fils end,
         charge_currency = case when $5::boolean then $6 else charge_currency end,
         meta_consent = case when $7::boolean then $8::boolean else meta_consent end
       where id = $1`,
      [
        orderId,
        patch.providerRef || null,
        patch.chargeFils !== undefined,
        patch.chargeFils ?? null,
        patch.chargeCurrency !== undefined,
        patch.chargeCurrency ?? null,
        patch.metaConsent !== undefined,
        patch.metaConsent ?? false,
      ],
    );
  }

  async hasEntitlement(userId: string, courseSlug: string, now = new Date()): Promise<boolean> {
    const row = await this.findEntitlement(userId, courseSlug);
    return Boolean(row && entitlementActive(row, now.getTime()));
  }

  async findEntitlement(userId: string, courseSlug: string): Promise<Entitlement | null> {
    const row = await this.one("select * from academy.entitlements where user_id = $1 and course_slug = $2 limit 1", [userId, courseSlug]);
    return row ? mapEntitlement(row) : null;
  }

  async listEntitlements(userId: string): Promise<Entitlement[]> {
    return (await this.rows("select * from academy.entitlements where user_id = $1", [userId])).map(mapEntitlement);
  }

  async requestCancellation(
    userId: string,
    orderId: string,
    now = new Date(),
    options?: { windowMs?: number; allowRefund?: boolean },
  ): Promise<Cancellation> {
    const order = await this.findOrder(orderId);
    if (!order || order.userId !== userId || order.status !== "paid" || !order.paidAt) throw new Error("cancel-not-allowed");
    const existing = await this.one("select * from academy.cancellations where order_id = $1 limit 1", [orderId]);
    if (existing) return mapCancellation(existing);
    const windowMs = options?.windowMs ?? REFUND_WINDOW_MS;
    const within = now.getTime() <= Date.parse(order.paidAt) + windowMs && options?.allowRefund !== false;
    const requestedAt = now.toISOString();
    const row = await this.one(
      `insert into academy.cancellations (user_id, order_id, requested_at, status, refund_by, note)
       values ($1, $2, $3, $4, $5, '') returning *`,
      [userId, orderId, requestedAt, within ? "accepted" : "recorded", within ? new Date(now.getTime() + windowMs).toISOString() : null],
    );
    if (!row) throw new Error("postgres-empty");
    if (within) {
      await this.rows("update academy.entitlements set expires_at = $3 where order_id = $1 and user_id = $2", [orderId, userId, requestedAt]);
    }
    return mapCancellation(row);
  }

  async listCancellations(userId: string): Promise<Cancellation[]> {
    return (await this.rows("select * from academy.cancellations where user_id = $1", [userId])).map(mapCancellation);
  }

  async upsertProgress(row: Omit<ProgressRow, "updatedAt"> & { updatedAt?: string }): Promise<ProgressRow> {
    const saved = await this.one(
      `insert into academy.progress (user_id, course_slug, lesson_slug, completed, updated_at)
       values ($1, $2, $3, $4, $5)
       on conflict (user_id, course_slug, lesson_slug) do update set completed = excluded.completed, updated_at = excluded.updated_at
       returning *`,
      [row.userId, row.courseSlug, row.lessonSlug, row.completed, row.updatedAt ?? new Date().toISOString()],
    );
    if (!saved) throw new Error("postgres-empty");
    return mapProgress(saved);
  }

  async listProgress(userId: string, courseSlug?: string): Promise<ProgressRow[]> {
    if (courseSlug) {
      return (await this.rows("select * from academy.progress where user_id = $1 and course_slug = $2", [userId, courseSlug])).map(mapProgress);
    }
    return (await this.rows("select * from academy.progress where user_id = $1", [userId])).map(mapProgress);
  }

  async addQuizAttempt(input: Omit<QuizAttempt, "id" | "createdAt">): Promise<QuizAttempt> {
    const row = await this.one(
      `insert into academy.quiz_attempts (user_id, course_slug, module_slug, score, total, answers)
       values ($1, $2, $3, $4, $5, $6::jsonb) returning *`,
      [input.userId, input.courseSlug, input.moduleSlug, input.score, input.total, JSON.stringify(input.answers)],
    );
    if (!row) throw new Error("postgres-empty");
    return mapQuiz(row);
  }

  async listQuizAttempts(userId: string, courseSlug: string, moduleSlug?: string): Promise<QuizAttempt[]> {
    if (moduleSlug) {
      return (await this.rows(
        "select * from academy.quiz_attempts where user_id = $1 and course_slug = $2 and module_slug = $3 order by created_at desc",
        [userId, courseSlug, moduleSlug],
      )).map(mapQuiz);
    }
    return (await this.rows(
      "select * from academy.quiz_attempts where user_id = $1 and course_slug = $2 order by created_at desc",
      [userId, courseSlug],
    )).map(mapQuiz);
  }

  async saveExercise(input: Omit<ExerciseNote, "id" | "updatedAt">): Promise<ExerciseNote> {
    const row = await this.one(
      `insert into academy.exercises (user_id, course_slug, lesson_slug, text, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (user_id, course_slug, lesson_slug) do update set text = excluded.text, updated_at = now()
       returning *`,
      [input.userId, input.courseSlug, input.lessonSlug, input.text],
    );
    if (!row) throw new Error("postgres-empty");
    return mapExercise(row);
  }

  async findExercise(userId: string, courseSlug: string, lessonSlug: string): Promise<ExerciseNote | null> {
    const row = await this.one(
      "select * from academy.exercises where user_id = $1 and course_slug = $2 and lesson_slug = $3 limit 1",
      [userId, courseSlug, lessonSlug],
    );
    return row ? mapExercise(row) : null;
  }

  async getSettings(): Promise<AcademySettings> {
    const row = await this.one("select * from academy.settings where id = true limit 1");
    return row ? mapSettings(row) : { ...defaultSettings };
  }

  async saveSettings(next: AcademySettings): Promise<AcademySettings> {
    const row = await this.one(
      `insert into academy.settings (id, guarantee_text, instructor_name, instructor_role, instructor_photo, instructor_bio, instructor_is_placeholder)
       values (true, $1, $2, $3, $4, $5, $6)
       on conflict (id) do update set
         guarantee_text = excluded.guarantee_text, instructor_name = excluded.instructor_name,
         instructor_role = excluded.instructor_role, instructor_photo = excluded.instructor_photo,
         instructor_bio = excluded.instructor_bio, instructor_is_placeholder = excluded.instructor_is_placeholder
       returning *`,
      [next.guaranteeText, next.instructorName, next.instructorRole, next.instructorPhoto, next.instructorBio, next.instructorIsPlaceholder],
    );
    return row ? mapSettings(row) : next;
  }

  async addConsent(input: Omit<ConsentRecord, "id" | "createdAt">): Promise<ConsentRecord> {
    const row = await this.one(
      `insert into academy.consents (email, user_id, kind, accepted, source) values ($1, $2, $3, $4, $5) returning *`,
      [input.email, input.userId, input.kind, input.accepted, input.source],
    );
    if (!row) throw new Error("postgres-empty");
    return mapConsent(row);
  }

  async listConsents(page = 1, pageSize = 20): Promise<Page<ConsentRecord>> {
    return this.page("consents", "created_at", mapConsent, page, pageSize);
  }

  async addLead(email: string, courseSlug: string): Promise<PreviewLead> {
    const row = await this.one(
      "insert into academy.preview_leads (email, course_slug) values ($1, $2) returning *",
      [email.trim().toLowerCase(), courseSlug],
    );
    if (!row) throw new Error("postgres-empty");
    return { id: String(row.id), email: String(row.email), courseSlug: String(row.course_slug), createdAt: iso(row.created_at) };
  }

  async saveNote(input: Omit<LessonNote, "id" | "updatedAt">): Promise<LessonNote> {
    const row = await this.one(
      `insert into academy.lesson_notes (user_id, course_slug, lesson_slug, text, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (user_id, course_slug, lesson_slug) do update set text = excluded.text, updated_at = now()
       returning *`,
      [input.userId, input.courseSlug, input.lessonSlug, input.text],
    );
    if (!row) throw new Error("postgres-empty");
    return mapNote(row);
  }

  async findNote(userId: string, courseSlug: string, lessonSlug: string): Promise<LessonNote | null> {
    const row = await this.one(
      "select * from academy.lesson_notes where user_id = $1 and course_slug = $2 and lesson_slug = $3 limit 1",
      [userId, courseSlug, lessonSlug],
    );
    return row ? mapNote(row) : null;
  }

  async saveSubmission(input: Omit<ProjectSubmission, "id" | "updatedAt">): Promise<ProjectSubmission> {
    const row = await this.one(
      `insert into academy.project_submissions (user_id, course_slug, text, link, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (user_id, course_slug) do update set text = excluded.text, link = excluded.link, updated_at = now()
       returning *`,
      [input.userId, input.courseSlug, input.text, input.link],
    );
    if (!row) throw new Error("postgres-empty");
    return mapSubmission(row);
  }

  async findSubmission(userId: string, courseSlug: string): Promise<ProjectSubmission | null> {
    const row = await this.one("select * from academy.project_submissions where user_id = $1 and course_slug = $2 limit 1", [userId, courseSlug]);
    return row ? mapSubmission(row) : null;
  }

  async listSubmissions(page = 1, pageSize = 20): Promise<Page<ProjectSubmission>> {
    return this.page("project_submissions", "updated_at", mapSubmission, page, pageSize);
  }

  async addCertificate(input: Omit<Certificate, "id" | "verificationId" | "issuedAt">): Promise<Certificate> {
    const existing = await this.findCertificateFor(input.userId, input.courseSlug);
    if (existing) return existing;
    const row = await this.one(
      `insert into academy.certificates (verification_id, user_id, student_name, course_slug, course_title)
       values ($1, $2, $3, $4, $5) returning *`,
      [randomUUID().replace(/-/g, "").slice(0, 12), input.userId, input.studentName, input.courseSlug, input.courseTitle],
    );
    if (!row) throw new Error("postgres-empty");
    return mapCertificate(row);
  }

  async findCertificate(verificationId: string): Promise<Certificate | null> {
    const byCode = await this.one("select * from academy.certificates where verification_id = $1 limit 1", [verificationId]);
    if (byCode) return mapCertificate(byCode);
    if (!/^[0-9a-f-]{36}$/i.test(verificationId)) return null;
    const byId = await this.one("select * from academy.certificates where id = $1 limit 1", [verificationId]);
    return byId ? mapCertificate(byId) : null;
  }

  async findCertificateFor(userId: string, courseSlug: string): Promise<Certificate | null> {
    const row = await this.one("select * from academy.certificates where user_id = $1 and course_slug = $2 limit 1", [userId, courseSlug]);
    return row ? mapCertificate(row) : null;
  }

  async listCertificates(page = 1, pageSize = 20): Promise<Page<Certificate>> {
    return this.page("certificates", "issued_at", mapCertificate, page, pageSize);
  }

  async scheduleMail(input: Omit<OnboardingMail, "id" | "sentAt" | "skipped">): Promise<void> {
    await this.rows(
      `insert into academy.onboarding_mails (user_id, email, name, kind, scheduled_for)
       values ($1, $2, $3, $4, $5)
       on conflict (user_id, kind) do nothing`,
      [input.userId, input.email, input.name, input.kind, input.scheduledFor],
    );
  }

  async dueMails(now: string): Promise<OnboardingMail[]> {
    return (await this.rows(
      "select * from academy.onboarding_mails where sent_at is null and scheduled_for <= $1",
      [now],
    )).map(mapMail);
  }

  async markMail(id: string, skipped: boolean): Promise<void> {
    await this.rows("update academy.onboarding_mails set sent_at = now(), skipped = $2 where id = $1", [id, skipped]);
  }

  async setInvoice(orderId: string, provider: string | null, url: string | null): Promise<void> {
    await this.rows("update academy.orders set invoice_provider = $2, invoice_url = $3 where id = $1", [orderId, provider, url]);
  }

  async unsubscribe(email: string): Promise<void> {
    const user = await this.findUserByEmail(email);
    await this.addConsent({ email: email.trim().toLowerCase(), userId: user?.id ?? null, kind: "marketing", accepted: false, source: "unsubscribe" });
  }

  async issueSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    const hash = createHash("sha256").update(token).digest("hex");
    await this.rows(
      "insert into academy.sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '30 days')",
      [userId, hash],
    );
    return token;
  }

  async userIdForSession(token: string | null): Promise<string | null> {
    if (!token) return null;
    const hash = createHash("sha256").update(token).digest("hex");
    const row = await this.one<{ user_id: string }>(
      "select user_id from academy.sessions where token_hash = $1 and expires_at > now() limit 1",
      [hash],
    );
    return row ? String(row.user_id) : null;
  }

  async revokeSession(token: string | null): Promise<void> {
    if (!token) return;
    const hash = createHash("sha256").update(token).digest("hex");
    await this.rows("delete from academy.sessions where token_hash = $1", [hash]);
  }

  async claimWebhook(provider: string, eventKey: string): Promise<boolean> {
    const row = await this.one(
      "insert into academy.webhook_events (provider, event_key) values ($1, $2) on conflict do nothing returning event_key",
      [provider, eventKey],
    );
    return Boolean(row);
  }

  async releaseWebhook(provider: string, eventKey: string): Promise<void> {
    await this.rows("delete from academy.webhook_events where provider = $1 and event_key = $2", [provider, eventKey]);
  }

  async claimSentMail(orderId: string, kind: string): Promise<boolean> {
    const row = await this.one(
      "insert into academy.sent_mails (order_id, kind) values ($1, $2) on conflict do nothing returning kind",
      [orderId, kind],
    );
    return Boolean(row);
  }

  async releaseSentMail(orderId: string, kind: string): Promise<void> {
    await this.rows("delete from academy.sent_mails where order_id = $1 and kind = $2", [orderId, kind]);
  }

  private async page<T>(table: string, orderColumn: string, map: (row: Row) => T, page = 1, pageSize = 20): Promise<Page<T>> {
    const size = Math.min(50, Math.max(1, pageSize || 20));
    const current = Math.max(1, page || 1);
    const count = await this.one<{ count: number }>(`select count(*)::int as count from academy.${table}`);
    const data = await this.rows(
      `select * from academy.${table} order by ${orderColumn} desc limit ${size} offset ${(current - 1) * size}`,
    );
    return { items: data.map(map), total: count?.count ?? data.length, page: current, pageSize: size };
  }
}

function isUnique(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505";
}

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? "");
}

function isoOrNull(value: unknown): string | null {
  if (value == null) return null;
  return iso(value);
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
    createdAt: iso(row.created_at),
  };
}

function mapCoupon(row: Row): Coupon {
  return {
    id: String(row.id),
    code: String(row.code),
    kind: row.kind === "fixed" ? "fixed" : "percent",
    amount: Number(row.amount),
    expiresAt: isoOrNull(row.expires_at),
    maxUses: row.max_uses == null ? null : Number(row.max_uses),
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
    compareAtIls: row.compare_at_ils == null ? null : Number(row.compare_at_ils),
    maxInstallments: row.max_installments == null ? null : Number(row.max_installments),
  };
}

function mapOrder(row: Row): Order {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    status: String(row.status) as OrderStatus,
    provider: String(row.provider) as Order["provider"],
    providerRef: String(row.provider_ref || ""),
    currency: row.currency === "AED" ? "AED" : "ILS",
    locale: row.locale === "ar" ? "ar" : "he",
    totalAed: row.total_aed == null ? null : Number(row.total_aed),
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
    termsAcceptedAt: isoOrNull(row.terms_accepted_at),
    termsVersion: row.terms_version ? String(row.terms_version) : null,
    marketingOptIn: Boolean(row.marketing_opt_in),
    invoiceUrl: row.invoice_url ? String(row.invoice_url) : null,
    invoiceProvider: row.invoice_provider ? String(row.invoice_provider) : null,
    metaConsent: Boolean(row.meta_consent),
    chargeFils: row.charge_fils == null ? null : Number(row.charge_fils),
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
    createdAt: iso(row.created_at),
    paidAt: isoOrNull(row.paid_at),
  };
}

function mapEntitlement(row: Row): Entitlement {
  return {
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    orderId: String(row.order_id),
    grantedAt: iso(row.granted_at),
    expiresAt: row.expires_at ? iso(row.expires_at) : undefined,
  };
}

function mapCancellation(row: Row): Cancellation {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    orderId: String(row.order_id),
    requestedAt: iso(row.requested_at),
    status: row.status === "accepted" ? "accepted" : "recorded",
    refundBy: isoOrNull(row.refund_by),
    note: String(row.note || ""),
  };
}

function mapProgress(row: Row): ProgressRow {
  return {
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    lessonSlug: String(row.lesson_slug),
    completed: Boolean(row.completed),
    updatedAt: iso(row.updated_at),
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
    createdAt: iso(row.created_at),
  };
}

function mapExercise(row: Row): ExerciseNote {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    lessonSlug: String(row.lesson_slug),
    text: String(row.text || ""),
    updatedAt: iso(row.updated_at),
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
    createdAt: iso(row.created_at),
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
    updatedAt: iso(row.updated_at),
  };
}

function mapSubmission(row: Row): ProjectSubmission {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    courseSlug: String(row.course_slug),
    text: String(row.text || ""),
    link: String(row.link || ""),
    updatedAt: iso(row.updated_at),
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
    issuedAt: iso(row.issued_at),
  };
}

function mapMail(row: Row): OnboardingMail {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    email: String(row.email),
    name: String(row.name),
    kind: String(row.kind) as OnboardingMail["kind"],
    scheduledFor: iso(row.scheduled_for),
    sentAt: isoOrNull(row.sent_at),
    skipped: Boolean(row.skipped),
  };
}
