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
  passwordHash: string;
  role: Role;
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
export type PaymentProviderId = "test" | "cardcom" | "stripe";

export type Order = {
  id: string;
  userId: string;
  status: OrderStatus;
  provider: PaymentProviderId;
  providerRef: string;
  currency: "ILS";
  subtotalIls: number;
  discountIls: number;
  totalIls: number;
  couponCode: string | null;
  items: OrderItem[];
  courseSlugs: string[];
  eventId: string;
  idempotencyKey: string;
  createdAt: string;
  paidAt: string | null;
};

export type Entitlement = {
  userId: string;
  courseSlug: string;
  orderId: string;
  grantedAt: string;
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
};
