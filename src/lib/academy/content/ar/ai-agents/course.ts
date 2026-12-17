import type { AcademyCourse } from "../../../types";
import { agentModule } from "./modules/agent";
import { toolsModule } from "./modules/tools";
import { flowModule } from "./modules/flow";
import { testsModule } from "./modules/tests";
import { humanModule } from "./modules/human";
import { shipModule } from "./modules/ship";
import { finalProject } from "./final-project";

/**
 * Machine translation of the Hebrew ai-agents course into Saudi-friendly Modern Standard Arabic.
 * Unverified by the owner. Videos stay the Hebrew mp4 files. No Hebrew WebVTT exists in the repo,
 * so captionsUrl stays empty. Download files are generated from these lessons.
 */
export const arAiAgentsCourse = {
  slug: "ai-agents",
  title: "بناء وكلاء الذكاء الاصطناعي",
  subtitle: "وكيل يقرأ رسالة واتساب، يصنّفها، يفتح مهمة واحدة، ويتوقف قبل الإرسال.",
  description:
    "تعلّم الدورة تخطيط وكيل لعمل صغير. يقرأ الوكيل رسالة واحدة، ويقرر إن كانت سؤالاً أو حجزاً أو شكوى أو طلباً خارج النطاق، ويصوغ مسودة حين يُسمح، ويفتح مهمة حين يحتاج إنسان أن يفعل شيئاً. لا أداة إرسال. يبقى مفتاح الوصول في طبقة التشغيل لا في نص التعليمات. الحالة على طول الدورة هي استوديو نورة: تصوير عائلي، وساعات استقبال من الأحد إلى الخميس من التاسعة إلى السادسة، وسعر يظهر في المصدر قدره 450 شيكل لجلسة ساعة.",
  outcomes: [
    "التفريق بين دردشة تعيد نصاً ووكيل يجوز له استدعاء أداة ضيقة",
    "صياغة هدف واحد مع توقف قبل الإرسال إلى العميل",
    "فصل أداة القراءة عن أداة تفتح مهمة",
    "إبقاء المفاتيح وأرقام البطاقة خارج التعليمات والسجل",
    "تحديد حالات وذاكرة لرسالة واحدة",
    "كتابة خمس حالات فحص بما فيها مدخل ناقص وطلب تجاوز القواعد",
    "حزم حزمة يستطيع إنسان اعتمادها أو تعديلها أو رميها",
    "تشغيل ظل من دون كتابة، ثم تجربة على الأسئلة فقط",
  ],
  audience: [
    "أصحاب أعمال يردون على رسائل واتساب ويريدون مسودة، لا إرسالاً تلقائياً",
    "عاملو تشغيل يفتحون مهمة في نظام المهام ويريدون تصنيفاً موحّداً",
    "من يخطط وكيلاً ويريد حداً مكتوباً بين القراءة والقرار والأداة والإنسان",
  ],
  priceIls: 897,
  compareAtIls: null,
  level: "بناء",
  modules: [agentModule, toolsModule, flowModule, testsModule, humanModule, shipModule],
  finalProject,
} satisfies AcademyCourse;
