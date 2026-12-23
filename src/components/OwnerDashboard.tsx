import { useEffect, useState, type FormEvent } from 'react';
import { type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Trash2 } from 'lucide-react';
import {
  DEFAULT_MENU_ITEMS,
  DEFAULT_STORE_SETTINGS,
  formatMoney,
  MENU_IMAGES,
  ORDER_STATUS_META,
} from '../data/defaultMenu';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { MenuCategory, MenuItem, OrderRecord, OrderStatus, StoreSettings } from '../types';

interface OwnerDashboardProps {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  menuItems: MenuItem[];
  hasCloudMenu: boolean;
  storeSettings: StoreSettings;
  onSignIn: () => Promise<User | null>;
  onRefreshCatalog: () => Promise<void>;
}

type AdminTab = 'orders' | 'menu' | 'settings';
type OrderFilter = 'all' | 'active' | 'completed' | 'cancelled';

const CATEGORY_OPTIONS: MenuCategory[] = ['Hot Coffee', 'Iced Coffee', 'Tea & Matcha', 'Bakery'];

const IMAGE_PRESETS: { label: string; url: string }[] = [
  { label: 'Hot Latte Art', url: MENU_IMAGES.latte },
  { label: 'Classic Cappuccino', url: MENU_IMAGES.cappuccino },
  { label: 'Iced Caramel Glass', url: MENU_IMAGES.icedCaramel },
  { label: 'Iced Matcha Glass', url: MENU_IMAGES.matcha },
  { label: 'Morning Pastries', url: MENU_IMAGES.bakery },
  { label: 'Golden Cake Rusk', url: MENU_IMAGES.cakeRusk },
  { label: 'Butter Biscuits', url: MENU_IMAGES.biscuits },
  { label: 'Fudge Brownie', url: MENU_IMAGES.brownie },
  { label: 'Premium Chai', url: MENU_IMAGES.premiumChai },
  { label: 'Nescafe Foam Coffee', url: MENU_IMAGES.nescafeFoam },
  { label: 'Vanilla Cream Cake', url: MENU_IMAGES.creamCake },
  { label: 'Dark Chocolate Cake', url: MENU_IMAGES.darkChocCake },
  { label: 'Caramel Cake', url: MENU_IMAGES.caramelCake },
  { label: 'Americano', url: MENU_IMAGES.americano },
  { label: 'Dark Cocoa Mocha', url: MENU_IMAGES.mocha },
  { label: 'Smooth Cold Brew', url: MENU_IMAGES.coldBrew },
  { label: 'House Spiced Chai', url: MENU_IMAGES.houseChai },
];

export function OwnerDashboard({
  authReady,
  user,
  isAdmin,
  menuItems,
  hasCloudMenu,
  storeSettings,
  onSignIn,
  onRefreshCatalog,
}: OwnerDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('orders');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('active');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Add item form state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<MenuCategory>('Hot Coffee');
  const [newPrice, setNewPrice] = useState('450');
  const [newDescription, setNewDescription] = useState('');
  const [newImage, setNewImage] = useState<string>(MENU_IMAGES.latte);
  const [newPrep, setNewPrep] = useState('4');
  const [newCalories, setNewCalories] = useState('160');

  // Store settings draft state
  const [draftFee, setDraftFee] = useState(String(storeSettings.deliveryFee));
  const [draftThreshold, setDraftThreshold] = useState(String(storeSettings.freeDeliveryThreshold));
  const [draftEta, setDraftEta] = useState(String(storeSettings.etaMinutes));
  const [draftAccepting, setDraftAccepting] = useState(storeSettings.acceptingOrders);
  const [draftAddress, setDraftAddress] = useState(storeSettings.address);
  const [draftHours, setDraftHours] = useState(storeSettings.hoursLabel);
  const [draftPhone, setDraftPhone] = useState(storeSettings.phone);

  useEffect(() => {
    setDraftFee(String(storeSettings.deliveryFee));
    setDraftThreshold(String(storeSettings.freeDeliveryThreshold));
    setDraftEta(String(storeSettings.etaMinutes));
    setDraftAccepting(storeSettings.acceptingOrders);
    setDraftAddress(storeSettings.address);
    setDraftHours(storeSettings.hoursLabel);
    setDraftPhone(storeSettings.phone);
  }, [storeSettings]);

  // Real-time orders subscription strictly for verified admins
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setOrders([]);
      return;
    }

    setLoadingOrders(true);
    const ordersPath = 'orders';
    const q = query(collection(db, ordersPath), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: OrderRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setOrders(list);
        setLoadingOrders(false);
      },
      (error) => {
        setLoadingOrders(false);
        handleFirestoreError(error, OperationType.LIST, ordersPath);
      },
    );

    return unsubscribe;
  }, [authReady, user, isAdmin]);

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 4000);
  };

  const handleSeedDefaultMenu = async () => {
    setBusyKey('seed');
    try {
      const batch = writeBatch(db);
      DEFAULT_MENU_ITEMS.forEach((item) => {
        const ref = doc(db, 'menuItems', item.id);
        batch.set(ref, {
          name: item.name,
          category: item.category,
          description: item.description,
          price: item.price,
          imageUrl: item.imageUrl,
          available: item.available,
          featured: item.featured,
          prepMinutes: item.prepMinutes,
          calories: item.calories,
          sortOrder: item.sortOrder,
          updatedAt: serverTimestamp(),
        });
      });
      const settingsRef = doc(db, 'cafeSettings', 'store');
      batch.set(settingsRef, {
        ...DEFAULT_STORE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await onRefreshCatalog();
      showNotice('Published the Tariq Road Rs. menu and delivery settings.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'menuItems');
    } finally {
      setBusyKey(null);
    }
  };

  const handleOrderStatus = async (order: OrderRecord, nextStatus: OrderStatus) => {
    setBusyKey(order.id);
    const path = `orders/${order.id}`;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showNotice(`${order.orderNumber} updated to ${ORDER_STATUS_META[nextStatus].label}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleItemAvailability = async (item: MenuItem) => {
    setBusyKey(item.id);
    const path = `menuItems/${item.id}`;
    try {
      await setDoc(doc(db, 'menuItems', item.id), {
        name: item.name,
        category: item.category,
        description: item.description,
        price: Math.round(item.price),
        imageUrl: item.imageUrl,
        available: !item.available,
        featured: item.featured,
        prepMinutes: item.prepMinutes,
        calories: item.calories,
        sortOrder: item.sortOrder,
        updatedAt: serverTimestamp(),
      });
      await onRefreshCatalog();
      showNotice(`${item.name} marked ${!item.available ? 'available' : 'sold out'}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickPriceUpdate = async (item: MenuItem, rawPrice: string) => {
    const parsed = Math.round(Number(rawPrice));
    if (!Number.isFinite(parsed) || parsed < 50 || parsed > 15000 || parsed === Math.round(item.price)) {
      return;
    }
    setBusyKey(item.id);
    const path = `menuItems/${item.id}`;
    try {
      await setDoc(doc(db, 'menuItems', item.id), {
        name: item.name,
        category: item.category,
        description: item.description,
        price: parsed,
        imageUrl: item.imageUrl,
        available: item.available,
        featured: item.featured,
        prepMinutes: item.prepMinutes,
        calories: item.calories,
        sortOrder: item.sortOrder,
        updatedAt: serverTimestamp(),
      });
      await onRefreshCatalog();
      showNotice(`Updated ${item.name} price to ${formatMoney(parsed)}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteItem = async (item: MenuItem) => {
    setBusyKey(item.id);
    const path = `menuItems/${item.id}`;
    try {
      await deleteDoc(doc(db, 'menuItems', item.id));
      await onRefreshCatalog();
      showNotice(`Removed ${item.name} from the menu.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim().slice(0, 80);
    const cleanDesc = newDescription.trim().slice(0, 220);
    const parsedPrice = Math.round(Number(newPrice));
    const parsedPrep = Math.min(45, Math.max(1, Math.round(Number(newPrep) || 4)));
    const parsedCal = Math.min(1500, Math.max(0, Math.round(Number(newCalories) || 150)));
    if (!cleanName || !cleanDesc || !Number.isFinite(parsedPrice) || parsedPrice < 50 || parsedPrice > 15000) {
      return;
    }

    const slug = `${cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)}-${Date.now().toString().slice(-4)}`;

    setBusyKey('add');
    const path = `menuItems/${slug}`;
    try {
      await setDoc(doc(db, 'menuItems', slug), {
        name: cleanName,
        category: newCategory,
        description: cleanDesc,
        price: parsedPrice,
        imageUrl: newImage,
        available: true,
        featured: false,
        prepMinutes: parsedPrep,
        calories: parsedCal,
        sortOrder: Math.min(200, menuItems.length + 1),
        updatedAt: serverTimestamp(),
      });
      setNewName('');
      setNewDescription('');
      setNewPrice('450');
      await onRefreshCatalog();
      showNotice(`Added ${cleanName} to the live menu.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const deliveryFee = Math.min(2000, Math.max(0, Math.round(Number(draftFee) || 0)));
    const freeDeliveryThreshold = Math.min(50000, Math.max(0, Math.round(Number(draftThreshold) || 0)));
    const etaMinutes = Math.min(90, Math.max(10, Math.round(Number(draftEta) || 25)));
    const address = draftAddress.trim().slice(0, 160);
    const hoursLabel = draftHours.trim().slice(0, 120);
    const phone = draftPhone.trim().slice(0, 24);
    if (!address || !hoursLabel || phone.length < 7) return;

    setBusyKey('settings');
    try {
      await setDoc(doc(db, 'cafeSettings', 'store'), {
        deliveryFee,
        freeDeliveryThreshold,
        etaMinutes,
        acceptingOrders: draftAccepting,
        address,
        hoursLabel,
        phone,
        updatedAt: serverTimestamp(),
      });
      await onRefreshCatalog();
      showNotice('Saved delivery fee and storefront settings.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'cafeSettings/store');
    } finally {
      setBusyKey(null);
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-20 text-center text-sm text-[#B5ABA0]">
        Loading cafe dashboard...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-5">
        <p className="text-xs text-[#D4A359] tracking-wide">Cafe Corosuel Owner Console</p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4EEE6] text-balance leading-[1.06]">
          Sign in to manage orders &amp; prices
        </h1>
        <p className="text-sm text-[#B5ABA0] leading-relaxed">
          Accept incoming customer deliveries around Tariq Road, mark drinks sold out, and adjust
          your delivery fee or menu pricing in real time.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="px-6 py-3 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-4">
        <p className="text-xs text-[#D4A359]">Owner Access Required</p>
        <h1 className="font-display text-4xl font-semibold text-[#F4EEE6]">
          This area is reserved for Cafe Corosuel staff
        </h1>
        <p className="text-sm text-[#B5ABA0] leading-relaxed">
          Signed in as <span className="text-[#F4EEE6] font-medium">{user.email}</span>. Please
          sign in with the cafe owner account to manage orders and menu pricing.
        </p>
      </div>
    );
  }

  const activeOrders = orders.filter((o) =>
    ['pending', 'preparing', 'out_for_delivery', 'ready_for_pickup'].includes(o.status),
  );
  const completedOrders = orders.filter((o) => o.status === 'completed');
  const revenueTotal = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.total, 0);
  const avgTicket =
    orders.filter((o) => o.status !== 'cancelled').length > 0
      ? revenueTotal / orders.filter((o) => o.status !== 'cancelled').length
      : 0;

  const filteredOrders = orders.filter((order) => {
    if (orderFilter === 'all') return true;
    if (orderFilter === 'active') {
      return ['pending', 'preparing', 'out_for_delivery', 'ready_for_pickup'].includes(order.status);
    }
    return order.status === orderFilter;
  });

  return (
    <div className="max-w-6xl mx-auto px-6 py-12 space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#332E28] pb-6">
        <div>
          <p className="text-xs text-[#D4A359] mb-1">Owner Console · {user.email}</p>
          <h1 className="font-display text-4xl font-semibold text-[#F4EEE6]">
            Manage Cafe Corosuel
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#1D1A17] border border-[#332E28] self-start md:self-auto">
          {(
            [
              { id: 'orders', label: `Orders (${activeOrders.length})` },
              { id: 'menu', label: 'Menu & Prices' },
              { id: 'settings', label: 'Delivery' },
            ] as { id: AdminTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                tab === t.id
                  ? 'bg-[#D4A359] text-[#141210] font-semibold'
                  : 'text-[#B5ABA0] hover:text-[#F4EEE6]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="px-4 py-3 bg-[#D4A359]/15 text-[#E6B873] text-sm font-medium border border-[#D4A359]/30"
        >
          {statusMessage}
        </div>
      )}

      {/* Publish / Sync all default items prompt */}
      <div className="p-6 bg-[#1D1A17] border border-[#332E28] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#F4EEE6]">
            {hasCloudMenu
              ? `Sync all ${DEFAULT_MENU_ITEMS.length} menu items & Rs. prices`
              : 'Publish your default Rs. menu to the database'}
          </h2>
          <p className="text-sm text-[#B5ABA0] mt-1">
            Includes Nescafe Foam Coffee (Rs. 100), House &amp; Premium Chai, Cake Rusk, Butter
            Biscuits, Brownies, Cream Cake, Dark Chocolate Cake, and Caramel Cake.
          </p>
        </div>
        <button
          type="button"
          disabled={busyKey === 'seed'}
          onClick={() => void handleSeedDefaultMenu()}
          className="px-5 py-2.5 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          {busyKey === 'seed'
            ? 'Syncing...'
            : hasCloudMenu
              ? `Sync All ${DEFAULT_MENU_ITEMS.length} Items`
              : 'Publish Default Menu'}
        </button>
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#332E28] divide-y lg:divide-y-0 divide-x divide-[#332E28]">
        <div className="py-5 pr-4">
          <p className="text-xs text-[#B5ABA0] mb-1">Active Orders</p>
          <p className="font-display text-3xl font-semibold text-[#F4EEE6] tabular-nums">
            {activeOrders.length}
          </p>
        </div>
        <div className="py-5 pl-4 lg:px-6">
          <p className="text-xs text-[#B5ABA0] mb-1">Gross Orders</p>
          <p className="font-display text-3xl font-semibold text-[#D4A359] tabular-nums">
            {formatMoney(revenueTotal)}
          </p>
        </div>
        <div className="py-5 pr-4 lg:px-6">
          <p className="text-xs text-[#B5ABA0] mb-1">Completed</p>
          <p className="font-display text-3xl font-semibold text-[#F4EEE6] tabular-nums">
            {completedOrders.length}
          </p>
        </div>
        <div className="py-5 pl-4 lg:pl-6">
          <p className="text-xs text-[#B5ABA0] mb-1">Avg Order Value</p>
          <p className="font-display text-3xl font-semibold text-[#F4EEE6] tabular-nums">
            {formatMoney(avgTicket)}
          </p>
        </div>
      </div>

      {/* Tab: Orders */}
      {tab === 'orders' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {(['active', 'all', 'completed', 'cancelled'] as OrderFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setOrderFilter(f)}
                className={`px-3 py-1.5 text-xs font-medium capitalize border transition-colors whitespace-nowrap ${
                  orderFilter === f
                    ? 'border-[#D4A359] bg-[#D4A359] text-[#141210] font-semibold'
                    : 'border-[#332E28] bg-[#1D1A17] text-[#B5ABA0] hover:text-[#F4EEE6]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {loadingOrders ? (
            <p className="py-12 text-center text-sm text-[#B5ABA0]">Loading incoming orders...</p>
          ) : filteredOrders.length === 0 ? (
            <div className="py-16 text-center bg-[#1D1A17] border border-[#332E28] px-6">
              <p className="font-display text-2xl text-[#F4EEE6]">No orders in this queue</p>
              <p className="text-sm text-[#B5ABA0] mt-1">
                New customer delivery and pickup orders will appear here live.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#332E28] border-y border-[#332E28]">
              {filteredOrders.map((order) => {
                const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pending;
                const nextStep: { status: OrderStatus; label: string } | null =
                  order.status === 'pending'
                    ? { status: 'preparing', label: 'Start Brewing' }
                    : order.status === 'preparing'
                      ? order.fulfillmentType === 'delivery'
                        ? { status: 'out_for_delivery', label: 'Send Out for Delivery' }
                        : { status: 'ready_for_pickup', label: 'Mark Ready at Counter' }
                      : order.status === 'out_for_delivery' || order.status === 'ready_for_pickup'
                        ? { status: 'completed', label: 'Complete Order' }
                        : null;

                return (
                  <article
                    key={order.id}
                    className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-xs text-[#B5ABA0]">
                        <span className="font-mono text-[#D4A359] tabular-nums">{order.orderNumber}</span>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span className={meta.tone + ' font-medium'}>{meta.label}</span>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span className="capitalize">{order.fulfillmentType}</span>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span className="tabular-nums font-medium text-[#F4EEE6]">
                          {formatMoney(order.total)}
                        </span>
                      </p>
                      <p className="text-base font-medium text-[#F4EEE6]">{order.itemsSummary}</p>
                      <p className="text-xs text-[#B5ABA0]">
                        {order.customerName}
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span className="tabular-nums">{order.customerPhone}</span>
                        {order.fulfillmentType === 'delivery' && order.deliveryAddress && (
                          <>
                            <span aria-hidden="true" className="mx-1.5">·</span>
                            <span>{order.deliveryAddress}</span>
                          </>
                        )}
                      </p>
                      {order.deliveryNotes && (
                        <p className="text-xs text-[#E6B873]">Note: {order.deliveryNotes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {nextStep && (
                        <button
                          type="button"
                          disabled={busyKey === order.id}
                          onClick={() => void handleOrderStatus(order, nextStep.status)}
                          className="px-4 py-2 bg-[#D4A359] text-[#141210] text-xs font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          {nextStep.label}
                        </button>
                      )}
                      {order.status !== 'completed' && order.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={busyKey === order.id}
                          onClick={() => void handleOrderStatus(order, 'cancelled')}
                          className="px-3 py-2 border border-[#332E28] bg-[#26221E] text-[#E88B81] text-xs font-medium hover:bg-[#332E28] transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Menu & Prices */}
      {tab === 'menu' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-8 space-y-4">
            <h2 className="font-display text-3xl font-semibold text-[#F4EEE6]">
              Live Menu ({menuItems.length})
            </h2>
            {!hasCloudMenu && (
              <p className="text-xs text-[#E6B873]">
                Publish your default menu above before editing individual prices or availability.
              </p>
            )}
            <div className="overflow-x-auto border-y border-[#332E28]">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#332E28] text-xs text-[#B5ABA0]">
                    <th className="py-3 pr-4 font-medium">Item</th>
                    <th className="py-3 px-3 font-medium">Price (Rs.)</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 pl-3 font-medium text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#332E28]">
                  {menuItems.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-[#F4EEE6]">{item.name}</p>
                        <p className="text-xs text-[#B5ABA0]">{item.category}</p>
                      </td>
                      <td className="py-3.5 px-3">
                        <input
                          key={`${item.id}-${Math.round(item.price)}`}
                          type="number"
                          step="10"
                          min="50"
                          max="15000"
                          defaultValue={Math.round(item.price)}
                          disabled={!hasCloudMenu || busyKey === item.id}
                          onBlur={(e) => void handleQuickPriceUpdate(item, e.target.value)}
                          aria-label={`Price for ${item.name}`}
                          className="w-24 px-2 py-1 text-sm tabular-nums bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359] disabled:opacity-50"
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          disabled={!hasCloudMenu || busyKey === item.id}
                          onClick={() => void handleToggleItemAvailability(item)}
                          className={`text-xs font-medium whitespace-nowrap ${
                            item.available ? 'text-[#7BC4A4]' : 'text-[#E88B81]'
                          } hover:underline disabled:opacity-50`}
                        >
                          {item.available ? 'In Stock' : 'Sold Out'}
                        </button>
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <button
                          type="button"
                          disabled={!hasCloudMenu || busyKey === item.id}
                          onClick={() => void handleDeleteItem(item)}
                          aria-label={`Delete ${item.name}`}
                          className="p-1.5 text-[#B5ABA0] hover:text-[#E88B81] transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form
            onSubmit={handleAddItem}
            className="lg:col-span-4 bg-[#1D1A17] border border-[#332E28] p-6 space-y-4"
          >
            <h2 className="font-display text-2xl font-semibold text-[#F4EEE6]">Add Menu Item</h2>
            <div>
              <label htmlFor="new-name" className="block text-xs text-[#B5ABA0] mb-1">
                Name
              </label>
              <input
                id="new-name"
                type="text"
                required
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Honey Cinnamon Flat White"
                className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] placeholder:text-[#B5ABA0]/60 border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-cat" className="block text-xs text-[#B5ABA0] mb-1">
                  Category
                </label>
                <select
                  id="new-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as MenuCategory)}
                  className="w-full px-2.5 py-2 text-sm border border-[#332E28] bg-[#141210] text-[#F4EEE6] focus:outline-none focus:border-[#D4A359]"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-price" className="block text-xs text-[#B5ABA0] mb-1">
                  Price (Rs.)
                </label>
                <input
                  id="new-price"
                  type="number"
                  step="10"
                  min="50"
                  max="15000"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="new-desc" className="block text-xs text-[#B5ABA0] mb-1">
                Short Description
              </label>
              <textarea
                id="new-desc"
                rows={2}
                required
                maxLength={220}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Tasting notes and ingredients..."
                className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] placeholder:text-[#B5ABA0]/60 border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
              />
            </div>

            <div>
              <label htmlFor="new-image" className="block text-xs text-[#B5ABA0] mb-1">
                Photo Style
              </label>
              <select
                id="new-image"
                value={newImage}
                onChange={(e) => setNewImage(e.target.value)}
                className="w-full px-2.5 py-2 text-sm border border-[#332E28] bg-[#141210] text-[#F4EEE6] focus:outline-none focus:border-[#D4A359]"
              >
                {IMAGE_PRESETS.map((p) => (
                  <option key={p.label} value={p.url}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-prep" className="block text-xs text-[#B5ABA0] mb-1">
                  Prep (min)
                </label>
                <input
                  id="new-prep"
                  type="number"
                  min="1"
                  max="45"
                  value={newPrep}
                  onChange={(e) => setNewPrep(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
                />
              </div>
              <div>
                <label htmlFor="new-cal" className="block text-xs text-[#B5ABA0] mb-1">
                  Calories
                </label>
                <input
                  id="new-cal"
                  type="number"
                  min="0"
                  max="1500"
                  value={newCalories}
                  onChange={(e) => setNewCalories(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busyKey === 'add'}
              className="w-full py-2.5 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors disabled:opacity-50"
            >
              {busyKey === 'add' ? 'Adding...' : 'Add to Live Menu'}
            </button>
          </form>
        </div>
      )}

      {/* Tab: Delivery & Store Settings */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-xl bg-[#1D1A17] border border-[#332E28] p-6 space-y-5"
        >
          <h2 className="font-display text-3xl font-semibold text-[#F4EEE6]">
            Delivery &amp; Hours
          </h2>

          <label className="flex items-center justify-between py-3 border-y border-[#332E28] cursor-pointer text-sm">
            <span>
              <span className="font-medium text-[#F4EEE6] block">Accepting Online Orders</span>
              <span className="text-xs text-[#B5ABA0]">
                Turn off during busy rushes or after closing time.
              </span>
            </span>
            <input
              type="checkbox"
              checked={draftAccepting}
              onChange={(e) => setDraftAccepting(e.target.checked)}
              className="w-4 h-4 accent-[#D4A359]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="set-fee" className="block text-xs text-[#B5ABA0] mb-1">
                Delivery Fee (Rs.)
              </label>
              <input
                id="set-fee"
                type="number"
                step="10"
                min="0"
                max="2000"
                value={draftFee}
                onChange={(e) => setDraftFee(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
              />
            </div>
            <div>
              <label htmlFor="set-threshold" className="block text-xs text-[#B5ABA0] mb-1">
                Free Over (Rs.)
              </label>
              <input
                id="set-threshold"
                type="number"
                step="50"
                min="0"
                max="50000"
                value={draftThreshold}
                onChange={(e) => setDraftThreshold(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
              />
            </div>
            <div>
              <label htmlFor="set-eta" className="block text-xs text-[#B5ABA0] mb-1">
                Avg ETA (min)
              </label>
              <input
                id="set-eta"
                type="number"
                min="10"
                max="90"
                value={draftEta}
                onChange={(e) => setDraftEta(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-address" className="block text-xs text-[#B5ABA0] mb-1">
              Cafe Address
            </label>
            <input
              id="set-address"
              type="text"
              maxLength={160}
              required
              value={draftAddress}
              onChange={(e) => setDraftAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-hours" className="block text-xs text-[#B5ABA0] mb-1">
                Opening Hours
              </label>
              <input
                id="set-hours"
                type="text"
                maxLength={120}
                required
                value={draftHours}
                onChange={(e) => setDraftHours(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
              />
            </div>
            <div>
              <label htmlFor="set-phone" className="block text-xs text-[#B5ABA0] mb-1">
                Phone Number
              </label>
              <input
                id="set-phone"
                type="tel"
                maxLength={24}
                required
                value={draftPhone}
                onChange={(e) => setDraftPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busyKey === 'settings'}
            className="px-6 py-2.5 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors disabled:opacity-50"
          >
            {busyKey === 'settings' ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      )}
    </div>
  );
}
