import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { defaultBundles, defaultCoupons, DEV_ADMIN_EMAIL, DEV_ADMIN_NAME } from "./defaults";
import { hashPassword } from "./crypto";
import type {
  Bundle,
  Coupon,
  Entitlement,
  ExerciseNote,
  Order,
  OrderStatus,
  Page,
  PriceOverride,
  ProgressRow,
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

  async createUser(input: Omit<User, "id" | "createdAt">): Promise<User> {
    const email = input.email.trim().toLowerCase();
    if (this.db.users.some((user) => user.email === email)) {
      throw new Error("email-taken");
    }
    const user: User = { ...input, email, id: randomUUID(), createdAt: new Date().toISOString() };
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

  async createOrder(input: Omit<Order, "id" | "createdAt" | "paidAt" | "status" | "providerRef"> & { providerRef?: string }): Promise<Order> {
    const order: Order = {
      ...input,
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
    for (const slug of order.courseSlugs) {
      const exists = this.db.entitlements.some((row) => row.userId === order.userId && row.courseSlug === slug);
      if (!exists) {
        this.db.entitlements.push({
          userId: order.userId,
          courseSlug: slug,
          orderId: order.id,
          grantedAt: order.paidAt,
        });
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

  async hasEntitlement(userId: string, courseSlug: string): Promise<boolean> {
    return this.db.entitlements.some((row) => row.userId === userId && row.courseSlug === courseSlug);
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

  protected afterWrite() {}
}

export class FileStore extends MemoryStore {
  constructor(private readonly filePath: string) {
    super(emptyDb());
    mkdirSync(dirname(filePath), { recursive: true });
    try {
      const parsed = JSON.parse(readFileSync(filePath, "utf8")) as DbShape;
      this.db = { ...emptyDb(), ...parsed };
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

/**
 * Selects the local adapter.
 * ACADEMY_DATABASE_URL is intentionally not opened here. The separate academy
 * database is described by supabase/academy migrations and must not be created
 * or contacted until the owner points a dedicated project at it.
 */
export function assertDatabaseNotUsed() {
  if (process.env.ACADEMY_DB_DRIVER === "postgres") {
    throw new Error(
      "Postgres driver is not connected in this build. Keep ACADEMY_DB_DRIVER unset to use the file store. Do not point the academy at the site database.",
    );
  }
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
  assertDatabaseNotUsed();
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
