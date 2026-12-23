import { useEffect, useState, type FormEvent } from 'react';
import { type User } from 'firebase/auth';
import { Check, Minus, Plus, Trash2, X } from 'lucide-react';
import { formatMoney } from '../data/defaultMenu';
import type {
  CartItem,
  FulfillmentType,
  OrderRecord,
  PaymentMethod,
  StoreSettings,
} from '../types';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  storeSettings: StoreSettings;
  user: User | null;
  onSignIn: () => Promise<User | null>;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onPlaceOrder: (payload: {
    customerName: string;
    customerPhone: string;
    fulfillmentType: FulfillmentType;
    deliveryAddress: string;
    deliveryNotes: string;
    paymentMethod: PaymentMethod;
  }) => Promise<OrderRecord>;
  onViewOrders: () => void;
  fulfillmentType: FulfillmentType;
  onChangeFulfillment: (type: FulfillmentType) => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  storeSettings,
  user,
  onSignIn,
  onUpdateQuantity,
  onRemoveItem,
  onPlaceOrder,
  onViewOrders,
  fulfillmentType,
  onChangeFulfillment,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (user?.displayName && !customerName) {
      setCustomerName(user.displayName);
    }
  }, [user?.displayName, customerName]);

  if (!open) return null;

  const subtotal = Math.round(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
  );
  const qualifiesForFreeDelivery =
    fulfillmentType === 'pickup' || subtotal >= storeSettings.freeDeliveryThreshold;
  const deliveryFee = items.length === 0 || qualifiesForFreeDelivery ? 0 : storeSettings.deliveryFee;
  const total = Math.round(subtotal + deliveryFee);
  const remainingForFree = Math.max(0, storeSettings.freeDeliveryThreshold - subtotal);
  const paymentMethod: PaymentMethod =
    fulfillmentType === 'delivery' ? 'cash_on_delivery' : 'pay_at_counter';

  const handleClose = () => {
    setConfirmedOrder(null);
    setFormError('');
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!storeSettings.acceptingOrders) {
      setFormError('Cafe Corosuel is temporarily paused for new orders. Please check back shortly.');
      return;
    }

    if (items.length === 0) {
      setFormError('Add at least one drink or pastry before checking out.');
      return;
    }

    const effectiveName = (customerName || user?.displayName || '').trim();
    const cleanPhone = customerPhone.trim();
    const cleanAddress = deliveryAddress.trim();

    if (effectiveName.length < 2) {
      setFormError('Please enter your name for the cup label.');
      return;
    }
    if (cleanPhone.length < 7) {
      setFormError('Please enter a valid phone number so we can reach you if needed.');
      return;
    }
    if (fulfillmentType === 'delivery' && cleanAddress.length < 5) {
      setFormError('Please enter your street address near Tariq Road for delivery.');
      return;
    }

    setSubmitting(true);
    try {
      let activeUser = user;
      if (!activeUser) {
        activeUser = await onSignIn();
        if (!activeUser) {
          setFormError('Please sign in with Google to confirm your order and track delivery.');
          setSubmitting(false);
          return;
        }
      }

      const created = await onPlaceOrder({
        customerName: effectiveName.slice(0, 80),
        customerPhone: cleanPhone.slice(0, 24),
        fulfillmentType,
        deliveryAddress: fulfillmentType === 'delivery' ? cleanAddress.slice(0, 220) : '',
        deliveryNotes: deliveryNotes.trim().slice(0, 200),
        paymentMethod,
      });
      setConfirmedOrder(created);
      setDeliveryNotes('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to place your order right now.';
      setFormError(
        msg.includes('Missing or insufficient')
          ? 'Unable to save your order. Please verify your sign-in and try again.'
          : msg,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-label="Your Cafe Corosuel bag"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md bg-[#1D1A17] h-full flex flex-col border-l border-[#332E28]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#332E28] flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F4EEE6]">
              {confirmedOrder ? 'Order Confirmed' : 'Your Bag'}
            </h2>
            {!confirmedOrder && items.length > 0 && (
              <p className="text-xs text-[#B5ABA0] mt-0.5 tabular-nums">
                {items.reduce((sum, i) => sum + i.quantity, 0)} items
                <span aria-hidden="true" className="mx-1.5">·</span>
                Est. {fulfillmentType === 'delivery' ? `${storeSettings.etaMinutes} min delivery` : '10 min pickup'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close bag"
            className="p-2 text-[#B5ABA0] hover:text-[#F4EEE6] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Confirmed Receipt State */}
        {confirmedOrder ? (
          <div className="flex-1 overflow-y-auto px-6 py-8 flex flex-col justify-between gap-8">
            <div>
              <div className="w-11 h-11 bg-[#D4A359] text-[#141210] flex items-center justify-center mb-5">
                <Check className="w-5 h-5" />
              </div>
              <p className="font-mono text-xs text-[#D4A359] mb-1 tabular-nums">
                {confirmedOrder.orderNumber}
              </p>
              <h3 className="font-display text-3xl font-semibold text-[#F4EEE6] mb-2">
                Thank you, {confirmedOrder.customerName}
              </h3>
              <p className="text-sm text-[#B5ABA0] leading-relaxed mb-6">
                {confirmedOrder.fulfillmentType === 'delivery'
                  ? `We are preparing your order at Tariq Road now and will deliver it to ${confirmedOrder.deliveryAddress} in roughly ${storeSettings.etaMinutes} minutes.`
                  : 'We are preparing your order now. It will be ready at the Cafe Corosuel Tariq Road counter in about 10 minutes.'}
              </p>

              <div className="border-t border-b border-[#332E28] py-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-[#B5ABA0]">Items</span>
                  <span className="text-[#F4EEE6] text-right">{confirmedOrder.itemsSummary}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#B5ABA0]">Fulfillment</span>
                  <span className="text-[#F4EEE6] capitalize">{confirmedOrder.fulfillmentType}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#B5ABA0]">Payment</span>
                  <span className="text-[#F4EEE6]">
                    {confirmedOrder.paymentMethod === 'cash_on_delivery'
                      ? 'Cash on delivery'
                      : 'Pay at counter'}
                  </span>
                </div>
                <div className="flex justify-between gap-4 pt-2 border-t border-[#332E28] font-semibold text-[#F4EEE6]">
                  <span>Total Due</span>
                  <span className="tabular-nums text-[#D4A359]">{formatMoney(confirmedOrder.total)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onViewOrders();
                }}
                className="w-full py-3 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors"
              >
                Track Order Status
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="w-full py-2.5 border border-[#332E28] bg-[#26221E] text-[#F4EEE6] text-sm font-medium hover:bg-[#332E28] transition-colors"
              >
                Back to Menu
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {/* Fulfillment Toggle */}
              <div className="grid grid-cols-2 p-1 bg-[#141210] border border-[#332E28]">
                <button
                  type="button"
                  onClick={() => onChangeFulfillment('delivery')}
                  className={`py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    fulfillmentType === 'delivery'
                      ? 'bg-[#26221E] text-[#F4EEE6]'
                      : 'text-[#B5ABA0] hover:text-[#F4EEE6]'
                  }`}
                >
                  Delivery ({formatMoney(storeSettings.deliveryFee)})
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFulfillment('pickup')}
                  className={`py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    fulfillmentType === 'pickup'
                      ? 'bg-[#26221E] text-[#F4EEE6]'
                      : 'text-[#B5ABA0] hover:text-[#F4EEE6]'
                  }`}
                >
                  Pickup (Free)
                </button>
              </div>

              {/* Free Delivery Meter */}
              {fulfillmentType === 'delivery' && items.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-[#B5ABA0] tabular-nums">
                    {remainingForFree > 0
                      ? `Add ${formatMoney(remainingForFree)} more for free delivery around Tariq Road`
                      : `Free delivery unlocked on orders over ${formatMoney(storeSettings.freeDeliveryThreshold)}`}
                  </p>
                  <div className="h-1 bg-[#332E28] w-full overflow-hidden">
                    <div
                      className="h-full bg-[#D4A359] transition-transform duration-200 origin-left"
                      style={{
                        transform: `scaleX(${Math.min(1, subtotal / Math.max(1, storeSettings.freeDeliveryThreshold))})`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Empty State */}
              {items.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="font-display text-2xl text-[#F4EEE6]">Your bag is empty</p>
                  <p className="text-sm text-[#B5ABA0]">
                    Add a latte, cold brew, or morning croissant to start your order.
                  </p>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="mt-2 px-5 py-2.5 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors"
                  >
                    Browse Menu
                  </button>
                </div>
              ) : (
                <>
                  {/* Line Items */}
                  <ul className="divide-y divide-[#332E28] border-y border-[#332E28]">
                    {items.map((item) => (
                      <li key={item.cartKey} className="py-4 flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-[#F4EEE6] leading-snug">
                            {item.name}
                          </p>
                          <p className="text-xs text-[#B5ABA0] mt-0.5">
                            {item.category === 'Bakery'
                              ? 'Fresh bake'
                              : `${item.size} · ${item.milk}${item.extraShot ? ' · Extra shot' : ''}`}
                          </p>
                          {item.notes && (
                            <p className="text-xs text-[#E6B873] mt-0.5 truncate">Note: {item.notes}</p>
                          )}
                          <div className="mt-2.5 flex items-center gap-3">
                            <div className="flex items-center border border-[#332E28] bg-[#26221E]">
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.cartKey, -1)}
                                aria-label={`Remove one ${item.name}`}
                                className="p-1.5 text-[#F4EEE6] hover:bg-[#332E28]"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center text-xs font-medium tabular-nums text-[#F4EEE6]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.cartKey, 1)}
                                aria-label={`Add one more ${item.name}`}
                                className="p-1.5 text-[#F4EEE6] hover:bg-[#332E28]"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.cartKey)}
                              aria-label={`Delete ${item.name}`}
                              className="p-1.5 text-[#B5ABA0] hover:text-[#E88B81] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-sm font-medium text-[#F4EEE6] tabular-nums shrink-0">
                          {formatMoney(item.unitPrice * item.quantity)}
                        </p>
                      </li>
                    ))}
                  </ul>

                  {/* Delivery / Contact Details */}
                  <div className="space-y-3.5">
                    <h3 className="text-sm font-semibold text-[#F4EEE6]">
                      {fulfillmentType === 'delivery' ? 'Delivery Details' : 'Pickup Details'}
                    </h3>

                    <div>
                      <label htmlFor="checkout-name" className="block text-xs text-[#B5ABA0] mb-1">
                        Full Name
                      </label>
                      <input
                        id="checkout-name"
                        type="text"
                        required
                        maxLength={80}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder={user?.displayName || 'Your name'}
                        className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] placeholder:text-[#B5ABA0]/60 border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
                      />
                    </div>

                    <div>
                      <label htmlFor="checkout-phone" className="block text-xs text-[#B5ABA0] mb-1">
                        Phone Number
                      </label>
                      <input
                        id="checkout-phone"
                        type="tel"
                        required
                        maxLength={24}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="0321 1234567"
                        className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] placeholder:text-[#B5ABA0]/60 border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
                      />
                    </div>

                    {fulfillmentType === 'delivery' && (
                      <div>
                        <label htmlFor="checkout-address" className="block text-xs text-[#B5ABA0] mb-1">
                          Street Address &amp; Block (Karachi)
                        </label>
                        <input
                          id="checkout-address"
                          type="text"
                          required
                          maxLength={220}
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="House 18-B, Block 2, PECHS, near Tariq Road"
                          className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] placeholder:text-[#B5ABA0]/60 border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
                        />
                      </div>
                    )}

                    <div>
                      <label htmlFor="checkout-notes" className="block text-xs text-[#B5ABA0] mb-1">
                        Drop-off or Order Note (optional)
                      </label>
                      <input
                        id="checkout-notes"
                        type="text"
                        maxLength={200}
                        value={deliveryNotes}
                        onChange={(e) => setDeliveryNotes(e.target.value)}
                        placeholder={
                          fulfillmentType === 'delivery'
                            ? 'Landmark, call on arrival, extra napkins...'
                            : 'Pickup time or extra sugar packets...'
                        }
                        className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] placeholder:text-[#B5ABA0]/60 border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
                      />
                    </div>

                    <p className="text-xs text-[#B5ABA0] pt-1">
                      Payment:{' '}
                      <span className="text-[#F4EEE6] font-medium">
                        {fulfillmentType === 'delivery'
                          ? 'Cash on delivery (pay rider at your door)'
                          : 'Pay at the counter when you pick up'}
                      </span>
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Footer Totals & Submit */}
            {items.length > 0 && (
              <div className="px-6 py-5 border-t border-[#332E28] bg-[#141210] space-y-3">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#B5ABA0]">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatMoney(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#B5ABA0]">
                    <span>{fulfillmentType === 'delivery' ? 'Delivery fee' : 'Pickup'}</span>
                    <span className="tabular-nums">
                      {deliveryFee === 0 ? 'Free' : formatMoney(deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#F4EEE6] pt-2 border-t border-[#332E28]">
                    <span>Total</span>
                    <span className="tabular-nums text-[#D4A359]">{formatMoney(total)}</span>
                  </div>
                </div>

                {formError && (
                  <p role="alert" className="text-xs text-[#E88B81] leading-snug">
                    {formError}
                  </p>
                )}

                {!storeSettings.acceptingOrders && (
                  <p className="text-xs text-[#E6B873]">
                    Ordering is currently paused by the cafe.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !storeSettings.acceptingOrders}
                  className="w-full py-3 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {submitting
                    ? 'Submitting Order...'
                    : user
                      ? `Place Order · ${formatMoney(total)}`
                      : `Sign in & Place Order · ${formatMoney(total)}`}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
