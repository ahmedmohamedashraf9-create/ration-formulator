import { Badge, Card, SectionHeading, Td, Th } from './ui.jsx';

// أسئلة تُعرض للطبيب/الخبير — ناتجة عن فجوات فعلية في البيانات، مش توصيات.
const DOCTOR_QUESTIONS = [
  'الجوسيبول الحر: البيانات فيه كنطاق نصي (مثلاً 0.02–0.5%)، ومطبقش كقيد رقمي. إيه الحد الآمن لكل فئة (وخصوصاً العجلات والعجول الصغيرة)؟',
  'هل نضيف حد أدنى لـ peNDF لكل فئة؟ فيه معامل PEF لكل خامة في بياناتك، بس مفيش حد مطلوب.',
  'احتياجات CP و TDN حالياً من جدول الفئة. إمتى ننتقل لحسابها من الوزن ومعدل النمو (NASEM 2021)؟ ومحتاجين وزن الجسم ومعدل النمو كأعمدة في البيانات.',
  'الدهن المحمي مكتوب TDN = 160 (مكافئ طاقة). نستخدمها كده في المعادلة ولا نحوّلها لطاقة صافية؟',
  'السموم الفطرية: نحط حدود رقمية (ppb) للسيلاج والذرة وDDGS؟ وإيه الحد لكل فئة؟',
  'ردة القمح: TDN 70 وNDF 45 وثقة منخفضة — نراجعها من تحليل محلي قبل ما نعتمدها؟',
  'اليوريا: تدخل النسخة الجاية؟ وبأي حد أقصى ومنع مع السيلاج؟',
  'الملح والبريمكس جرعة ثابتة 0.5% من المادة الجافة — تختلف حسب بطاقة المورد أو الفئة؟',
  'حدود الخشن القصوى اتحطت في المحرك (35–85% حسب الفئة). ننقلها لملف الاحتياجات ونضيف حد أدنى للمركزات؟',
  'قشر الصويا مصنف «مركز» رغم NDF 63. نسيبه كده ولا يتحسب ضمن الخشن في نسبة الخشن؟',
  'دريس حجازي مقابل دريس برسيم: الفرق في البيانات كافي، ولا محتاجين تحليل لكل شونة؟',
  'المعادن الصغرى والإجهاد الحراري: نضيفهم كقيود في النسخة الجاية ولا كتنبيهات بس؟',
];

const TRANSPARENCY = [
  ['أساس القيم', 'كل القيم الغذائية (CP، TDN، NDF، النشا، الدهن، Ca، P) على أساس المادة الجافة، والاحتياجات كذلك. مثال: سيلاج ذرة DM 32% وNDF 45% وCP 8.5%.'],
  ['الطاقة TDN', 'الدهن المحمي مكتوب TDN = 160%، وده أكبر من 100% لأنه مكافئ طاقة (دهن عالي التركيز) مش نسبة مئوية عادية. سايبه في المعادلة زي ما في بياناتك.'],
  ['كسب صويا 44%', 'CP في الملف 49% على أساس المادة الجافة = حوالي 44% على الطازج (49 × 0.89)، وده اللي الملاحظة بتقصده.'],
  ['منتجات القطن', 'مجموعها لا يزيد عن 15% من المادة الجافة (قيد رقمي). الجوسيبول الحر يظهر كتنبيه استشاري لأن بياناته نصوص مش أرقام.'],
  ['قشر الصويا', 'مصنف «مركز» في بياناتك زي ما هو، فمش داخل في حساب نسبة الخشن ولا NDF الخشن.'],
  ['الأسعار', 'الأسعار اللي تدخلها إنت هي المستخدمة في التكلفة. زر «أسعار استرشادية» بيحط أرقام تجريبية للتجربة فقط، مش أسعار سوق.'],
  ['الاحتياجات', 'جداول الفئة (CP/TDN/NDF/…). حسابها من الوزن ومعدل النمو (NASEM) لسه مش منفذ.'],
  ['غير مغطى', 'عجول أقل من 150 كجم، الطلايق، أول 3 أسابيع حليب، الإجهاد الحراري، المعادن الصغرى.'],
];

export default function ReferencesView({ sources, engineRules, ingredientCount }) {
  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <SectionHeading title="شفافية الحساب" hint="إيه اللي المحرك بيعمله بالظبط، وإيه اللي لسه مش مغطى" />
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
          hint={`${sources.length} مدخل في sources.json — كلها معروضة زي ما هي، بما فيها غير المستخدم في الحساب`}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse">
            <thead className="bg-[#faf9f5]">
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
          المراجع القديمة (زي S1 لسنة 1993) لتركيب الخامات والمقارنة، ومش لاعتماد الاحتياجات. S17 وS18 (NASEM) مطلوبين
          للنسخة الجاية ولسه ما راجعناش نصهم الكامل.
        </p>
      </Card>

      <Card className="overflow-hidden">
        <SectionHeading title="أسئلة للأطباء والخبراء" hint="قرارات علمية محتاجة رأي طبيب قبل ما تتحول لقواعد في المحرك" />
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
            <thead className="bg-[#faf9f5]">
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
          {ingredientCount} خامة في قاعدة البيانات، وكل الأسماء والأرقام زي ما وصلت بدون تعديل.
        </p>
      </Card>
    </div>
  );
}
