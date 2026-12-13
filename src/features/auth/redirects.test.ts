import { describe, expect, it } from 'vitest';
import { safeNextPath } from './redirects';
import { decideAccess } from './routeGuard';

describe('safeNextPath', () => {
  it('keeps safe same-origin paths', () => {
    expect(safeNextPath('/account')).toBe('/account');
    expect(safeNextPath('/designs/42?tab=front')).toBe('/designs/42?tab=front');
  });
  it('falls back for empty values', () => {
    expect(safeNextPath(null)).toBe('/account');
    expect(safeNextPath('')).toBe('/account');
  });
  it('blocks open-redirect attempts', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)', 'evil.com', '/a\\b', '/x\ny']) {
      expect(safeNextPath(bad)).toBe('/account');
    }
  });
  it('avoids redirect loops through auth pages', () => {
    expect(safeNextPath('/login')).toBe('/account');
    expect(safeNextPath('/signup?next=/x')).toBe('/account');
    expect(safeNextPath('/reset-password#abc')).toBe('/account');
  });
  it('rejects absurdly long values', () => {
    expect(safeNextPath('/' + 'a'.repeat(600))).toBe('/account');
  });
});

describe('decideAccess', () => {
  const base = { pathname: '/account', search: '?tab=1' };
  it('waits while the session is loading', () => {
    expect(decideAccess({ ...base, guard: 'protected', status: 'loading' }).type).toBe('wait');
    expect(decideAccess({ ...base, guard: 'guest-only', status: 'loading' }).type).toBe('wait');
  });
  it('sends anonymous users from protected pages to login with a next parameter', () => {
    const a = decideAccess({ ...base, guard: 'protected', status: 'anonymous' });
    expect(a).toEqual({ type: 'redirect', to: '/login?next=%2Faccount%3Ftab%3D1' });
  });
  it('lets authenticated users into protected pages', () => {
    expect(decideAccess({ ...base, guard: 'protected', status: 'authenticated' }).type).toBe('allow');
  });
  it('reports protected pages as unavailable when auth is not configured', () => {
    expect(decideAccess({ ...base, guard: 'protected', status: 'unconfigured' }).type).toBe('unavailable');
    expect(decideAccess({ ...base, guard: 'guest-only', status: 'unconfigured' }).type).toBe('allow');
  });
  it('bounces signed-in users away from login to a safe target', () => {
    expect(decideAccess({ pathname: '/login', search: '?next=%2Fdesigns%2F1', guard: 'guest-only', status: 'authenticated' })).toEqual({ type: 'redirect', to: '/designs/1' });
    expect(decideAccess({ pathname: '/login', search: '?next=https%3A%2F%2Fevil.com', guard: 'guest-only', status: 'authenticated' })).toEqual({ type: 'redirect', to: '/account' });
    expect(decideAccess({ pathname: '/login', search: '', guard: 'guest-only', status: 'authenticated' })).toEqual({ type: 'redirect', to: '/account' });
  });
  it('shows guest pages to anonymous users', () => {
    expect(decideAccess({ pathname: '/login', search: '', guard: 'guest-only', status: 'anonymous' }).type).toBe('allow');
  });
});

import { decideAdminAccess } from './routeGuard';

describe('decideAdminAccess', () => {
  const base = { pathname: '/admin/applications', search: '' };
  it('sends anonymous users to login', () => {
    expect(decideAdminAccess({ ...base, status: 'anonymous', profile: { state: 'loading' } })).toEqual({
      type: 'redirect',
      to: '/login?next=%2Fadmin%2Fapplications',
    });
  });
  it('waits for the profile, and reports errors as unavailable (never allow)', () => {
    expect(decideAdminAccess({ ...base, status: 'authenticated', profile: { state: 'loading' } }).type).toBe('wait');
    expect(decideAdminAccess({ ...base, status: 'authenticated', profile: { state: 'error' } }).type).toBe('unavailable');
  });
  it('forbids customers and allows admins', () => {
    expect(decideAdminAccess({ ...base, status: 'authenticated', profile: { state: 'ready', role: 'customer' } }).type).toBe('forbidden');
    expect(decideAdminAccess({ ...base, status: 'authenticated', profile: { state: 'ready', role: 'admin' } }).type).toBe('allow');
  });
  it('never allows while auth is loading or unconfigured', () => {
    expect(decideAdminAccess({ ...base, status: 'loading', profile: { state: 'ready', role: 'admin' } }).type).toBe('wait');
    expect(decideAdminAccess({ ...base, status: 'unconfigured', profile: { state: 'ready', role: 'admin' } }).type).toBe('unavailable');
  });
});
