import {unregister} from './registerServiceWorker';
afterEach(() => { delete navigator.serviceWorker; });
test('unregisters only the application offline worker', async () => {
 const remove = jest.fn(() => Promise.resolve(true));
 const scriptURL = new URL('/service-worker.js', window.location.href).href;
 Object.defineProperty(navigator, 'serviceWorker', {configurable: true, value: {
  getRegistration: jest.fn(() => Promise.resolve({active: {scriptURL}, unregister: remove}))
 }});
 await unregister(); expect(remove).toHaveBeenCalledTimes(1);
});
test('does not remove unrelated workers and handles no registration', async () => {
 const remove = jest.fn();
 Object.defineProperty(navigator, 'serviceWorker', {configurable: true, value: {
  getRegistration: jest.fn(() => Promise.resolve({active: {scriptURL: 'https://example.test/other.js'}, unregister: remove}))
 }});
 await unregister(); expect(remove).not.toHaveBeenCalled();
 navigator.serviceWorker.getRegistration.mockImplementation(() => Promise.resolve(undefined));
 await unregister();
});
