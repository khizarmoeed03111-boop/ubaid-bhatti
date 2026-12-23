import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Plus, Search } from 'lucide-react';
import { CartDrawer } from './components/CartDrawer';
import { DeliveryInfoView } from './components/DeliveryInfoView';
import { ItemModal } from './components/ItemModal';
import { OrdersView } from './components/OrdersView';
import { OwnerDashboard } from './components/OwnerDashboard';
import { SafeImage } from './components/SafeImage';
import {
  CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_STORE_SETTINGS,
  formatMoney,
  HERO_IMAGE,
  MENU_IMAGES,
} from './data/defaultMenu';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  OWNER_EMAIL,
  testConnection,
} from './firebase';
import type {
  ActiveView,
  CartItem,
  FulfillmentType,
  MenuCategory,
  MenuItem,
  OrderRecord,
  PaymentMethod,
  StoreSettings,
} from './types';

const CART_STORAGE_KEY = 'cafe_corosuel_bag_pkr_v2';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [activeView, setActiveView] = useState<ActiveView>('menu');
  const [selectedCategory, setSelectedCategory] = useState<'All' | MenuCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [menuItems, setMenuItems] = useState<MenuItem[]>(DEFAULT_MENU_ITEMS);
  const [hasCloudMenu, setHasCloudMenu] = useState(false);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('delivery');
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [toast, setToast] = useState('');

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        if (nextUser.email === OWNER_EMAIL) {
          setIsAdmin(true);
        } else {
          try {
            const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
            setIsAdmin(adminDoc.exists());
          } catch {
            setIsAdmin(false);
          }
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshCatalog = async () => {
    try {
      const menuSnap = await getDocs(query(collection(db, 'menuItems'), limit(50)));
      if (!menuSnap.empty) {
        const cloudItems: MenuItem[] = menuSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MenuItem, 'id'>),
        }));
        const cloudIds = new Set(cloudItems.map((i) => i.id));
        const missingDefaults = DEFAULT_MENU_ITEMS.filter((d) => !cloudIds.has(d.id));
        const merged = [...cloudItems, ...missingDefaults];
        merged.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
        setMenuItems(merged);
        setHasCloudMenu(true);
      } else {
        setMenuItems(DEFAULT_MENU_ITEMS);
        setHasCloudMenu(false);
      }
    } catch {
      // Keep curated default menu when catalog not yet seeded
    }

    try {
      const settingsSnap = await getDoc(doc(db, 'cafeSettings', 'store'));
      if (settingsSnap.exists()) {
        setStoreSettings(settingsSnap.data() as StoreSettings);
      }
    } catch {
      // Keep default delivery settings
    }
  };

  useEffect(() => {
    void refreshCatalog();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 2400);
  };

  const handleSignIn = async (): Promise<User | null> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch {
      return null;
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      showToast('Signed out');
    } catch {
      // Ignore sign out error
    }
  };

  const handleAddToCart = (incomingItem: CartItem) => {
    const existingIdx = cart.findIndex((i) => i.cartKey === incomingItem.cartKey);
    if (existingIdx < 0 && cart.length >= 15) {
      showToast('Bag holds up to 15 unique items');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.cartKey === incomingItem.cartKey);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: Math.min(12, updated[idx].quantity + incomingItem.quantity),
        };
        return updated;
      }
      return [...prev, incomingItem];
    });
    showToast(`Added ${incomingItem.name} to bag`);
  };

  const handleQuickAdd = (item: MenuItem) => {
    if (!item.available) return;
    const isBakery = item.category === 'Bakery';
    const milk = isBakery ? 'No Milk' : item.id === 'iced-oat-matcha' ? 'Oat Milk' : 'Whole Milk';
    handleAddToCart({
      cartKey: `${item.id}|Regular|${milk}|0|`,
      menuItemId: item.id,
      name: item.name,
      category: item.category,
      imageUrl: item.imageUrl,
      size: 'Regular',
      milk,
      extraShot: false,
      unitPrice: item.price,
      quantity: 1,
      notes: '',
    });
  };

  const handleUpdateQuantity = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey ? { ...item, quantity: item.quantity + delta } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveItem = (cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  };

  const handlePlaceOrder = async (details: {
    customerName: string;
    customerPhone: string;
    fulfillmentType: FulfillmentType;
    deliveryAddress: string;
    deliveryNotes: string;
    paymentMethod: PaymentMethod;
  }): Promise<OrderRecord> => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      throw new Error('Please sign in to place your order.');
    }

    const subtotal = Math.round(
      cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    );
    const qualifiesFree =
      details.fulfillmentType === 'pickup' || subtotal >= storeSettings.freeDeliveryThreshold;
    const deliveryFee = qualifiesFree ? 0 : storeSettings.deliveryFee;
    const total = Math.round(subtotal + deliveryFee);

    const orderNumDigits = String(1000 + Math.floor(Math.random() * 8999));
    const orderNumber = `CC-${orderNumDigits}`;
    const docId = `ord_${Date.now()}_${orderNumDigits}`;

    const itemsSummary = cart
      .map((item) =>
        item.category === 'Bakery'
          ? `${item.quantity}x ${item.name}`
          : `${item.quantity}x ${item.name} (${item.size})`,
      )
      .join(', ')
      .slice(0, 400);

    const payloadItems = cart.slice(0, 15).map((item) => ({
      menuItemId: item.menuItemId,
      name: item.name,
      size: item.size,
      milk: item.milk,
      extraShot: item.extraShot,
      price: item.unitPrice,
      quantity: item.quantity,
    }));

    const orderData = {
      orderNumber,
      customerId: activeUser.uid,
      customerName: details.customerName,
      customerPhone: details.customerPhone,
      fulfillmentType: details.fulfillmentType,
      deliveryAddress: details.deliveryAddress,
      deliveryNotes: details.deliveryNotes,
      paymentMethod: details.paymentMethod,
      items: payloadItems,
      itemsSummary,
      subtotal,
      deliveryFee,
      total,
      status: 'pending' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const path = `orders/${docId}`;
    try {
      await setDoc(doc(db, 'orders', docId), orderData);
      setCart([]);
      return {
        id: docId,
        orderNumber,
        customerId: activeUser.uid,
        customerName: details.customerName,
        customerPhone: details.customerPhone,
        fulfillmentType: details.fulfillmentType,
        deliveryAddress: details.deliveryAddress,
        deliveryNotes: details.deliveryNotes,
        paymentMethod: details.paymentMethod,
        items: payloadItems,
        itemsSummary,
        subtotal,
        deliveryFee,
        total,
        status: 'pending',
        createdAt: null,
        updatedAt: null,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const bagCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const catMatch = selectedCategory === 'All' || item.category === selectedCategory;
      const searchMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const scrollToMenu = () => {
    setActiveView('menu');
    setTimeout(() => {
      document.getElementById('cafe-menu-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#141210] text-[#F4EEE6]">
      {/* Exact 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#141210]/95 backdrop-blur-sm border-b border-[#332E28]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('menu')}
            className="font-display text-2xl font-semibold tracking-tight text-[#F4EEE6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cafe Corosuel
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#B5ABA0]"
          >
            {(
              [
                { id: 'menu', label: 'Menu' },
                { id: 'delivery', label: 'Delivery' },
                { id: 'orders', label: 'Orders' },
                { id: 'manage', label: 'Manage' },
              ] as { id: ActiveView; label: string }[]
            ).map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveView(nav.id)}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b ${
                  activeView === nav.id
                    ? 'text-[#F4EEE6] border-[#D4A359]'
                    : 'border-transparent hover:text-[#F4EEE6]'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action */}
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="px-4 py-2 bg-[#D4A359] text-[#141210] text-xs font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap shrink-0 tabular-nums"
          >
            {bagCount > 0 ? `Bag (${bagCount})` : 'Bag'}
          </button>
        </div>

        {/* Compact Mobile Navigation Row */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden flex items-center justify-around border-t border-[#332E28] h-10 text-xs font-medium text-[#B5ABA0] px-2"
        >
          {(
            [
              { id: 'menu', label: 'Menu' },
              { id: 'delivery', label: 'Delivery' },
              { id: 'orders', label: 'Orders' },
              { id: 'manage', label: 'Manage' },
            ] as { id: ActiveView; label: string }[]
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveView(nav.id)}
              className={`px-3 py-1 whitespace-nowrap shrink-0 ${
                activeView === nav.id ? 'text-[#D4A359] font-semibold' : 'text-[#B5ABA0]'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeView === 'menu' && (
          <>
            {/* Section 1: Split Editorial Hero */}
            <section className="max-w-6xl mx-auto px-6 pt-10 pb-8 lg:pt-14 lg:pb-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
                  <p className="text-xs text-[#D4A359] tracking-wide">
                    Tariq Road, Karachi
                    <span aria-hidden="true" className="mx-1.5 text-[#B5ABA0]">·</span>
                    <span className="text-[#B5ABA0]">Delivery &amp; Pickup</span>
                  </p>
                  <h1 className="font-display text-5xl sm:text-6xl font-semibold text-[#F4EEE6] leading-[1.03] tracking-tight text-balance">
                    Late-night espresso, priced for every day.
                  </h1>
                  <p className="text-base text-[#B5ABA0] leading-relaxed max-w-md">
                    Warm lattes, smooth cold brew, and morning croissants from Main Tariq
                    Road—starting at Rs. 100 with fast delivery across PECHS and nearby Karachi.
                  </p>
                  <div className="flex flex-wrap items-center gap-5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFulfillmentType('delivery');
                        scrollToMenu();
                      }}
                      className="px-6 py-3 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap"
                    >
                      Order Delivery
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveView('delivery')}
                      className="text-sm font-medium text-[#F4EEE6] border-b border-[#D4A359]/60 pb-0.5 hover:border-[#D4A359] hover:text-[#D4A359] transition-colors whitespace-nowrap"
                    >
                      Delivery Details
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7 bg-[#1D1A17] border border-[#332E28] overflow-hidden min-h-[280px] sm:min-h-[380px] lg:min-h-[430px]">
                  <SafeImage
                    src={HERO_IMAGE}
                    alt="Interior espresso bar at Cafe Corosuel on Tariq Road, Karachi"
                    className="w-full h-full object-cover brightness-[0.94] contrast-[1.04]"
                  />
                </div>
              </div>

              {/* Full-width 4-Column Cafe Strip */}
              <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border-y border-[#332E28] divide-y lg:divide-y-0 divide-x divide-[#332E28]">
                <div className="py-5 pr-4">
                  <p className="text-xs text-[#B5ABA0]">Drink Range</p>
                  <p className="font-display text-2xl font-semibold text-[#F4EEE6] mt-0.5 tabular-nums">
                    Rs. 100 – 620
                  </p>
                </div>
                <div className="py-5 pl-4 lg:px-6">
                  <p className="text-xs text-[#B5ABA0]">Flat Delivery</p>
                  <p className="font-display text-2xl font-semibold text-[#F4EEE6] mt-0.5 tabular-nums">
                    {formatMoney(storeSettings.deliveryFee)}
                  </p>
                </div>
                <div className="py-5 pr-4 lg:px-6">
                  <p className="text-xs text-[#B5ABA0]">Free Delivery</p>
                  <p className="font-display text-2xl font-semibold text-[#D4A359] mt-0.5 tabular-nums">
                    Over {formatMoney(storeSettings.freeDeliveryThreshold)}
                  </p>
                </div>
                <div className="py-5 pl-4 lg:pl-6">
                  <p className="text-xs text-[#B5ABA0]">Avg Delivery</p>
                  <p className="font-display text-2xl font-semibold text-[#F4EEE6] mt-0.5 tabular-nums">
                    {storeSettings.etaMinutes} min
                  </p>
                </div>
              </div>
            </section>

            {/* Section 2: Featured & Filterable Menu Grid */}
            <section id="cafe-menu-section" className="max-w-6xl mx-auto px-6 py-12 lg:py-16 space-y-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                  <h2 className="font-display text-4xl font-semibold text-[#F4EEE6]">
                    Our Menu
                  </h2>
                  <p className="text-sm text-[#B5ABA0] mt-1">
                    {storeSettings.acceptingOrders
                      ? 'Tap any item to choose cup size, milk, or extra espresso shots.'
                      : 'Online orders are temporarily paused. You can still browse prices below.'}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-[#B5ABA0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search coffees..."
                      aria-label="Search menu items"
                      className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm bg-[#1D1A17] text-[#F4EEE6] placeholder:text-[#B5ABA0]/60 border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
                    />
                  </div>
                </div>
              </div>

              {/* Interactive Category Filter Buttons */}
              <div className="flex items-center gap-1 p-1 bg-[#1D1A17] border border-[#332E28] overflow-x-auto max-w-full w-fit">
                {CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === category
                        ? 'bg-[#D4A359] text-[#141210] font-semibold'
                        : 'text-[#B5ABA0] hover:text-[#F4EEE6]'
                    }`}
                  >
                    {category}
                  </button>
                ))}
              </div>

              {/* 3-Column Product Grid */}
              {visibleItems.length === 0 ? (
                <div className="py-16 text-center border border-[#332E28] bg-[#1D1A17]">
                  <p className="font-display text-2xl text-[#F4EEE6]">No matching items</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSearchQuery('');
                    }}
                    className="mt-3 text-sm font-medium text-[#D4A359] hover:underline"
                  >
                    Show full menu
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-10">
                  {visibleItems.map((item) => (
                    <article
                      key={item.id}
                      className="group flex flex-col bg-[#1D1A17] border border-[#332E28] transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#D4A359]/40"
                    >
                      <button
                        type="button"
                        onClick={() => item.available && setSelectedItem(item)}
                        className="block w-full aspect-[4/3] bg-[#26221E] overflow-hidden text-left cursor-pointer"
                      >
                        <SafeImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover brightness-[0.95] transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-1.5">
                          <p className="text-xs text-[#B5ABA0]">
                            {item.category}
                            <span aria-hidden="true" className="mx-1.5">·</span>
                            {item.prepMinutes} min
                            {!item.available && (
                              <>
                                <span aria-hidden="true" className="mx-1.5">·</span>
                                <span className="text-[#E88B81] font-medium">Sold Out</span>
                              </>
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={() => item.available && setSelectedItem(item)}
                            className="font-display text-2xl font-semibold text-[#F4EEE6] text-left hover:text-[#D4A359] transition-colors cursor-pointer leading-snug"
                          >
                            {item.name}
                          </button>
                          <p className="text-sm text-[#B5ABA0] leading-relaxed line-clamp-2">
                            {item.description}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#332E28] flex items-center justify-between gap-3">
                          <span className="text-[15px] font-semibold text-[#D4A359] tabular-nums">
                            {formatMoney(item.price)}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={!item.available}
                              onClick={() => setSelectedItem(item)}
                              className="px-3 py-1.5 text-xs font-medium text-[#B5ABA0] hover:text-[#F4EEE6] transition-colors whitespace-nowrap disabled:opacity-40"
                            >
                              Customize
                            </button>
                            <button
                              type="button"
                              disabled={!item.available || !storeSettings.acceptingOrders}
                              onClick={() => handleQuickAdd(item)}
                              className="px-3.5 py-1.5 bg-[#D4A359] text-[#141210] text-xs font-semibold hover:bg-[#E0B470] transition-colors flex items-center gap-1 whitespace-nowrap disabled:opacity-40"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              Add
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Section 3: Craft & Delivery Promise */}
            <section className="max-w-6xl mx-auto px-6 py-14 border-t border-[#332E28]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                <div className="lg:col-span-5 bg-[#1D1A17] border border-[#332E28] overflow-hidden min-h-[260px]">
                  <SafeImage
                    src={MENU_IMAGES.bakery}
                    alt="Fresh bakery items, croissants, and pastries from Cafe Corosuel Karachi"
                    className="w-full h-full object-cover brightness-[0.94]"
                  />
                </div>
                <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
                  <p className="text-xs text-[#D4A359] tracking-wide">Open Late on Tariq Road</p>
                  <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4EEE6] leading-[1.06] text-balance">
                    Small neighborhood roasting, zero inflated cafe markups.
                  </h2>
                  <p className="text-base text-[#B5ABA0] leading-relaxed max-w-xl">
                    Whether you stop by Main Tariq Road for Rs. 100 Nescafe foam coffee and spiced
                    chai or order cake rusk, biscuits, brownies, and cake slices to PECHS at home,
                    Cafe Corosuel keeps every cup and bake fairly priced.
                  </p>
                  <div className="pt-1 text-sm text-[#F4EEE6]">
                    <span>{storeSettings.address}</span>
                    <span aria-hidden="true" className="mx-2 text-[#B5ABA0]">·</span>
                    <span className="text-[#B5ABA0]">{storeSettings.hoursLabel}</span>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeView === 'delivery' && (
          <DeliveryInfoView
            storeSettings={storeSettings}
            onStartOrder={(type) => {
              setFulfillmentType(type);
              scrollToMenu();
            }}
          />
        )}

        {activeView === 'orders' && (
          <OrdersView
            authReady={authReady}
            user={user}
            onSignIn={handleSignIn}
            onBrowseMenu={scrollToMenu}
          />
        )}

        {activeView === 'manage' && (
          <OwnerDashboard
            authReady={authReady}
            user={user}
            isAdmin={isAdmin}
            menuItems={menuItems}
            hasCloudMenu={hasCloudMenu}
            storeSettings={storeSettings}
            onSignIn={handleSignIn}
            onRefreshCatalog={refreshCatalog}
          />
        )}
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-[#332E28] bg-[#141210]">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6 text-xs text-[#B5ABA0]">
          <div className="space-y-1">
            <p className="font-display text-xl font-semibold text-[#F4EEE6]">Cafe Corosuel</p>
            <p>
              {storeSettings.address}
              <span aria-hidden="true" className="mx-1.5">·</span>
              {storeSettings.hoursLabel}
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="tabular-nums">{storeSettings.phone}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => setActiveView('menu')} className="hover:text-[#F4EEE6]">
              Menu
            </button>
            <button type="button" onClick={() => setActiveView('delivery')} className="hover:text-[#F4EEE6]">
              Delivery
            </button>
            <button type="button" onClick={() => setActiveView('orders')} className="hover:text-[#F4EEE6]">
              Orders
            </button>
            <button type="button" onClick={() => setActiveView('manage')} className="hover:text-[#F4EEE6]">
              Manage
            </button>
            {user ? (
              <button type="button" onClick={() => void handleSignOut()} className="hover:text-[#F4EEE6]">
                Sign out
              </button>
            ) : (
              <button type="button" onClick={() => void handleSignIn()} className="hover:text-[#F4EEE6]">
                Sign in
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Subtle Add-to-Bag Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-[#D4A359] text-[#141210] text-xs font-semibold whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* Customization Modal */}
      <ItemModal
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onAddToCart={handleAddToCart}
      />

      {/* Slide-over Bag & Delivery Checkout Drawer */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        storeSettings={storeSettings}
        user={user}
        onSignIn={handleSignIn}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onPlaceOrder={handlePlaceOrder}
        onViewOrders={() => setActiveView('orders')}
        fulfillmentType={fulfillmentType}
        onChangeFulfillment={setFulfillmentType}
      />
    </div>
  );
}
