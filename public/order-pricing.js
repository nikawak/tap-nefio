export const pricing = {
  currency: 'BYN',
  maxOnlineQuantity: 20,
  cardTiers: [
    { min: 1, unitPrice: 35 },
    { min: 2, unitPrice: 30 },
    { min: 5, unitPrice: 28 },
    { min: 10, unitPrice: 25 },
    { min: 20, unitPrice: 22 },
  ],
  siteConnection: 30,
  standardDesign: 0,
  customDesign: 25,
};

export function calculateOrder(quantity, { customDesign = false, includeSite = false } = {}) {
  if (!Number.isSafeInteger(quantity) || quantity < pricing.cardTiers[0].min || quantity > pricing.maxOnlineQuantity) return null;

  const tier = pricing.cardTiers.findLast(({ min }) => quantity >= min);
  const cards = quantity * tier.unitPrice;
  const design = customDesign ? pricing.customDesign : pricing.standardDesign;
  const site = includeSite ? pricing.siteConnection : 0;
  return { cards, design, site, total: cards + design + site };
}
