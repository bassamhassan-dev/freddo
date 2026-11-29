import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/auth.js';
import { useNotificationStore } from '@/store/notifications.js';
import { getAccessToken } from '@/api/client.js';
import { getChatSocket } from '@/api/chatSocket.js';
import { playAlert, setSoundEnabled, soundEnabled, unlockSound } from '@/lib/beep.js';
import { disablePush, enablePush, pushState } from '@/lib/push.js';
import { t } from '@/i18n/index.js';

// Sprint 42: the bell. It is the visible end of the notification pipeline:
//   record (server) -> socket (if a tab is open) -> bell + tab title
//                    -> email + phone push (if configured)
//
// Deliberately silent by default: the tab title and the badge are the
// alert, and sound is a switch the admin turns on with a tap (browsers
// only allow audio after a gesture anyway). Nothing here can fail loudly:
// a blocked socket, a denied audio context or a refused push permission
// only means one channel is off.

const BASE_TITLE = 'Freddo Cafe';
const SECTION_OF = {
  order_new: 'orders',
  order_cancelled: 'orders',
  order_status: 'orders',
  reservation_new: 'reservations',
  reservation_cancelled: 'reservations',
  reservation_status: 'reservations',
  contact_new: 'messages',
  chat_new: 'messages',
  chat_reply: 'messages',
};

function whenText(value, lang) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const locale = lang === 'ar' ? 'ar-EG' : 'en-EG';
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

export default function NotificationBell({ lang }) {
  const { user, status } = useAuthStore();
  const { items, unread, load, receive, markAllRead, reset } = useNotificationStore();
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(() => soundEnabled());
  const [push, setPush] = useState('unknown');
  const [pushBusy, setPushBusy] = useState(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  // The panel is portalled to <body>: the header uses backdrop-blur, which
  // traps a fixed child inside its own box (the Sprint 40 lesson), and an
  // absolutely positioned panel overflowed the screen on a phone.
  const [panelPos, setPanelPos] = useState({ top: 0, left: 8, width: 320 });

  const authed = status === 'authed' && Boolean(user);
  const isAdmin = user?.role === 'admin';

  // Socket + server-backed counts. The load on mount and on every
  // 'connect' is what covers the gap Socket.IO cannot: events that
  // happened while this tab was closed or offline are already records on
  // the server, so the count comes back right on reconnect.
  useEffect(() => {
    if (!authed) {
      reset();
      return undefined;
    }
    const token = getAccessToken();
    if (!token) return undefined;
    load();
    const socket = getChatSocket(token);
    const onNew = (payload) => {
      const notification = payload?.notification || payload;
      if (!notification?.id) return;
      receive(notification);
      if (soundRef.current) playAlert();
    };
    const onConnect = () => load();
    socket.on('notification:new', onNew);
    socket.on('connect', onConnect);
    return () => {
      socket.off('notification:new', onNew);
      socket.off('connect', onConnect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, user?.id]);

  // Unread count in the tab title: the one alert that works with no sound
  // and no permission at all.
  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) ${BASE_TITLE}` : BASE_TITLE;
  }, [unread]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      const inside = boxRef.current?.contains(event.target) || panelRef.current?.contains(event.target);
      if (!inside) setOpen(false);
    };
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
    };
  }, [open]);

  // Only an admin can subscribe a device (customers get email instead), so
  // the browser is only asked about push for an admin.
  useEffect(() => {
    if (!authed || !isAdmin) return;
    pushState().then(setPush).catch(() => setPush('unsupported'));
  }, [authed, isAdmin]);

  const openBell = () => {
    const next = !open;
    if (next && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 16);
      const left = Math.min(Math.max(8, rect.right - width), Math.max(8, window.innerWidth - width - 8));
      setPanelPos({ top: rect.bottom + 8, left, width });
    }
    setOpen(next);
    if (next) markAllRead();
  };

  const toggleSound = () => {
    const next = !sound;
    if (next) {
      unlockSound();
      setSoundEnabled(true);
      setSound(true);
      playAlert(); // audible confirmation that the switch worked
      return;
    }
    setSoundEnabled(false);
    setSound(false);
  };

  const togglePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      setPush(push === 'on' ? await disablePush() : await enablePush());
    } catch {
      setPush(await pushState().catch(() => 'unsupported'));
    } finally {
      setPushBusy(false);
    }
  };

  if (!authed) return null;

  const pushLabel = {
    on: t(lang, 'notif.push.disable'),
    off: t(lang, 'notif.push.enable'),
    blocked: t(lang, 'notif.push.blocked'),
    unsupported: t(lang, 'notif.push.unsupported'),
    'ios-install': t(lang, 'notif.push.ios'),
    unconfigured: t(lang, 'notif.push.unconfigured'),
    unknown: t(lang, 'notif.push.checking'),
  }[push] || t(lang, 'notif.push.enable');
  const pushActionable = push === 'on' || push === 'off';

  return (
    <div className="relative" ref={boxRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={openBell}
        aria-label={unread > 0 ? `${t(lang, 'notif.title')} (${unread})` : t(lang, 'notif.title')}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-md text-[#f6e7cf] transition hover:bg-white/10"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          style={{ position: 'fixed', top: panelPos.top, left: panelPos.left, width: panelPos.width }}
          className="z-[60] overflow-hidden rounded-xl border border-amber-900/50 bg-[#120d08] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-amber-900/40 px-3 py-2">
            <span className="text-sm font-bold text-[#f6e7cf]">{t(lang, 'notif.title')}</span>
            <button type="button" onClick={toggleSound} className="text-[11px] font-bold text-[#ffb21a]">
              {sound ? t(lang, 'notif.soundOn') : t(lang, 'notif.soundOff')}
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-[#a89880]">{t(lang, 'notif.empty')}</p>
            )}
            {items.slice(0, 8).map((item) => (
              <Link
                key={item.id}
                to={item.link || '/account'}
                onClick={() => setOpen(false)}
                className="block border-b border-amber-900/20 px-3 py-2 transition hover:bg-[#241a10]"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-sm font-bold text-[#f6e7cf]">{item.title?.[lang] || item.title?.ar}</span>
                  <span className="shrink-0 text-[10px] text-[#a89880]">{whenText(item.createdAt, lang)}</span>
                </span>
                <span className="mt-0.5 block text-xs text-[#cbb894]">{item.body?.[lang] || item.body?.ar}</span>
                <span className="mt-1 block text-[10px] text-[#8a785e]">
                  {t(lang, `notif.section.${SECTION_OF[item.type] || 'orders'}`)}
                </span>
              </Link>
            ))}
          </div>

          {isAdmin && (
            <div className="border-t border-amber-900/40 px-3 py-2">
              <button
                type="button"
                onClick={togglePush}
                disabled={!pushActionable || pushBusy}
                className={`w-full rounded-md px-2 py-1.5 text-[11px] font-bold ${
                  pushActionable
                    ? 'bg-[#ffb21a] text-black'
                    : 'bg-transparent text-[#a89880]'
                }`}
              >
                {pushBusy ? t(lang, 'notif.push.busy') : pushLabel}
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
