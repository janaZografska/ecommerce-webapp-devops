import React from 'react';
import ReactDOM from 'react-dom';
import {Simulate} from 'react-dom/test-utils';
import {MemoryRouter} from 'react-router-dom';
import Cart from './cart';
import {addItem, changeQuantity} from './cartState';
jest.mock('antd', () => ({Button: props => <button {...props} />}));
test('cart controls update totals, remove products and show the empty state', () => {
 const container = document.createElement('div');
 const product = {productId: 1, productName: 'Book', productPrice: 12};
 class Harness extends React.Component {
  state = {items: addItem([], product)};
  render() { return <MemoryRouter><Cart items={this.state.items}
   onQuantity={(id, delta) => this.setState(state => ({items: changeQuantity(state.items, id, delta)}))}
   onRemove={id => this.setState(state => ({items: state.items.filter(item => item.productId !== id)}))} /></MemoryRouter>; }
 }
 ReactDOM.render(<Harness />, container);
 expect(container.textContent).toContain('Total price: 12.00');
 Simulate.click(container.querySelector('[aria-label="Increase Book"]'));
 expect(container.textContent).toContain('Total quantity: 2');
 expect(container.textContent).toContain('Total price: 24.00');
 Simulate.click(container.querySelector('[aria-label="Decrease Book"]'));
 expect(container.textContent).toContain('Total quantity: 1');
 const remove = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Remove');
 Simulate.click(remove);
 expect(container.textContent).toContain('Your cart is empty.');
 ReactDOM.unmountComponentAtNode(container);
});
