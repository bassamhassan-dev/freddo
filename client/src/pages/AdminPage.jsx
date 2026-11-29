import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiAdminOrders, apiSetOrderStatus, apiAdminMenu, apiSetAvailability, apiSetDrinkFlag, apiAdminCategories, apiDeleteMenuItem } from '@/api/admin.js';
import AdminAccounts from '@/components/AdminAccounts.jsx';
import AdminReviews from '@/components/AdminReviews.jsx';
import AdminCoupons from '@/components/AdminCoupons.jsx';
import AdminReservations from '@/components/AdminReservations.jsx';
import AdminContact from '@/components/AdminContact.jsx';
import { formatPrice } from '@/components/MenuItemCard.jsx';
import { t } from '@/i18n/index.js';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import AdminBanners from '@/components/AdminBanners.jsx';
import AdminCategories from '@/components/AdminCategories.jsx';
import AdminMenuForm from '@/components/AdminMenuForm.jsx';
import AdminMenuImage from '@/components/AdminMenuImage.jsx';
import AdminRecipeEditor from '@/components/AdminRecipeEditor.jsx';
import AdminAnalytics from '@/components/AdminAnalytics.jsx';
import AdminContent from '@/components/AdminContent.jsx';
import AdminChat from '@/components/AdminChat.jsx';
import { adminListChats } from '@/api/chat.js';
import { useNotificationStore } from '@/store/notifications.js';

// What each status can move to. Display-only: the server validates every
// transition again through the one shared machine (order.service).
const NEXT = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};
const STATUS_FILTERS = ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];

// Sprint 42: the tabs a notification can deep-link into ('/admin?tab=...'),
// so a push on the phone lands on the board it is about instead of the top
// of the page.
const TABS = ['orders', 'menu', 'accounts', 'reviews', 'coupons', 'reservations', 'messages', 'banners', 'analytics', 'chat', 'content'];

export default function AdminPage({ lang }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [tab, setTab] = useState(() => (TABS.includes(tabParam) ? tabParam : 'orders')); // orders | menu
  const [statusFilter, setStatusFilter] = useState('pending');
  const [orders, setOrders] = useState(null);
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState(null);
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState(null); // null | 'new' | item

  const loadOrders = useCallback(() => {
    setOrders(null);
    apiAdminOrders(statusFilter)
      .then((data) => setOrders(data.orders))
      .catch(() => setError(true));
  }, [statusFilter]);

  // Sprint 42: a deep link (bell or phone push) can move the tab from the
  // outside; the URL stays the source of truth for which tab is open.
  useEffect(() => {
    if (tabParam && TABS.includes(tabParam) && tabParam !== tab) setTab(tabParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabParam]);

  // ...and a live notification refreshes the board that is already open,
  // so "a new order arrived" never means "switch tabs to see it".
  const revision = useNotificationStore((s) => s.revision);
  // Sprint 43: how many chat messages are waiting, shown on the chat tab so an
  // admin sitting on the orders board still sees the queue. Same numbers the
  // chat tab itself shows; refreshed on every live event and every 30s (the
  // chat list is the source of truth, not a separate counter).
  const [chatUnread, setChatUnread] = useState(0);
  const lastType = useNotificationStore((s) => s.lastType);
  useEffect(() => {
    if (!revision || !lastType) return;
    if (tab === 'orders' && (lastType === 'order_new' || lastType === 'order_cancelled')) loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision]);

  useEffect(() => {
    let alive = true;
    const load = () =>
      adminListChats()
        .then(({ data }) => {
          if (!alive) return;
          setChatUnread((data.conversations || []).reduce((n, c) => n + (c.unreadForAdmin || 0), 0));
        })
        .catch(() => {});
    load();
    const interval = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, tab]);

  const selectTab = (next) => {
    setTab(next);
    setSearchParams(next === 'orders' ? {} : { tab: next }, { replace: true });
  };

  const loadMenu = useCallback(() => {
    apiAdminMenu()
      .then((data) => setMenu(data.items))
      .catch(() => setError(true));
  }, []);

  const loadCats = useCallback(() => {
    apiAdminCategories().then((d) => setCats(d.categories)).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'menu') loadCats();
    if (tab === 'orders') loadOrders();
    else if (tab === 'menu') loadMenu();
  }, [tab, loadOrders, loadMenu]);

  const move = async (id, to) => {
    await apiSetOrderStatus(id, to);
    loadOrders();
  };

  const toggleDrink = async (id, isDrink) => {
    await apiSetDrinkFlag(id, isDrink);
    await loadMenu();
  };
  const removeItem = async (item) => {
    if (!window.confirm(t(lang, 'admin.menu.confirmDelete'))) return;
    await apiDeleteMenuItem(item._id);
    loadMenu();
    loadCats();
  };
  const toggle = async (id, isAvailable) => {
    await apiSetAvailability(id, isAvailable);
    loadMenu();
  };

  return (
    <section className="mx-auto w-full max-w-3xl px-3 pb-16 sm:px-5">
      <h2 className="mb-5 text-center text-2xl font-black text-primary [text-shadow:0_0_14px_rgba(255,150,20,.6)] sm:mb-6 sm:text-3xl">
        {t(lang, 'adminWorkspace')}
      </h2>

      <div className="mb-5 flex flex-wrap justify-center gap-2 sm:mb-6">
        <Button size="sm" variant={tab === 'orders' ? 'default' : 'ghost'} onClick={() => selectTab('orders')}>
          {t(lang, 'adminOrdersTab')}
        </Button>
        <Button size="sm" variant={tab === 'menu' ? 'default' : 'ghost'} onClick={() => selectTab('menu')}>
          {t(lang, 'adminMenuTab')}
        </Button>
        <Button size="sm" variant={tab === 'accounts' ? 'default' : 'ghost'} onClick={() => selectTab('accounts')}>
          {t(lang, 'adminAccountsTab')}
        </Button>
        <Button size="sm" variant={tab === 'reviews' ? 'default' : 'ghost'} onClick={() => selectTab('reviews')}>
          {t(lang, 'adminReviewsTab')}
        </Button>
        <Button size="sm" variant={tab === 'coupons' ? 'default' : 'ghost'} onClick={() => selectTab('coupons')}>
          {t(lang, 'adminCouponsTab')}
        </Button>
        <Button size="sm" variant={tab === 'reservations' ? 'default' : 'ghost'} onClick={() => selectTab('reservations')}>
          {t(lang, 'adminReservationsTab')}
        </Button>
        <Button size="sm" variant={tab === 'messages' ? 'default' : 'ghost'} onClick={() => selectTab('messages')}>
          {t(lang, 'adminMessagesTab')}
        </Button>
        <Button size="sm" variant={tab === 'banners' ? 'default' : 'ghost'} onClick={() => selectTab('banners')}>
          {t(lang, 'adminBannersTab')}
        </Button>
        <Button size="sm" variant={tab === 'analytics' ? 'default' : 'ghost'} onClick={() => selectTab('analytics')}>
          {t(lang, 'adminAnalyticsTab')}
        </Button>
        <Button size="sm" variant={tab === 'chat' ? 'default' : 'ghost'} onClick={() => selectTab('chat')}>
          {t(lang, 'admin.tabs.chat')}
          {chatUnread > 0 && (
            <span className="ms-1.5 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
              {chatUnread > 9 ? '9+' : chatUnread}
            </span>
          )}
        </Button>
        <Button size="sm" variant={tab === 'content' ? 'default' : 'ghost'} onClick={() => selectTab('content')}>
          {t(lang, 'adminContentTab')}
        </Button>
      </div>

      {tab === 'accounts' && <AdminAccounts lang={lang} />}
      {tab === 'reviews' && <AdminReviews lang={lang} />}
      {tab === 'coupons' && <AdminCoupons lang={lang} />}
      {tab === 'reservations' && <AdminReservations lang={lang} reloadKey={revision} />}
      {tab === 'messages' && <AdminContact lang={lang} reloadKey={revision} />}
      {tab === 'chat' && <AdminChat lang={lang} />}
      {tab === 'banners' && <AdminBanners lang={lang} />}
      {tab === 'analytics' && <AdminAnalytics lang={lang} />}
      {tab === 'content' && <AdminContent lang={lang} />}
      {tab !== 'accounts' && tab !== 'reviews' && tab !== 'coupons' && tab !== 'reservations' && tab !== 'messages' && error && <p className="text-center text-secondary">{t(lang, 'orderError')}</p>}

      {tab === 'orders' && (
        <>
          <div className="mb-4 flex flex-wrap justify-center gap-2">
            {STATUS_FILTERS.map((s) => (
              <Button key={s} size="sm" variant={statusFilter === s ? 'default' : 'ghost'} onClick={() => setStatusFilter(s)}>
                {t(lang, `status_${s}`)}
              </Button>
            ))}
          </div>
          {!orders && <Skeleton className="h-48 w-full rounded-2xl" />}
          {orders && orders.length === 0 && <p className="text-center text-secondary">{t(lang, 'adminNoOrders')}</p>}
          <div className="flex flex-col gap-3">
            {(orders || []).map((order) => (
              <div key={order._id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-foreground" dir="ltr">{order.orderNumber}</span>
                    <span className="ms-2 text-xs text-muted-foreground">
                      {new Date(order.createdAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-EG')}
                    </span>
                  </div>
                  <Badge>{t(lang, `status_${order.status}`)}</Badge>
                </div>
                <p className="mt-1 text-sm text-secondary">
                  {order.customer.name} · <span dir="ltr">{order.customer.phone}</span>
                  {' · '}{t(lang, `fulfillment_${order.fulfillmentType || 'pickup'}`)}
                </p>
                {order.fulfillmentType === 'delivery' && order.deliveryAddress && (
                  <p className="mt-1 text-sm text-foreground">{t(lang, 'deliveryAddress')}: {order.deliveryAddress}</p>
                )}
                <p className="mt-1 text-sm text-foreground">
                  {order.items.map((item) => `${item.name[lang]}${item.variantLabel ? ` (${item.variantLabel[lang]})` : ''} ×${item.qty}`).join('، ')}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-accent">{formatPrice(lang, order.total)}</span>
                  <div className="flex gap-2">
                    {NEXT[order.status].map((to) => (
                      <Button key={to} size="sm" variant={to === 'cancelled' ? 'ghost' : 'default'} onClick={() => move(order._id, to)}>
                        {t(lang, `move_${to}`)}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'menu' && (
        <>
          <AdminCategories lang={lang} onChanged={() => { loadCats(); loadMenu(); }} />
          {form ? (
            <AdminMenuForm lang={lang} item={form === 'new' ? null : form} categories={cats} onCancel={() => setForm(null)} onDone={() => { setForm(null); loadMenu(); loadCats(); }} />
          ) : (
            <Button className="mb-4" onClick={() => setForm('new')} disabled={cats.length === 0}>{t(lang, 'admin.menu.add')}</Button>
          )}
          {!menu && <Skeleton className="h-48 w-full rounded-2xl" />}
          <div className="flex flex-col gap-2">
            {(menu || []).map((item) => (
              <div key={item._id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3">
                <div>
                  <span className="font-bold text-foreground">{item.name[lang]}</span>
                  <span className="ms-2 text-xs text-muted-foreground">{item.category.name[lang]}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => { setForm(item); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{t(lang, 'admin.menu.edit')}</Button>
                  <Button size="sm" variant="ghost" onClick={() => removeItem(item)}>{t(lang, 'admin.menu.delete')}</Button>
                  <AdminMenuImage lang={lang} item={item} onSaved={loadMenu} />
                  <AdminRecipeEditor lang={lang} item={item} onSaved={loadMenu} />
                  <Button size="sm" variant={item.isDrink ? 'default' : 'ghost'} onClick={() => toggleDrink(item._id, !item.isDrink)} title={t(lang, 'admin.menu.drink')}>
                    {t(lang, 'admin.menu.drink')}
                  </Button>
                  <Button size="sm" variant={item.isAvailable ? 'default' : 'ghost'} onClick={() => toggle(item._id, !item.isAvailable)}>
                    {item.isAvailable ? t(lang, 'available') : t(lang, 'unavailable')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
