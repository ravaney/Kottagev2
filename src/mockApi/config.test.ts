import { resolveMockApiMode } from './config';

test('local development defaults to mock data across the local app ports', () => {
  for (const hostname of ['localhost', '127.0.0.1', '[::1]']) expect(resolveMockApiMode(null, 'development', hostname)).toBe(true);
});
test('explicit live choice survives a reload and explicit demo choice works on development previews', () => {
  expect(resolveMockApiMode('disabled', 'development', 'localhost')).toBe(false);
  expect(resolveMockApiMode('enabled', 'development', 'preview.example.com')).toBe(true);
  expect(resolveMockApiMode(null, 'development', 'preview.example.com')).toBe(false);
});
test('production never serves mock data and tests remain opt-in', () => {
  expect(resolveMockApiMode('enabled', 'production', 'localhost')).toBe(false);
  expect(resolveMockApiMode(null, 'test', 'localhost')).toBe(false);
});
