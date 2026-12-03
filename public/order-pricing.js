export const pricing = {
  currency: 'BYN',
  cardTotals: [
    30, 56, 84, 112, 125,
    144, 163, 182, 201, 220,
    238, 256, 274, 292, 310,
    328, 346, 364, 382, 400,
  ],
  siteConnection: 30,
  standardDesign: 0,
  customDesignFees: [30, 30, 30, 10],
};

export function calculateOrder(quantity, { customDesign = false, includeSite = false } = {}) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > pricing.cardTotals.length) return null;

  const cards = pricing.cardTotals[quantity - 1];
  const design = customDesign ? (pricing.customDesignFees[quantity - 1] ?? 0) : pricing.standardDesign;
  const site = includeSite ? pricing.siteConnection : 0;
  return { cards, design, site, total: cards + design + site };
}
