export const cartKey = user => 'my-store-cart-v1:' + user;
export function readCart(user) {
    try {
        const items = JSON.parse(localStorage.getItem(cartKey(user)) || '[]');
        if (!Array.isArray(items)) return [];
        return items.filter(item => item && Number.isSafeInteger(item.productId) &&
            typeof item.productName === 'string' && Number.isSafeInteger(item.quantity) && item.quantity > 0)
            .reduce((cart, item) => {
                if (!cart.some(existing => existing.productId === item.productId)) cart.push({
                    ...item, productPrice: typeof item.productPrice === 'number' &&
                        Number.isFinite(item.productPrice) && item.productPrice >= 0 ? item.productPrice : null
                });
                return cart;
            }, []);
    } catch (error) { return []; }
}
export function saveCart(user, items) {
    try { localStorage.setItem(cartKey(user), JSON.stringify(items)); return true; }
    catch (error) { return false; }
}
export function addItem(items, product) {
    const found = items.some(item => item.productId === product.productId);
    return found ? items.map(item => item.productId === product.productId ?
        {...item, quantity: Math.min(Number.MAX_SAFE_INTEGER, item.quantity + 1)} : item) :
        items.concat({...product, quantity: 1});
}
export function changeQuantity(items, id, delta) {
    return items.map(item => item.productId === id ?
        {...item, quantity: Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, item.quantity + delta))} : item);
}
export function cartTotals(items) {
    return items.reduce((total, item) => ({quantity: total.quantity + item.quantity,
        price: total.price + (typeof item.productPrice === 'number' ? item.productPrice * item.quantity : 0),
        missingPrice: total.missingPrice || typeof item.productPrice !== 'number'
    }), {quantity: 0, price: 0, missingPrice: false});
}
