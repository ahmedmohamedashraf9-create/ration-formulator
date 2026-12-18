import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

/**
 * خريطة نطاقات فقط: دوائر نصف قطرها 5 كم حول إحداثيات مقرَّبة، بدون أي دبوس دقيق.
 * تُحمَّل عند الطلب فقط (lazy) حتى لا تثقل التطبيق ولا تعمل بدون إنترنت.
 */
const EGYPT_CENTER = [26.8, 30.0];

export default function RadarMap({ zones }) {
  const holder = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    const node = holder.current;
    if (!node || !zones?.length) return undefined;

    const map = L.map(node, { scrollWheelZoom: false, zoomControl: true });
    mapRef.current = map;
    map.setView(EGYPT_CENTER, 6);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 12,
      minZoom: 5,
      attribution: '&copy; مساهمو OpenStreetMap',
    }).addTo(map);

    const layers = [];
    for (const z of zones) {
      const lat = Number(z.lat);
      const lng = Number(z.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const circle = L.circle([lat, lng], {
        radius: (Number(z.radiusKm) || 5) * 1000,
        color: '#153c2b',
        weight: 1.5,
        fillColor: '#d8a64b',
        fillOpacity: 0.22,
      }).addTo(map);
      circle.bindPopup(
        `<div dir="rtl" style="font-family:inherit;font-size:12px;line-height:1.6"><strong>${z.label}</strong><br/>${z.detail}</div>`,
      );
      layers.push(circle);
    }

    // القياس يتم بعد أن تأخذ الخريطة حجمها في الصفحة، وإلا فشل fitBounds.
    let frame = 0;
    const fit = () => {
      if (!mapRef.current) return;
      try {
        map.invalidateSize();
        if (layers.length === 1) {
          map.setView(layers[0].getLatLng(), 9);
        } else if (layers.length > 1) {
          map.fitBounds(L.featureGroup(layers).getBounds().pad(0.25), { maxZoom: 9 });
        }
      } catch {
        /* لو تعذّر ضبط الحدود نُبقي عرض مصر الافتراضي */
      }
    };
    frame = requestAnimationFrame(() => {
      fit();
      setTimeout(fit, 250);
    });

    return () => {
      cancelAnimationFrame(frame);
      map.remove();
      mapRef.current = null;
    };
  }, [zones]);

  return <div ref={holder} dir="ltr" className="h-[320px] w-full overflow-hidden rounded-ctl ring-1 ring-line" />;
}
