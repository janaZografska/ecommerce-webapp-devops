import {addItem, changeQuantity, cartTotals, readCart, saveCart, cartKey} from './cartState';
const product = {productId: 1, productName: 'Book', productPrice: 12};
let storage;
beforeEach(() => {
 storage = {};
 global.localStorage = {
  getItem: key => storage[key] || null,
  setItem: (key, value) => { storage[key] = value; },
  clear: () => { storage = {}; }
 };
});
test('adds, increments, decreases and totals selected products', () => {
 let cart = addItem([], product); cart = addItem(cart, product);
 expect(cart.length).toBe(1); expect(cartTotals(cart)).toEqual({quantity: 2, price: 24, missingPrice: false});
 cart = changeQuantity(cart, 1, -1); cart = changeQuantity(cart, 1, -1);
 expect(cart[0].quantity).toBe(1);
 expect(cartTotals(cart.filter(item => item.productId !== 1)).quantity).toBe(0);
});
test('persists separately by user and recovers invalid storage', () => {
 const cart = addItem([], product); expect(saveCart(1, cart)).toBe(true);
 expect(readCart(1)).toEqual(cart); expect(readCart(2)).toEqual([]);
 localStorage.setItem(cartKey(1), '{bad'); expect(readCart(1)).toEqual([]);
 localStorage.setItem(cartKey(1), '[null, {"quantity":-1}]'); expect(readCart(1)).toEqual([]);
});
test('handles missing prices', () => {
 expect(cartTotals([{...product, productPrice: null, quantity: 2}])).toEqual({quantity: 2, price: 0, missingPrice: true});
});
