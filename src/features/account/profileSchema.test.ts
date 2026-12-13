import { describe, expect, it } from 'vitest';
import { ProfileSchema, roleLabel } from './profileSchema';

const row = { id: '3f2b8d3e-6a3b-4c51-9d9e-0a1b2c3d4e5f', display_name: 'Alice', avatar_url: null, role: 'customer', created_at: '2026-12-03T10:00:00Z' };

describe('ProfileSchema', () => {
  it('accepts a valid profile row, including a null display name', () => {
    expect(ProfileSchema.safeParse(row).success).toBe(true);
    expect(ProfileSchema.safeParse({ ...row, display_name: null }).success).toBe(true);
  });
  it('rejects roles that business privileges must not use', () => {
    expect(ProfileSchema.safeParse({ ...row, role: 'brand' }).success).toBe(false);
  });
  it('labels roles', () => {
    expect(roleLabel('customer')).toBe('Customer');
    expect(roleLabel('admin')).toBe('Administrator');
  });
});
