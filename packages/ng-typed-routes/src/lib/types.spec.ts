import { describe, expect, it } from 'vitest';
import { DefaultUrlSerializer } from '@angular/router';
import { buildPath, decodeQueryValue, extractOutlet, extractParamNames, meta, route } from './types';
import { defineRoutes, typedRoutes } from './infer';

describe('route()', () => {
  it('exposes pattern, param names and children', () => {
    const r = route('/users/:id', { orders: route('/users/:id/orders') });
    expect(r.pattern).toBe('/users/:id');
    expect(r.paramNames).toEqual(['id']);
    expect(r.outlet).toBeUndefined();
    expect(r.orders.pattern).toBe('/users/:id/orders');
  });

  it('builds paths and encodes values', () => {
    const r = route('/users/:id/orders/:orderId');
    expect(r.path({ id: 1, orderId: 'a/b' })).toBe('/users/1/orders/a%2Fb');
    expect(route('/').path()).toBe('/');
    expect(route('/about').path()).toBe('/about');
  });

  it('throws on missing params at runtime', () => {
    const r = route('/users/:id');
    expect(() => buildPath(r.pattern, {})).toThrow(/Missing value for param ':id'/);
  });

  it('understands named-outlet patterns', () => {
    const r = route('/users/:id/(aux:chat/:room)');
    expect(extractOutlet(r.pattern)).toBe('aux');
    expect(extractParamNames(r.pattern)).toEqual(['id', 'room']);
    expect(r.path({ id: '1', room: 'x y' })).toBe('/users/1/(aux:chat/x%20y)');
    expect(route('/(aux:chat)').path()).toBe('/(aux:chat)');
  });

  it('encodes parens in param values, which delimit outlet groups in Angular URLs', () => {
    const r = route('/users/:id');
    expect(r.path({ id: 'a(b' })).toBe('/users/a%28b');
    expect(r.path({ id: 'a)b' })).toBe('/users/a%29b');
    expect(route('/(aux:chat/:room)').path({ room: 'a(b)c' })).toBe('/(aux:chat/a%28b%29c)');
  });

  it('builds paths Angular can parse back to the same value', () => {
    // Unencoded, '/users/a(b' makes parseUrl throw and '/users/a)b' silently
    // parses as '/users/a', so navigate() went somewhere else entirely.
    const serializer = new DefaultUrlSerializer();
    const r = route('/users/:id');
    for (const value of ['a(b', 'a)b', 'a;b', 'a/b', 'a b', 'a?b', 'a#b', '(', ')']) {
      const url = r.path({ id: value });
      const tree = serializer.parse(url);
      expect(tree.root.children['primary'].segments.map((seg) => seg.path)).toEqual(['users', value]);
    }
  });

  it('meta() carries only the codec at runtime', () => {
    expect(meta<{ query: { tab?: string } }>()).toEqual({});
    expect(route('/x', {}, meta<{ query: { page?: number } }>({ page: 'number' })).queryCodec).toEqual({ page: 'number' });
  });

  it('decodeQueryValue parses by kind', () => {
    expect(decodeQueryValue('number', '3')).toBe(3);
    expect(decodeQueryValue('number', 'x')).toBeUndefined();
    expect(decodeQueryValue('boolean', 'true')).toBe(true);
    expect(decodeQueryValue('boolean', 'false')).toBe(false);
    expect(decodeQueryValue('boolean', 'maybe')).toBeUndefined();
    expect(decodeQueryValue('string[]', 'a')).toEqual(['a']);
    expect(decodeQueryValue('number[]', ['1', 'x', '2'])).toEqual([1, 2]);
    expect(decodeQueryValue(undefined, 'raw')).toBe('raw');
    expect(decodeQueryValue('number', undefined)).toBeUndefined();
  });
});

describe('typedRoutes() (zero-codegen mode)', () => {
  const appRoutes = defineRoutes([
    { path: '', children: [] },
    { path: 'about-us', children: [] },
    { path: 'users', children: [{ path: '', children: [] }, { path: ':id', children: [{ path: 'orders', children: [] }] }] },
    { path: 'admin/settings', children: [] },
    { path: 'chat', outlet: 'aux', children: [] },
    { path: 'old', redirectTo: 'about-us' },
    { path: '**', children: [] },
  ]);
  const routes = typedRoutes(appRoutes);

  it('mirrors the generator naming rules', () => {
    expect(routes.index.pattern).toBe('/');
    expect(routes.aboutUs.pattern).toBe('/about-us');
    expect(routes.users.pattern).toBe('/users');
    expect(routes.users.$id.pattern).toBe('/users/:id');
    expect(routes.users.$id.orders.pattern).toBe('/users/:id/orders');
    expect(routes.admin.settings.pattern).toBe('/admin/settings');
    expect(routes.users.$id.orders.path({ id: 3 })).toBe('/users/3/orders');
  });

  it('skips wildcards, redirects and named outlets', () => {
    const keys = Object.keys(routes);
    expect(keys).toEqual(['index', 'aboutUs', 'users', 'admin']);
  });
});

/**
 * The keys below are also asserted at the type level in types.test-d.ts. They
 * have to match: where `TypedTree` and `typedRoutes()` disagree, the compiler
 * accepts `routes.foo` for a property that is `undefined` at runtime.
 */
describe('typedRoutes() keys for awkward segments', () => {
  const appRoutes = defineRoutes([
    { path: 'pattern', children: [] },
    { path: 'path', children: [] },
    { path: 'user_settings', children: [] },
    { path: 'a.b', children: [] },
    { path: 'kebab-case', children: [] },
    { path: 'trailing-', children: [] },
    { path: 'c+d', children: [] },
    { path: '42', children: [] },
    { path: '/leading', children: [] },
    { path: 'slash/', children: [] },
  ]);
  const routes = typedRoutes(appRoutes);

  it('renames reserved keys, camelCases every separator and sanitizes the rest', () => {
    expect(Object.keys(routes)).toEqual([
      'pattern_',
      'path_',
      'userSettings',
      'aB',
      'kebabCase',
      'trailing_',
      'c_d',
      '_42',
      'leading',
      'slash',
    ]);
  });

  it('collapses a run of separators like camelCase does', () => {
    expect(Object.keys(typedRoutes(defineRoutes([{ path: 'a--b', children: [] }])))).toEqual(['aB']);
  });

  it('keeps a reserved key from shadowing the route object it is attached to', () => {
    // Without avoidReserved, `routes.pattern` would be the string '/pattern'.
    expect(routes.pattern_.pattern).toBe('/pattern');
    expect(routes.path_.path()).toBe('/path');
  });

  it('drops empty segments from leading and trailing slashes', () => {
    expect(routes.leading.pattern).toBe('/leading');
    expect(routes.slash.pattern).toBe('/slash');
  });
});
