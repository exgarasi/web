export const MAX_CART_ITEM_QUANTITY = 20;

export function getCartItemQuantityLimit(stock: number): number {
  if (!Number.isFinite(stock) || stock <= 0) return 0;
  return Math.min(Math.floor(stock), MAX_CART_ITEM_QUANTITY);
}

export function isValidCartItemQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_CART_ITEM_QUANTITY;
}
