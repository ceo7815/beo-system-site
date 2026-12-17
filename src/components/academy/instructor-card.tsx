export function InstructorCard({ locale = "he" }: { locale?: "he" | "ar" }) {
  const arabic = locale === "ar";
  return (
    <section className="academy-card mt-12">
      <p className="text-sm text-brand-hot">{arabic ? "من يدرّس" : "מי מלמד"}</p>
      <h2 className="mt-2 text-2xl font-semibold">Beo Systems</h2>
      <p className="mt-4 leading-8">{arabic ? "الدورات تكتبها وتحدّثها Beo Systems." : "הקורסים נכתבים ומתוחזקים על ידי Beo Systems."}</p>
    </section>
  );
}
