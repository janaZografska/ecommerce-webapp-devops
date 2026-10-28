import React from 'react';
import ReactDOM from 'react-dom';
import {Simulate} from 'react-dom/test-utils';
import {MemoryRouter, Route} from 'react-router-dom';
import App from './App';
import {getCurrentUser, getAllProducts, addMoney} from '../util/APIUtils';
import {cartKey} from '../products/cartState';
import {ACCESS_TOKEN} from '../constants';

jest.mock('../util/APIUtils', () => ({getCurrentUser: jest.fn(), getAllProducts: jest.fn(), addMoney: jest.fn()}));
jest.mock('../common/AppHeader', () => props => <button id="logout" onClick={() => props.onLogout()}>Logout</button>);
jest.mock('../common/LoadingIndicator', () => () => <p>Loading</p>);
jest.mock('../user/login/Login', () => props => <button id="login" onClick={props.onLogin}>Login</button>);
jest.mock('../user/signup/Signup', () => () => null);
jest.mock('../user/profile/Profile', () => () => <p>Profile</p>);
jest.mock('antd', () => {
 const Layout = props => <div>{props.children}</div>;
 Layout.Content = Layout;
 const Form = props => <form onSubmit={props.onSubmit}>{props.children}</form>;
 Form.Item = Layout;
 return {Layout, Form, Input: ({size, ...props}) => <input {...props} />,
  Button: ({htmlType, type, size, ...props}) => <button type={htmlType || 'button'} {...props} />,
  notification: {config: jest.fn(), success: jest.fn(), error: jest.fn(), warning: jest.fn()}};
});
const alice = {id: 1, username: 'alice', name: 'Alice'};
const bob = {id: 2, username: 'bob', name: 'Bob'};
const product = {productId: 1, productName: 'Book', productPrice: 12};
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
let container, history, app, storage;
function mount(path = '/') {
 ReactDOM.render(<MemoryRouter initialEntries={[path]}><Route render={props => {
  history = props.history;
  return <App wrappedComponentRef={instance => { app = instance; }} />;
 }} /></MemoryRouter>, container);
}
function click(text) { Simulate.click(Array.from(container.querySelectorAll('button')).find(button => button.textContent === text)); }
beforeEach(() => {
 jest.clearAllMocks();
 container = document.createElement('div');
 storage = {};
 global.localStorage = {getItem: key => storage[key] || null,
  setItem: (key, value) => { storage[key] = value; }, removeItem: key => { delete storage[key]; }};
 localStorage.setItem(ACCESS_TOKEN, 'alice-token');
 getCurrentUser.mockImplementation(() => Promise.resolve(alice));
 getAllProducts.mockImplementation(() => Promise.resolve([product]));
});
afterEach(() => ReactDOM.unmountComponentAtNode(container));

test('catalog additions reach the protected cart, persist on refresh and remain isolated after logout/login', async () => {
 mount(); await flush();
 click('Add to Cart'); click('Add to Cart');
 history.push('/poll/new');
 expect(container.textContent).toContain('Total quantity: 2');
 expect(container.textContent).toContain('Total price: 24.00');
 expect(JSON.parse(localStorage.getItem(cartKey(1)))[0].quantity).toBe(2);
 ReactDOM.unmountComponentAtNode(container);
 mount('/poll/new'); await flush();
 expect(container.textContent).toContain('Total quantity: 2');
 click('Logout'); history.push('/poll/new');
 expect(history.location.pathname).toBe('/login');
 getCurrentUser.mockImplementation(() => Promise.resolve(bob));
 localStorage.setItem(ACCESS_TOKEN, 'bob-token'); click('Login'); await flush();
 history.push('/poll/new');
 expect(container.textContent).toContain('Your cart is empty.');
 expect(JSON.parse(localStorage.getItem(cartKey(1)))[0].quantity).toBe(2);
});

test('a current-user response arriving after logout cannot restore authentication', async () => {
 mount(); await flush();
 let resolveUser;
 getCurrentUser.mockImplementation(() => new Promise(resolve => { resolveUser = resolve; }));
 app.loadCurrentUser(); app.handleLogout();
 resolveUser(alice); await flush();
 history.push('/poll/new');
 expect(history.location.pathname).toBe('/login');
 expect(app.state.currentUser).toBe(null);
});

test('expired credentials clear authentication and visible cart without deleting persisted items', async () => {
 mount(); await flush(); click('Add to Cart');
 getCurrentUser.mockImplementation(() => Promise.reject({status: 401}));
 app.loadCurrentUser(); await flush();
 expect(app.state.currentUser).toBe(null);
 expect(app.state.cart).toEqual([]);
 expect(localStorage.getItem(ACCESS_TOKEN)).toBe(null);
 expect(JSON.parse(localStorage.getItem(cartKey(1)))).toHaveLength(1);
});

test('guest product browsing works and adding requires login', async () => {
 localStorage.removeItem(ACCESS_TOKEN);
 getCurrentUser.mockImplementation(() => Promise.reject({status: 401}));
 mount(); await flush();
 expect(container.textContent).toContain('Book');
 click('Add to Cart'); expect(history.location.pathname).toBe('/login');
});

test('PrivateRoute forwards wallet route params, history and logout callback', async () => {
 addMoney.mockImplementation(() => Promise.reject({status: 401}));
 mount('/users/alice/wallet'); await flush();
 expect(container.querySelector('input[name="username"]').value).toBe('alice');
 const amount = container.querySelector('input[name="amount"]');
 Simulate.change(amount, {target: {name: 'amount', value: '10'}});
 Simulate.submit(container.querySelector('form')); await flush();
 expect(addMoney).toHaveBeenCalledWith({username: 'alice', amount: '10'});
 expect(history.location.pathname).toBe('/login');
 expect(localStorage.getItem(ACCESS_TOKEN)).toBe(null);
});

test('wallet username follows route changes and successful submission navigates to the matching profile', async () => {
 addMoney.mockImplementation(() => Promise.resolve({success: true}));
 mount('/users/bob/wallet'); await flush();
 history.push('/users/alice/wallet');
 expect(container.querySelector('input[name="username"]').value).toBe('alice');
 Simulate.change(container.querySelector('input[name="amount"]'), {target: {name: 'amount', value: '10'}});
 Simulate.submit(container.querySelector('form')); await flush();
 expect(addMoney).toHaveBeenCalledWith({username: 'alice', amount: '10'});
 expect(history.location.pathname).toBe('/users/alice');
});

test('batched logout does not crash a pending cart persistence callback', async () => {
 mount(); await flush();
 ReactDOM.unstable_batchedUpdates(() => {
  app.updateCart(items => items.concat({...product, quantity: 1}));
  app.handleLogout();
 });
 expect(app.state.currentUser).toBe(null);
 expect(app.state.cart).toEqual([]);
});
