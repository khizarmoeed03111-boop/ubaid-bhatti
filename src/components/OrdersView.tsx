import { useEffect, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { formatMoney, ORDER_STATUS_META } from '../data/defaultMenu';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { OrderRecord } from '../types';

interface OrdersViewProps {
  authReady: boolean;
  user: User | null;
  onSignIn: () => Promise<User | null>;
  onBrowseMenu: () => void;
}

const DELIVERY_STEPS = ['pending', 'preparing', 'out_for_delivery', 'completed'] as const;
const PICKUP_STEPS = ['pending', 'preparing', 'ready_for_pickup', 'completed'] as const;

export function OrdersView({ authReady, user, onSignIn, onBrowseMenu }: OrdersViewProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg('');
    const ordersPath = 'orders';
    const q = query(
      collection(db, ordersPath),
      where('customerId', '==', uid),
      limit(25),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: OrderRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setOrders(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        setErrorMsg('Unable to load your orders right now.');
        handleFirestoreError(error, OperationType.LIST, ordersPath);
      },
    );

    return unsubscribe;
  }, [authReady, uid]);

  const handleCancelOrder = async (order: OrderRecord) => {
    if (order.status !== 'pending') return;
    setBusyId(order.id);
    setErrorMsg('');
    const path = `orders/${order.id}`;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      setErrorMsg('This order can no longer be cancelled because the cafe already started it.');
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setBusyId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-20 text-center text-sm text-[#B5ABA0]">
        Loading your account...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-5">
        <p className="text-xs text-[#D4A359] tracking-wide">Customer Order Tracking</p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4EEE6] text-balance leading-[1.06]">
          Sign in to follow your delivery in real time
        </h1>
        <p className="text-sm text-[#B5ABA0] leading-relaxed">
          Your phone number and street address stay private to your account. Sign in with Google to
          view active orders from Cafe Corosuel Tariq Road.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="px-6 py-3 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap"
          >
            Sign in with Google
          </button>
          <button
            type="button"
            onClick={onBrowseMenu}
            className="px-6 py-3 border border-[#332E28] bg-[#1D1A17] text-[#F4EEE6] text-sm font-medium hover:bg-[#26221E] transition-colors whitespace-nowrap"
          >
            Browse Menu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#332E28] pb-6">
        <div>
          <p className="text-xs text-[#D4A359] mb-1">Your Cafe Corosuel History</p>
          <h1 className="font-display text-4xl font-semibold text-[#F4EEE6]">Orders</h1>
        </div>
        <button
          type="button"
          onClick={onBrowseMenu}
          className="px-4 py-2 bg-[#D4A359] text-[#141210] text-xs font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          New Order
        </button>
      </div>

      {errorMsg && (
        <p role="alert" className="text-sm text-[#E88B81]">
          {errorMsg}
        </p>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-[#B5ABA0]">Loading your orders...</div>
      ) : orders.length === 0 ? (
        <div className="py-16 text-center space-y-3 border border-[#332E28] bg-[#1D1A17] px-6">
          <h2 className="font-display text-3xl font-semibold text-[#F4EEE6]">No orders yet</h2>
          <p className="text-sm text-[#B5ABA0] max-w-md mx-auto">
            Once you place a delivery or pickup order from Cafe Corosuel Tariq Road, its live
            preparation and arrival progress will appear here.
          </p>
          <button
            type="button"
            onClick={onBrowseMenu}
            className="mt-3 px-6 py-2.5 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors"
          >
            Explore Menu
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#332E28] border-y border-[#332E28]">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pending;
            const steps = order.fulfillmentType === 'delivery' ? DELIVERY_STEPS : PICKUP_STEPS;
            const currentIndex = steps.indexOf(order.status as never);
            const createdLabel = order.createdAt?.toDate
              ? order.createdAt.toDate().toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })
              : 'Just now';

            return (
              <article key={order.id} className="py-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-[#B5ABA0]">
                      <span className="font-mono text-[#D4A359] tabular-nums">{order.orderNumber}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>{createdLabel}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="capitalize">{order.fulfillmentType}</span>
                    </p>
                    <h2 className="font-display text-2xl font-semibold">
                      <span className={meta.tone}>{meta.label}</span>
                    </h2>
                    <p className="text-sm text-[#B5ABA0]">{meta.description}</p>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-lg font-semibold text-[#F4EEE6] tabular-nums">
                      {formatMoney(order.total)}
                    </p>
                    <p className="text-xs text-[#B5ABA0]">
                      {order.paymentMethod === 'cash_on_delivery'
                        ? 'Cash on delivery'
                        : 'Pay at counter'}
                    </p>
                  </div>
                </div>

                {order.status !== 'cancelled' && (
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {steps.map((stepKey, idx) => {
                      const reached = currentIndex >= idx;
                      const stepMeta = ORDER_STATUS_META[stepKey];
                      return (
                        <div key={stepKey} className="space-y-1.5">
                          <div
                            className={`h-1 w-full ${reached ? 'bg-[#D4A359]' : 'bg-[#332E28]'}`}
                          />
                          <p
                            className={`text-[11px] truncate ${
                              reached ? 'text-[#F4EEE6] font-medium' : 'text-[#B5ABA0]'
                            }`}
                          >
                            {stepMeta.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="text-sm text-[#F4EEE6] space-y-1 pt-1">
                  <p>{order.itemsSummary}</p>
                  {order.fulfillmentType === 'delivery' && order.deliveryAddress && (
                    <p className="text-xs text-[#B5ABA0]">Delivering to: {order.deliveryAddress}</p>
                  )}
                  {order.deliveryNotes && (
                    <p className="text-xs text-[#B5ABA0]">Note: {order.deliveryNotes}</p>
                  )}
                </div>

                {order.status === 'pending' && (
                  <div>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => void handleCancelOrder(order)}
                      className="text-xs font-medium text-[#E88B81] hover:underline disabled:opacity-50"
                    >
                      {busyId === order.id ? 'Cancelling...' : 'Cancel Order'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
