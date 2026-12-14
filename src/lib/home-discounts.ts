import type { OfferCandidate, OfferSource } from '@/lib/amazing-offers'

/** Rank the bounded homepage candidate pool using the card's resolved sale.
 * Base-column discounts alone miss variant-only offers and can advertise an
 * overridden discount that no longer exists. Do not change checkout pricing.
 * Stable ties retain the query's newest-first order.
 */
export function selectHomeDiscounts<T extends OfferSource>(
   candidates: readonly OfferCandidate<T>[],
   limit = 12
): OfferCandidate<T>[] {
   return candidates
      .filter(
         ({ sale }) =>
            sale.isAvailable &&
            sale.stock > 0 &&
            sale.price > 0 &&
            sale.discount > 0
      )
      .toSorted(
         (a, b) =>
            b.sale.discount / b.sale.price - a.sale.discount / a.sale.price
      )
      .slice(0, limit)
}
