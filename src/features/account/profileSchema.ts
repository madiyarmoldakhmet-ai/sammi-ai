import { z } from 'zod';

export const ProfileSchema = z.object({
  id: z.string().uuid(),
  display_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  role: z.enum(['customer', 'admin']),
  created_at: z.string(),
});
export type Profile = z.infer<typeof ProfileSchema>;

export function roleLabel(role: Profile['role']): string {
  return role === 'admin' ? 'Administrator' : 'Customer';
}
