import { Routes } from '@angular/router';
import type { TypedRoute } from '@angx/ng-typed-routes';
import { Home } from './home';
import type { Observable } from 'rxjs';
import type { Thing } from './models';

export const routes: Routes = [
  // Query param names are any string; the emitted codec must quote the ones
  // that are not identifiers, or routes.gen.ts does not parse.
  {
    path: 'list',
    component: Home,
  } satisfies TypedRoute<{ query: { 'per-page'?: number; 'x y'?: boolean; ok?: number } }>,

  // Types declared in a .d.ts are names, not shapes: expanding them emits their
  // members plus helper types that nothing imports.
  { path: 'when', component: Home } satisfies TypedRoute<{ data: { at: Date; tags: Set<string> } }>,

  // Neither a type from the user's own code nor one from an installed package
  // can be referenced from routes.gen.ts.
  { path: 'thing', component: Home } satisfies TypedRoute<{ data: { thing: Thing } }>,
  { path: 'stream', component: Home } satisfies TypedRoute<{ data: { stream: Observable<number> } }>,

  // An inline object type still inlines.
  { path: 'inline', component: Home } satisfies TypedRoute<{ data: { title: string; n: number } }>,

  // Angular rejects a route with neither 'path' nor 'matcher'.
  { component: Home },

  { path: 'lazy', loadComponent: () => import('./home').then((m) => m.Home) },
  { path: 'u/:user-id', component: Home },
  { path: 'deep', component: Home, children: [{ path: 'a', children: [{ path: 'b', children: [{ path: ':c', component: Home }] }] }] },
  { path: '**', component: Home, children: [{ path: 'unreachable', component: Home }] },
];
