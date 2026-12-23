import { formatMoney, HERO_IMAGE } from '../data/defaultMenu';
import type { FulfillmentType, StoreSettings } from '../types';
import { SafeImage } from './SafeImage';

interface DeliveryInfoViewProps {
  storeSettings: StoreSettings;
  onStartOrder: (type: FulfillmentType) => void;
}

export function DeliveryInfoView({ storeSettings, onStartOrder }: DeliveryInfoViewProps) {
  return (
    <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16 space-y-16">
      {/* Split Intro */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <p className="text-xs text-[#D4A359] tracking-wide">
            Tariq Road, Karachi · Delivery &amp; Counter Pickup
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#F4EEE6] leading-[1.05] text-balance">
            Fairly priced coffee, brought warm to your door.
          </h1>
          <p className="text-base text-[#B5ABA0] leading-relaxed max-w-xl">
            From our corner bar on Main Tariq Road, every drink at Cafe Corosuel is packed in
            double-walled sleeves and dispatched in insulated carriers across PECHS, Bahadurabad,
            and nearby Karachi blocks.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => onStartOrder('delivery')}
              className="px-6 py-3 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors whitespace-nowrap"
            >
              Order for Delivery
            </button>
            <button
              type="button"
              onClick={() => onStartOrder('pickup')}
              className="px-6 py-3 border border-[#332E28] bg-[#1D1A17] text-[#F4EEE6] text-sm font-medium hover:bg-[#26221E] transition-colors whitespace-nowrap"
            >
              Order Counter Pickup
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 min-h-[300px] lg:min-h-[380px] bg-[#1D1A17] border border-[#332E28] overflow-hidden">
          <SafeImage
            src={HERO_IMAGE}
            alt="Cafe Corosuel espresso bar and morning pastry counter on Tariq Road, Karachi"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Delivery Details Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-y border-[#332E28] divide-y sm:divide-y-0 sm:divide-x divide-[#332E28]">
        <div className="py-7 sm:pr-6">
          <p className="text-xs text-[#B5ABA0] mb-2">Delivery Fee</p>
          <p className="font-display text-3xl font-semibold text-[#F4EEE6] tabular-nums">
            {formatMoney(storeSettings.deliveryFee)}
          </p>
          <p className="text-xs text-[#B5ABA0] mt-1">Flat rate within 6 km of Tariq Road</p>
        </div>
        <div className="py-7 sm:px-6">
          <p className="text-xs text-[#B5ABA0] mb-2">Free Delivery</p>
          <p className="font-display text-3xl font-semibold text-[#F4EEE6] tabular-nums">
            Over {formatMoney(storeSettings.freeDeliveryThreshold)}
          </p>
          <p className="text-xs text-[#B5ABA0] mt-1">Applied automatically at checkout</p>
        </div>
        <div className="py-7 sm:px-6">
          <p className="text-xs text-[#B5ABA0] mb-2">Typical Arrival</p>
          <p className="font-display text-3xl font-semibold text-[#F4EEE6] tabular-nums">
            {storeSettings.etaMinutes} min
          </p>
          <p className="text-xs text-[#B5ABA0] mt-1">Live updates in your Orders tab</p>
        </div>
        <div className="py-7 sm:pl-6">
          <p className="text-xs text-[#B5ABA0] mb-2">Payment Options</p>
          <p className="font-display text-3xl font-semibold text-[#F4EEE6]">Simple &amp; Clear</p>
          <p className="text-xs text-[#B5ABA0] mt-1">Cash on delivery or pay at counter</p>
        </div>
      </section>

      {/* Visit & Contact */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-10">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#F4EEE6] mb-3">
            01. Tariq Road Location
          </h2>
          <p className="text-sm text-[#B5ABA0] leading-relaxed">{storeSettings.address}</p>
          <p className="text-sm text-[#B5ABA0] mt-2">{storeSettings.hoursLabel}</p>
        </div>
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#F4EEE6] mb-3">
            02. Everyday Pricing
          </h2>
          <p className="text-sm text-[#B5ABA0] leading-relaxed">
            Our classic Nescafe foam coffee and house spiced chai both start at Rs. 100, with
            espresso lattes and iced drinks kept affordable for everyday Karachi life.
          </p>
        </div>
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#F4EEE6] mb-3">
            03. Questions or Bulk Orders
          </h2>
          <p className="text-sm text-[#B5ABA0] leading-relaxed">
            Ordering coffee boxes for a study group or office morning in PECHS or Bahadurabad? Call
            our bar directly and we will pack everything fresh.
          </p>
          <p className="text-sm font-medium text-[#D4A359] mt-2 tabular-nums">
            {storeSettings.phone}
          </p>
        </div>
      </section>
    </div>
  );
}
