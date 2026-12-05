import type { Route } from '@angular/router';
import {
  INDEX_KEY,
  avoidReserved,
  joinPattern,
  segmentToKey,
  splitSegments,
} from './naming';
import { route, type RouteDef } from './types';

/**
 * Zero-codegen mode.
 *
 * `defineRoutes()` is an identity function with a `const` type parameter: it
 * keeps the literal types of your routes array without `as const` (which
 * would make the array `readonly` and therefore not assignable to Angular's
 * `Routes`). `typedRoutes()` then builds the same tree the generator would
 * emit, typed from those literals.
 *
 * ```ts
 * export const appRoutes = defineRoutes([
 *   { path: '', component: Home },
 *   { path: 'users', children: [{ path: ':id', component: UserDetail }] },
 * ]);
 * export const routes = typedRoutes(appRoutes);
 * routes.users.$id.path({ id: '1' }); // '/users/1'
 * ```
 *
 * Limits compared to the generator: `loadChildren` modules are not followed,
 * query/data declarations are not visible to the type system, and named
 * outlets are skipped.
 */
export function defineRoutes<const T extends Route[]>(routes: T): T {
  return routes;
}

type Simplify<T> = { [K in keyof T]: T[K] } & {};
type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void
  ? I
  : never;

/*
 * Type-level mirror of naming.ts.
 *
 * `TypedTree` (the type) and `typedRoutes()` (the runtime) must agree on every
 * key. Where they disagree the compiler accepts `routes.foo` for a property
 * that is `undefined` at runtime -- precisely the failure this package exists
 * to prevent -- so these types track `camelCase`, `sanitizeIdentifier` and
 * `avoidReserved` character for character.
 */
type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
type Lower =
  | 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'k' | 'l' | 'm'
  | 'n' | 'o' | 'p' | 'q' | 'r' | 's' | 't' | 'u' | 'v' | 'w' | 'x' | 'y' | 'z';
type Alnum = Lower | Uppercase<Lower> | Digit;
type IdentChar = Alnum | '_' | '$';
type Sep = '-' | '_' | '.' | ' ' | '\t' | '\n' | '\r';

/** Mirrors `sanitizeIdentifier`'s character replacement. */
type SanitizeChars<S extends string> = S extends `${infer H}${infer T}`
  ? `${H extends IdentChar ? H : '_'}${SanitizeChars<T>}`
  : '';

/** Mirrors `sanitizeIdentifier`: replace, then guard against empty and leading digits. */
type SanitizeIdentifier<S extends string> = SanitizeChars<S> extends ''
  ? '_'
  : SanitizeChars<S> extends `${Digit}${string}`
    ? `_${SanitizeChars<S>}`
    : SanitizeChars<S>;

type StripSeps<S extends string> = S extends `${Sep}${infer R}` ? StripSeps<R> : S;

/**
 * Mirrors `camelCase`: a run of separators is dropped and the character after
 * it uppercased, but only when that character is alphanumeric -- otherwise the
 * separators stay and `SanitizeChars` turns them into underscores, exactly as
 * the runtime regex leaves them.
 */
type Camel<S extends string> = S extends `${infer H}${infer T}`
  ? H extends Sep
    ? StripSeps<T> extends `${infer N}${infer R}`
      ? N extends Alnum
        ? `${Uppercase<N>}${Camel<R>}`
        : `${H}${Camel<T>}`
      : `${H}${Camel<T>}`
    : `${H}${Camel<T>}`
  : '';

/** Mirrors `paramNameOf`'s trailing `)` strip. */
type StripTrailingParen<S extends string> = S extends `${infer A})` ? A : S;

/** Mirrors `segmentToKey`. */
type SegKey<S extends string> = S extends `:${infer N}`
  ? `$${SanitizeIdentifier<StripTrailingParen<N>>}`
  : SanitizeIdentifier<Camel<S>>;

/** Mirrors `RESERVED_KEYS` / `avoidReserved`. */
type Reserved = 'pattern' | 'paramNames' | 'outlet' | 'path' | 'queryCodec' | 'ɵquery' | 'ɵdata';
type Key<S extends string> = SegKey<S> extends Reserved ? `${SegKey<S>}_` : SegKey<S>;

type Join<Prefix extends string, Seg extends string> = Prefix extends '/' ? `/${Seg}` : `${Prefix}/${Seg}`;

/** Mirrors `splitSegments`: empty segments are dropped, so `'/a'` and `'a/'` are just `['a']`. */
type Split<P extends string> = P extends `${infer A}/${infer B}`
  ? A extends ''
    ? Split<B>
    : [A, ...Split<B>]
  : P extends ''
    ? []
    : [P];

type ChildrenOf<R> = R extends { readonly children: infer C extends readonly unknown[] }
  ? C extends readonly []
    ? never
    : C
  : never;

type Nest<Segs extends readonly string[], Prefix extends string, R> = Segs extends [
  infer Head extends string,
  ...infer Rest extends string[],
]
  ? Rest extends []
    ? {
        [K in Key<Head>]: RouteDef<Join<Prefix, Head>> &
          ([ChildrenOf<R>] extends [never] ? {} : TypedTree<ChildrenOf<R>, Join<Prefix, Head>>);
      }
    : { [K in Key<Head>]: Nest<Rest, Join<Prefix, Head>, R> }
  : {};

type RouteEntry<R, Prefix extends string> = R extends { readonly outlet: string }
  ? {}
  : R extends { readonly redirectTo: unknown }
    ? {}
    : R extends { readonly path: infer P extends string }
      ? P extends '**'
        ? {}
        : P extends ''
          ? [ChildrenOf<R>] extends [never]
            ? Prefix extends ''
              ? { [K in typeof INDEX_KEY]: RouteDef<'/'> }
              : {} // the parent route already is this URL
            : TypedTree<ChildrenOf<R>, Prefix>
          : Nest<Split<P>, Prefix, R>
      : {};

/** The route tree type inferred from a literal routes array. */
export type TypedTree<T extends readonly unknown[], Prefix extends string = ''> = Simplify<
  UnionToIntersection<T[number] extends infer R ? (R extends object ? RouteEntry<R, Prefix> : never) : never>
>;

/** Builds the typed route tree at runtime from a routes array created with `defineRoutes()`. */
export function typedRoutes<const T extends readonly Route[]>(routes: T): TypedTree<T> {
  return buildTree(routes, '') as TypedTree<T>;
}

interface Node {
  pattern?: string;
  children: Map<string, Node>;
}

function buildTree(routes: readonly Route[], prefix: string): Record<string, unknown> {
  const root: Node = { children: new Map() };
  collect(routes, prefix, root);
  return materialize(root);
}

function collect(routes: readonly Route[], prefix: string, parent: Node): void {
  for (const r of routes) {
    if (r.outlet !== undefined || r.redirectTo !== undefined) continue;
    const path = r.path;
    if (path === undefined || path === '**') continue;
    const segments = splitSegments(path);
    if (segments.length === 0) {
      if (r.children && r.children.length > 0) {
        collect(r.children, prefix, parent);
      } else if (prefix === '') {
        child(parent, INDEX_KEY).pattern = '/';
      }
      continue;
    }
    let node = parent;
    let pattern = prefix;
    for (const segment of segments) {
      node = child(node, avoidReserved(segmentToKey(segment)));
      pattern = joinPattern(pattern, segment);
    }
    node.pattern = pattern;
    if (r.children && r.children.length > 0) {
      collect(r.children, pattern, node);
    }
  }
}

function child(parent: Node, key: string): Node {
  let node = parent.children.get(key);
  if (!node) {
    node = { children: new Map() };
    parent.children.set(key, node);
  }
  return node;
}

function materialize(node: Node): Record<string, unknown> {
  const children: Record<string, unknown> = {};
  for (const [key, c] of node.children) {
    children[key] = c.pattern === undefined ? materialize(c) : route(c.pattern, materialize(c));
  }
  return children;
}
