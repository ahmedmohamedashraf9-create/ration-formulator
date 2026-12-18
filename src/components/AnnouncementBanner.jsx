import { useEffect, useState } from 'react';
import { Info, Megaphone, Tag, TriangleAlert, X } from 'lucide-react';
import { fetchAnnouncement } from '../lib/admin.js';

const DISMISS_KEY = 'alfet_announcement_dismissed';

const TONES = {
  info: { wrap: 'border-agri-line bg-agri-soft text-forest', icon: Info },
  warning: { wrap: 'border-warn-line bg-warn-soft text-warn-ink', icon: TriangleAlert },
  offer: { wrap: 'border-gold-line bg-gold-soft text-gold-deep', icon: Tag },
};

/**
 * شريط إعلان الموقع: يقرأ صف announcement العام فقط، ويُخفى على جهاز الزائر
 * بعد الإغلاق. نص جديد يظهر من جديد.
 */
export default function AnnouncementBanner({ onNavigate }) {
  const [item, setItem] = useState(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchAnnouncement().then((value) => {
      if (!alive || !value) return;
      let dismissed = null;
      try {
        dismissed = window.localStorage.getItem(DISMISS_KEY);
      } catch {
        dismissed = null;
      }
      setItem(value);
      setHidden(dismissed === `${value.type}|${value.text}`);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!item || hidden) return null;
  const tone = TONES[item.type] || TONES.info;
  const Icon = tone.icon;

  const dismiss = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, `${item.type}|${item.text}`);
    } catch {
      /* التخزين قد يكون ممنوعاً */
    }
  };

  return (
    <div className={`no-print border-b ${tone.wrap}`} role="status">
      <div className="mx-auto flex max-w-6xl items-start gap-2.5 px-4 py-2 sm:px-6">
        <Icon size={16} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0 opacity-90" />
        <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed">
          {item.link_tab ? (
            <button
              type="button"
              onClick={() => onNavigate?.(item.link_tab)}
              className="text-start underline decoration-current/30 underline-offset-4 hover:decoration-current"
            >
              {item.text}
            </button>
          ) : (
            item.text
          )}
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="إغلاق الإعلان"
          className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/40"
        >
          <X size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
