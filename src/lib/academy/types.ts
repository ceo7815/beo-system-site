export type Block =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "steps"; items: string[] }
  | { type: "example"; title: string; body: string }
  | { type: "prompt"; title: string; body: string };

export type LessonContent = {
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  /** Free preview on the sales page. Only the first two lessons of a course. */
  preview: boolean;
  /** Empty until a real video file is produced and plugged in. */
  videoUrl: string;
  /** Hebrew WebVTT URL. Empty until a real video exists. */
  captionsUrl: string;
  /** Narration for a future production. Never rendered as a video. */
  narrationScript: string;
  blocks: Block[];
  exercise: { title: string; brief: string; deliverable: string };
  checklist: string[];
  templateTitle: string;
  templateBody: string;
};

export type QuizQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
};

export type ModuleContent = {
  slug: string;
  title: string;
  summary: string;
  lessons: LessonContent[];
  quiz: { title: string; questions: QuizQuestion[] };
};

export type RubricRow = {
  criterion: string;
  weight: number;
  excellent: string;
  pass: string;
};

export type AcademyCourse = {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  outcomes: string[];
  audience: string[];
  priceIls: number;
  compareAtIls: number | null;
  level: string;
  /** WebP cover. Empty until a URL is set in the course or in ACADEMY_COVER_URLS. */
  coverUrl?: string;
  modules: ModuleContent[];
  finalProject: {
    title: string;
    brief: string;
    steps: string[];
    rubric: RubricRow[];
  };
};

export type Role = "student" | "admin";

export type User = {
  id: string;
  email: string;
  name: string;
  phone: string;
  passwordHash: string;
  role: Role;
  /** Rotated when a one-time sign-in link is used. */
  loginNonce: string;
  /** Rotated when a one-time set-password link is used. */
  passwordNonce: string;
  createdAt: string;
};

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
};

export type Coupon = {
  id: string;
  code: string;
  kind: "percent" | "fixed";
  amount: number;
  expiresAt: string | null;
  maxUses: number | null;
  uses: number;
  courseSlugs: string[] | null;
  active: boolean;
};

export type Bundle = {
  id: string;
  slug: string;
  title: string;
  description: string;
  courseSlugs: string[];
  priceIls: number;
  active: boolean;
};

export type OrderItem = {
  kind: "course" | "bundle";
  slug: string;
  title: string;
  unitIls: number;
};

export type OrderStatus = "pending" | "paid" | "failed" | "canceled";
export type PaymentProviderId = "test" | "cardcom" | "stripe" | "ziina";

export type Order = {
  id: string;
  userId: string;
  status: OrderStatus;
  provider: PaymentProviderId;
  providerRef: string;
  currency: "ILS" | "AED";
  locale: "he" | "ar";
  /** Whole dirhams when locale is ar. Null on Hebrew orders. */
  totalAed: number | null;
  subtotalIls: number;
  discountIls: number;
  totalIls: number;
  couponCode: string | null;
  items: OrderItem[];
  courseSlugs: string[];
  eventId: string;
  idempotencyKey: string;
  installments: number;
  installmentIls: number;
  firstInstallmentIls: number;
  termsAcceptedAt: string | null;
  termsVersion: string | null;
  marketingOptIn: boolean;
  invoiceUrl: string | null;
  invoiceProvider: string | null;
  metaConsent: boolean;
  chargeFils: number | null;
  chargeCurrency: "AED" | null;
  phone: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  utmTerm: string;
  fbclid: string;
  fbp: string;
  fbc: string;
  createdAt: string;
  paidAt: string | null;
};

export type Entitlement = {
  userId: string;
  courseSlug: string;
  orderId: string;
  grantedAt: string;
  /** ISO time when access ends. Missing rows use grantedAt plus 12 months. */
  expiresAt?: string;
};

export type Cancellation = {
  id: string;
  userId: string;
  orderId: string;
  requestedAt: string;
  status: "accepted" | "recorded";
  refundBy: string | null;
  note: string;
};

export type ProgressRow = {
  userId: string;
  courseSlug: string;
  lessonSlug: string;
  completed: boolean;
  updatedAt: string;
};

export type QuizAttempt = {
  id: string;
  userId: string;
  courseSlug: string;
  moduleSlug: string;
  score: number;
  total: number;
  answers: number[];
  createdAt: string;
};

export type ExerciseNote = {
  id: string;
  userId: string;
  courseSlug: string;
  lessonSlug: string;
  text: string;
  updatedAt: string;
};

export type PriceOverride = {
  courseSlug: string;
  priceIls: number;
  compareAtIls: number | null;
  maxInstallments?: number | null;
};

export type AcademySettings = {
  guaranteeText: string;
  instructorName: string;
  instructorRole: string;
  instructorPhoto: string;
  instructorBio: string;
  /** True while the name, photo and bio are still a placeholder, not a real person. */
  instructorIsPlaceholder: boolean;
};

export type ConsentRecord = {
  id: string;
  email: string;
  userId: string | null;
  kind: "terms" | "marketing";
  accepted: boolean;
  createdAt: string;
  source: string;
};

export type PreviewLead = {
  id: string;
  email: string;
  courseSlug: string;
  createdAt: string;
};

export type LessonNote = {
  id: string;
  userId: string;
  courseSlug: string;
  lessonSlug: string;
  text: string;
  updatedAt: string;
};

export type ProjectSubmission = {
  id: string;
  userId: string;
  courseSlug: string;
  text: string;
  link: string;
  updatedAt: string;
};

export type Certificate = {
  id: string;
  verificationId: string;
  userId: string;
  studentName: string;
  courseSlug: string;
  courseTitle: string;
  issuedAt: string;
};

export type OnboardingMail = {
  id: string;
  userId: string;
  email: string;
  name: string;
  kind: "welcome" | "day2" | "day5";
  scheduledFor: string;
  sentAt: string | null;
  skipped: boolean;
};

export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type Quote = {
  items: OrderItem[];
  courseSlugs: string[];
  subtotalIls: number;
  discountIls: number;
  totalIls: number;
  couponCode: string | null;
  couponError: string | null;
  maxInstallments: number;
};
