import { Badge, Card, SectionHeading, Td, Th } from './ui.jsx';

// أسئلة تُعرض للطبيب/الخبير — ناتجة عن فجوات فعلية في البيانات، وليست توصيات.
const DOCTOR_QUESTIONS = [
  'الجوسيبول الحر: البيانات فيه كنطاق نصي (مثلاً 0.02–0.5%)، ولم يُطبَّق كقيد رقمي. ما الحد الآمن لكل فئة (خصوصاً العجلات والعجول الصغيرة)؟',
  'هل نضيف حداً أدنى لـ peNDF لكل فئة؟ يوجد معامل PEF لكل خامة في بياناتك، لكن لا يوجد حد مطلوب.',
  'احتياجات CP و TDN حالياً من جدول الفئة. متى ننتقل إلى حسابها من الوزن ومعدل النمو (NASEM 2021)؟ ونحتاج وزن الجسم ومعدل النمو كأعمدة في البيانات.',
  'الدهن المحمي مكتوب TDN = 160 (مكافئ طاقة). هل نستخدمه كذلك في المعادلة أم نحوّله إلى طاقة صافية؟',
  'السموم الفطرية: هل نضع حدوداً رقمية (ppb) للسيلاج والذرة وDDGS؟ وما الحد لكل فئة؟',
  'ردة القمح: TDN 70 وNDF 45 وثقة منخفضة — هل نراجعها بتحليل محلي قبل اعتمادها؟',
  'اليوريا: هل تدخل النسخة القادمة؟ وبأي حد أقصى، وهل تُمنع مع السيلاج؟',
  'الملح والبريمكس جرعة ثابتة 0.5% من المادة الجافة — هل تختلف حسب بطاقة المورد أو الفئة؟',
  'حدود الخشن القصوى وُضعت في المحرك (35–85% حسب الفئة). هل ننقلها إلى ملف الاحتياجات ونضيف حداً أدنى للمركزات؟',
  'قشر الصويا مصنف «مركز» رغم أن NDF 63. هل نتركه كذلك أم يُحسب ضمن الخشن في نسبة الخشن؟',
  'دريس حجازي مقابل دريس برسيم: هل الفرق في البيانات كافٍ، أم نحتاج تحليلاً لكل مخزن؟',
  'المعادن الصغرى والإجهاد الحراري: هل نضيفها كقيود في النسخة القادمة أم كتنبيهات فقط؟',
];

const TRANSPARENCY = [
  ['أساس القيم', 'كل القيم الغذائية (CP، TDN، NDF، النشا، الدهن، Ca، P) على أساس المادة الجافة، والاحتياجات كذلك. مثال: سيلاج ذرة DM 32% وNDF 45% وCP 8.5%.'],
  ['الطاقة TDN', 'الدهن المحمي مكتوب TDN = 160%، وهذا أكبر من 100% لأنه مكافئ طاقة (دهن عالي التركيز) وليس نسبة مئوية عادية. أُبقي عليه في المعادلة كما في بياناتك.'],
  ['كسب صويا 44%', 'CP في الملف 49% على أساس المادة الجافة = حوالي 44% على الطازج (49 × 0.89)، وهذا ما تعنيه الملاحظة.'],
  ['منتجات القطن', 'مجموعها لا يزيد عن 15% من المادة الجافة (قيد رقمي). الجوسيبول الحر يظهر كتنبيه استشاري لأن بياناته نصوص وليست أرقاماً.'],
  ['قشر الصويا', 'مصنف «مركز» في بياناتك كما هو، فلا يدخل في حساب نسبة الخشن ولا NDF الخشن.'],
  ['الأسعار', 'الأسعار التي تدخلها أنت هي المستخدمة في التكلفة. زر «أسعار استرشادية» يضع أرقاماً تجريبية للتجربة فقط، وليست أسعار سوق.'],
  ['الاحتياجات', 'جداول الفئة (CP/TDN/NDF/…). حسابها من الوزن ومعدل النمو (NASEM) غير منفذ بعد.'],
  ['غير مغطى', 'عجول أقل من 150 كجم، الطلايق، أول 3 أسابيع حليب، الإجهاد الحراري، المعادن الصغرى.'],
];

export default function ReferencesView({ sources, engineRules, ingredientCount }) {
  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <SectionHeading title="شفافية الحساب" hint="ما الذي يفعله المحرك بالضبط، وما الذي لم يُغطَّ بعد" />
        <dl className="divide-y divide-line-soft">
          {TRANSPARENCY.map(([term, text]) => (
            <div key={term} className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[150px_1fr] sm:gap-3 sm:px-5">
              <dt className="text-[12.5px] font-bold text-ink">{term}</dt>
              <dd className="text-[12.5px] leading-relaxed text-ink-soft">{text}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="overflow-hidden">
        <SectionHeading
          title="المراجع"
          hint={`${sources.length} مدخل في sources.json — كلها معروضة كما هي، بما فيها غير المستخدم في الحساب`}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse">
            <thead className="bg-paper">
              <tr>
                <Th className="w-16">الكود</Th>
                <Th>المرجع</Th>
                <Th className="text-center">الرابط</Th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.code} className="border-t border-line-soft">
                  <Td>
                    <Badge>{s.code}</Badge>
                  </Td>
                  <Td className="leading-relaxed">
                    {s.title}
                    {s.note ? <span className="mt-0.5 block text-[10.5px] leading-relaxed text-ink-soft">{s.note}</span> : null}
                  </Td>
                  <Td className="text-center">
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noreferrer noopener" className="text-[12px] font-semibold text-brand underline">
                        فتح
                      </a>
                    ) : (
                      <span className="text-[11px] text-ink-soft">—</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line-soft px-4 py-3 text-[11.5px] leading-relaxed text-ink-soft">
          المراجع القديمة (مثل S1 لسنة 1993) لتركيب الخامات والمقارنة، وليست لاعتماد الاحتياجات. S17 وS18 (NASEM) مطلوبان
          للنسخة القادمة، ولم نراجع نصهما الكامل بعد.
        </p>
      </Card>

      <Card className="overflow-hidden">
        <SectionHeading title="أسئلة للأطباء والخبراء" hint="قرارات علمية تحتاج رأي طبيب قبل تحويلها إلى قواعد في المحرك" />
        <ol className="list-decimal space-y-2 px-8 py-4 text-[12.5px] leading-relaxed text-ink sm:px-10">
          {DOCTOR_QUESTIONS.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ol>
      </Card>

      <Card className="overflow-hidden">
        <SectionHeading title="قواعد المحرك" hint={`${engineRules.length} قاعدة من engine_rules.json — كلها مطبقة`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse">
            <thead className="bg-paper">
              <tr>
                <Th className="w-40">القاعدة</Th>
                <Th>التفصيل</Th>
              </tr>
            </thead>
            <tbody>
              {engineRules.map((r, idx) => (
                <tr key={`${r.rule}-${idx}`} className="border-t border-line-soft">
                  <Td className="font-semibold">{r.rule}</Td>
                  <Td className="leading-relaxed text-ink-soft">{r.detail}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line-soft px-4 py-3 text-[11.5px] text-ink-soft">
          {ingredientCount} خامة في قاعدة البيانات، وكل الأسماء والأرقام كما وردت دون تعديل.
        </p>
      </Card>
    </div>
  );
}
