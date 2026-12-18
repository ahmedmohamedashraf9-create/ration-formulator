import { useCallback, useEffect, useState } from 'react';
import { BookmarkCheck, FolderHeart, Pencil, Trash2, TriangleAlert, Loader2, FolderOpen } from 'lucide-react';
import { Badge, Button, Card, Notice } from './ui.jsx';
import { useAuth } from '../lib/auth.jsx';
import { listRations, getRation, renameRation, deleteRation, RationsUnavailable, SAVED_LIMIT } from '../lib/savedRations.js';
import { n2 } from '../lib/format.js';

const dateAr = (iso) => {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return String(iso).slice(0, 10);
  }
};

export default function SavedRationsView({ onOpen, onLogin, reloadKey = 0 }) {
  const { user, ready } = useAuth();
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('loading'); // loading | ready | unavailable | error
  const [busyId, setBusyId] = useState(null);
  const [editing, setEditing] = useState(null); // { id, name }
  const [confirmId, setConfirmId] = useState(null);
  const [notice, setNotice] = useState(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setRows([]);
      setState('ready');
      return;
    }
    setState('loading');
    try {
      const data = await listRations();
      setRows(data);
      setState('ready');
    } catch (err) {
      setState(err instanceof RationsUnavailable ? 'unavailable' : 'error');
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh, reloadKey]);

  const open = async (id) => {
    setBusyId(id);
    setNotice(null);
    try {
      const full = await getRation(id);
      if (full && onOpen) onOpen(full);
    } catch (err) {
      setNotice(err instanceof RationsUnavailable ? 'ميزة حفظ الخلطات قيد التفعيل حالياً.' : 'تعذّر فتح الخلطة، حاول مرة أخرى.');
    } finally {
      setBusyId(null);
    }
  };

  const doRename = async () => {
    const name = (editing?.name || '').trim();
    if (name.length < 1) {
      setNotice('اكتب اسماً للخلطة أولاً.');
      return;
    }
    if (name.length > 80) {
      setNotice('الاسم طويل — الحد 80 حرفاً.');
      return;
    }
    setBusyId(editing.id);
    setNotice(null);
    try {
      await renameRation(editing.id, name);
      setEditing(null);
      await refresh();
    } catch (err) {
      setNotice(err instanceof RationsUnavailable ? 'ميزة حفظ الخلطات قيد التفعيل حالياً.' : 'تعذّرت إعادة التسمية، حاول مرة أخرى.');
    } finally {
      setBusyId(null);
    }
  };

  const doDelete = async (id) => {
    setBusyId(id);
    setNotice(null);
    try {
      await deleteRation(id);
      setConfirmId(null);
      await refresh();
    } catch (err) {
      setNotice(err instanceof RationsUnavailable ? 'ميزة حفظ الخلطات قيد التفعيل حالياً.' : 'تعذّر الحذف، حاول مرة أخرى.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="animate-rise space-y-4">
      <div>
        <h1 className="font-display text-[26px] font-extrabold leading-tight text-forest sm:text-[30px]">خلطاتي المحفوظة</h1>
        <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft">
          احفظ أي خلطة بكل أسعارها وخاماتها، وارجع إليها أو عدّلها في أي وقت. الحد الأقصى {SAVED_LIMIT} خلطة لكل حساب.
        </p>
      </div>

      {notice ? <Notice tone="warn">{notice}</Notice> : null}

      {!ready ? null : !user ? (
        <Card className="p-6 text-center">
          <FolderHeart size={34} strokeWidth={1.6} className="mx-auto text-agri" aria-hidden="true" />
          <p className="mt-3 font-display text-[16px] font-extrabold text-forest">سجّل الدخول لحفظ خلطاتك</p>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-ink-soft">
            الحفظ مربوط بالحساب حتى تبقى خلطاتك معك على أي جهاز. يمكنك استخدام الحاسبة والاستشارات بدون تسجيل.
          </p>
          <Button className="mt-3" onClick={onLogin}>
            تسجيل الدخول
          </Button>
        </Card>
      ) : state === 'unavailable' ? (
        <Notice tone="brand" icon={TriangleAlert} title="ميزة حفظ الخلطات قيد التفعيل حالياً">
          الجدول المخصص للحفظ لم يُنشأ بعد على الخادم. كل ما تحتاجه تنفيذ ملف SQL الخاص بالميزة مرة واحدة، وستعمل الحفظ
          والفتح مباشرة بعدها.
        </Notice>
      ) : state === 'error' ? (
        <Notice tone="warn">تعذّر تحميل الخلطات الآن. أعد المحاولة بعد قليل.</Notice>
      ) : state === 'loading' ? (
        <p className="flex items-center gap-2 text-[13px] text-ink-soft">
          <Loader2 size={15} className="animate-spin" aria-hidden="true" /> جارٍ تحميل خلطاتك…
        </p>
      ) : rows.length === 0 ? (
        <Card className="p-6 text-center">
          <BookmarkCheck size={34} strokeWidth={1.6} className="mx-auto text-agri" aria-hidden="true" />
          <p className="mt-3 font-display text-[16px] font-extrabold text-forest">لا توجد خلطات محفوظة بعد</p>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-ink-soft">
            احسب أي خلطة من الحاسبة، ثم اضغط «حفظ الخلطة» في شاشة النتائج، وستظهر هنا مع تكلفتها وتاريخ آخر تحديث.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => {
            const s = row.summary || {};
            const editingThis = editing?.id === row.id;
            const confirming = confirmId === row.id;
            return (
              <Card key={row.id} className="flex flex-col p-4">
                {editingThis ? (
                  <div>
                    <input
                      type="text"
                      value={editing.name}
                      maxLength={80}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      className="input h-10 w-full text-[13.5px]"
                      aria-label="اسم الخلطة"
                    />
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" onClick={doRename} disabled={busyId === row.id}>
                        حفظ الاسم
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => setEditing(null)}>
                        إلغاء
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="font-display text-[15px] font-extrabold leading-snug text-forest">{row.name}</p>
                )}

                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge tone="gold">{row.category_id}</Badge>
                  {row.governorate ? <Badge tone="neutral">{row.governorate}</Badge> : null}
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-line-soft pt-2.5 text-[12px]">
                  <p className="text-ink-soft">
                    التكلفة اليومية
                    <span className="mt-0.5 block num text-[14px] font-bold text-ink">
                      {Number.isFinite(Number(s.cost_per_head_day)) ? `${n2(s.cost_per_head_day)} ج.م` : '—'}
                    </span>
                  </p>
                  <p className="text-ink-soft">
                    الوفر اليومي
                    <span className="mt-0.5 block num text-[14px] font-bold text-agri">
                      {Number.isFinite(Number(s.saving_per_day)) ? `${n2(s.saving_per_day)} ج.م` : '—'}
                    </span>
                  </p>
                </div>

                <p className="mt-2 text-[11px] text-ink-soft">آخر تحديث: {dateAr(row.updated_at)}</p>

                {confirming ? (
                  <div className="mt-2.5 rounded-ctl border border-err-line bg-err-soft px-3 py-2">
                    <p className="text-[12px] font-semibold text-err">حذف الخلطة نهائياً؟ لا يمكن التراجع.</p>
                    <div className="mt-2 flex gap-2">
                      <Button variant="danger" size="sm" onClick={() => doDelete(row.id)} disabled={busyId === row.id}>
                        نعم، احذف
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => setConfirmId(null)}>
                        إلغاء
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-line-soft pt-2.5">
                    <Button size="sm" variant="soft" icon={FolderOpen} onClick={() => open(row.id)} disabled={busyId === row.id}>
                      فتح وتعديل
                    </Button>
                    <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing({ id: row.id, name: row.name })}>
                      إعادة تسمية
                    </Button>
                    <Button size="sm" variant="secondary" icon={Trash2} onClick={() => setConfirmId(row.id)}>
                      حذف
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
