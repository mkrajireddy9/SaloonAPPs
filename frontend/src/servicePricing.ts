import type { PriceListItem } from "./types";

// Match the booking API: a valid explicit offer wins, otherwise apply the percentage.
export function servicePrice(item: PriceListItem) {
  const offer = item.discountPrice;
  return offer && offer > 0 && offer < item.price
    ? offer
    : Math.round(item.price * (1 - (item.discountPercent || 0) / 100));
}

export type NumericField = "durationMinutes" | "price" | "discountPercent" | "discountPrice";
export type ServiceDraft = PriceListItem & { inputs?: Partial<Record<NumericField, string>> };
export const numericValue = (item: ServiceDraft, field: NumericField) => {
  const entered = item.inputs?.[field];
  if (entered !== undefined) return entered;
  if (field === "discountPrice" && item.discountPercent && item.price > 0)
    return String(Math.round(item.price * (1 - item.discountPercent / 100)));
  if (field === "discountPercent" && !item.discountPercent && item.discountPrice && item.price > item.discountPrice)
    return String(Number(((1 - item.discountPrice / item.price) * 100).toFixed(2)));
  return String(field.startsWith("discount") ? item[field] || "" : item[field] ?? "");
};
export const blankItem = (): ServiceDraft => ({
  inputs: { durationMinutes: "", price: "" },
  name: "",
  durationMinutes: 0,
  price: 0,
  discountPercent: 0,
  discountPrice: 0,
  offerText: "",
  active: true,
});

export function editNumber(item: ServiceDraft, field: NumericField, raw: string): ServiceDraft {
  const inputs = { ...item.inputs, [field]: raw };
  const next = { ...item, inputs, [field]: Number(raw) };
  // Keep one discount source and derive the other field for display.
  if (field === "discountPercent" || field === "discountPrice") {
    const other = field === "discountPercent" ? "discountPrice" : "discountPercent";
    delete inputs[other];
    next[other] = 0;
  }
  return next;
}
