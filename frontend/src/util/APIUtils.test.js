import {getAllProducts, checkEmailAvailability, login, addMoney} from './APIUtils';
beforeEach(() => {
 global.localStorage = {getItem: () => null};
 global.Headers = class { constructor(values) { this.values = values; } append(key, value) { this.values[key] = value; } };
 global.fetch = jest.fn(() => Promise.resolve({ok: true, status: 200, text: () => Promise.resolve('[]')}));
});
test('products use the same-origin proxy and no response-only CORS request header', async () => {
 await getAllProducts();
 expect(fetch.mock.calls[0][0]).toBe('/api/products');
 expect(fetch.mock.calls[0][1].method).toBe('GET');
 expect(fetch.mock.calls[0][1].headers.values['Access-Control-Allow-Origin']).toBeUndefined();
});
test('availability encodes email query characters', async () => {
 await checkEmailAvailability('alice+shop@example.test');
 expect(fetch.mock.calls[0][0]).toBe('/api/user/checkEmailAvailability?email=alice%2Bshop%40example.test');
});
test('non-JSON authentication errors retain HTTP status', async () => {
 fetch.mockImplementation(() => Promise.resolve({ok: false, status: 401, text: () => Promise.resolve('<html>Unauthorized</html>')}));
 try { await login({usernameOrEmail: 'alice', password: 'example'}); throw new Error('Expected rejection'); }
 catch (error) { expect(error.status).toBe(401); }
});

test('HTML with a successful status is rejected instead of becoming application state', async () => {
 fetch.mockImplementation(() => Promise.resolve({ok: true, status: 200, text: () => Promise.resolve('<html>App</html>')}));
 expect.assertions(1);
 try { await getAllProducts(); } catch (error) { expect(error.message).toContain('unexpected response'); }
});
test('wallet uses the authenticated API path with an encoded username', async () => {
 global.localStorage = {getItem: () => 'test-token'};
 await addMoney({username: 'alice+shop', amount: '10'});
 expect(fetch.mock.calls[0][0]).toBe('/api/users/alice%2Bshop/addMoney');
 expect(fetch.mock.calls[0][1].headers.values.Authorization).toBe('Bearer test-token');
 expect(fetch.mock.calls[0][1].body).toBe('"10"');
});
