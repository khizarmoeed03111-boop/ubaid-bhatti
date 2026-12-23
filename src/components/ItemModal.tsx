import { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { formatMoney } from '../data/defaultMenu';
import type { CartItem, DrinkSize, MenuItem, MilkOption } from '../types';
import { SafeImage } from './SafeImage';

interface ItemModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onAddToCart: (cartItem: CartItem) => void;
}

const MILK_OPTIONS: { label: MilkOption; delta: number }[] = [
  { label: 'Whole Milk', delta: 0 },
  { label: 'Oat Milk', delta: 150 },
  { label: 'Almond Milk', delta: 150 },
  { label: 'No Milk', delta: 0 },
];

export function ItemModal({ item, onClose, onAddToCart }: ItemModalProps) {
  const [size, setSize] = useState<DrinkSize>('Regular');
  const [milk, setMilk] = useState<MilkOption>('Whole Milk');
  const [extraShot, setExtraShot] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!item) return;
    setSize('Regular');
    setMilk(item.category === 'Bakery' ? 'No Milk' : item.id === 'iced-oat-matcha' ? 'Oat Milk' : 'Whole Milk');
    setExtraShot(false);
    setQuantity(1);
    setNotes('');
  }, [item]);

  if (!item) return null;

  const isBakery = item.category === 'Bakery';
  const sizeDelta = !isBakery && size === 'Large' ? 120 : 0;
  const milkDelta = isBakery ? 0 : MILK_OPTIONS.find((m) => m.label === milk)?.delta || 0;
  const shotDelta = !isBakery && extraShot ? 180 : 0;
  const unitPrice = Math.round(item.price + sizeDelta + milkDelta + shotDelta);
  const lineTotal = unitPrice * quantity;

  const handleConfirm = () => {
    const cleanNotes = notes.trim().slice(0, 120);
    const cartKey = `${item.id}|${size}|${milk}|${extraShot ? '1' : '0'}|${cleanNotes}`;
    onAddToCart({
      cartKey,
      menuItemId: item.id,
      name: item.name,
      category: item.category,
      imageUrl: item.imageUrl,
      size: isBakery ? 'Regular' : size,
      milk: isBakery ? 'No Milk' : milk,
      extraShot: isBakery ? false : extraShot,
      unitPrice,
      quantity,
      notes: cleanNotes,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#1D1A17] border border-[#332E28] overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch overflow-y-auto">
          <div className="sm:col-span-5 bg-[#26221E] relative min-h-[220px]">
            <SafeImage
              src={item.imageUrl}
              alt={item.name}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="sm:col-span-7 p-6 flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#B5ABA0] mb-1">
                  {item.category}
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {item.prepMinutes} min
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span className="tabular-nums">{item.calories} kcal</span>
                </p>
                <h2
                  id="item-modal-title"
                  className="font-display text-3xl font-semibold text-[#F4EEE6] leading-tight"
                >
                  {item.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close item details"
                className="p-2 text-[#B5ABA0] hover:text-[#F4EEE6] transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#B5ABA0] leading-relaxed">{item.description}</p>

            {!isBakery && (
              <>
                <div className="pt-4 border-t border-[#332E28]">
                  <p className="text-xs font-medium text-[#F4EEE6] mb-2.5">Cup Size</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Regular', 'Large'] as DrinkSize[]).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setSize(option)}
                        className={`px-3 py-2.5 text-sm border transition-colors text-left flex items-center justify-between ${
                          size === option
                            ? 'border-[#D4A359] bg-[#D4A359] text-[#141210] font-semibold'
                            : 'border-[#332E28] bg-[#26221E] text-[#F4EEE6] hover:border-[#B5ABA0]/50'
                        }`}
                      >
                        <span className="whitespace-nowrap">{option}</span>
                        <span className="tabular-nums text-xs opacity-90">
                          {option === 'Large' ? '+Rs. 120' : 'Included'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#F4EEE6] mb-2.5">Milk Preference</p>
                  <div className="grid grid-cols-2 gap-2">
                    {MILK_OPTIONS.map((option) => (
                      <button
                        key={option.label}
                        type="button"
                        onClick={() => setMilk(option.label)}
                        className={`px-3 py-2 text-xs font-medium border transition-colors text-left flex items-center justify-between ${
                          milk === option.label
                            ? 'border-[#D4A359] bg-[#D4A359]/15 text-[#D4A359]'
                            : 'border-[#332E28] bg-[#26221E] text-[#F4EEE6] hover:border-[#B5ABA0]/50'
                        }`}
                      >
                        <span className="whitespace-nowrap">{option.label}</span>
                        <span className="tabular-nums text-[#B5ABA0]">
                          {option.delta > 0 ? `+${formatMoney(option.delta)}` : 'Rs. 0'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between py-2.5 border-y border-[#332E28] cursor-pointer text-sm">
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={extraShot}
                      onChange={(e) => setExtraShot(e.target.checked)}
                      className="w-4 h-4 accent-[#D4A359]"
                    />
                    <span className="text-[#F4EEE6]">Add extra espresso shot</span>
                  </span>
                  <span className="tabular-nums text-xs text-[#B5ABA0]">+Rs. 180</span>
                </label>
              </>
            )}

            <div>
              <label htmlFor="item-notes" className="block text-xs font-medium text-[#F4EEE6] mb-1.5">
                Order Note (optional)
              </label>
              <input
                id="item-notes"
                type="text"
                maxLength={120}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isBakery ? 'e.g. Warmed lightly' : 'e.g. Half sweet, extra hot'}
                className="w-full px-3 py-2 text-sm bg-[#141210] text-[#F4EEE6] placeholder:text-[#B5ABA0]/60 border border-[#332E28] focus:outline-none focus:border-[#D4A359]"
              />
            </div>

            <div className="pt-2 flex items-center gap-3 mt-auto">
              <div className="flex items-center border border-[#332E28] bg-[#26221E]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="p-2.5 text-[#F4EEE6] hover:bg-[#332E28] transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-9 text-center text-sm font-medium tabular-nums text-[#F4EEE6]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(12, q + 1))}
                  aria-label="Increase quantity"
                  className="p-2.5 text-[#F4EEE6] hover:bg-[#332E28] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleConfirm}
                className="flex-1 px-5 py-2.5 bg-[#D4A359] text-[#141210] text-sm font-semibold hover:bg-[#E0B470] transition-colors flex items-center justify-between whitespace-nowrap"
              >
                <span>Add to Bag</span>
                <span className="tabular-nums">{formatMoney(lineTotal)}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
