import { afterEach, describe, expect, it } from 'vitest';
import { api, internal } from '../../convex/_generated/api';
import { backend, restore, signIn } from './setup.ts';

afterEach(restore);

describe('users', () => {
  it('tells only the signed-in user who they are', async () => {
    const t = backend();
    expect(await t.query(api.users.me)).toBeNull();
    const { as, userId } = await signIn(t, 'Alice');
    expect(await as.query(api.users.me)).toEqual({ id: userId, name: 'Alice' });
  });

  it("keeps only a Discord account's name, cut to 60 characters", async () => {
    const t = backend();
    const profile = { id: '1', username: 'alice', name: 'n'.repeat(100), email: 'a@example.com', emailVerified: true, avatarUrl: 'https://example.com/a.png' };
    const userId = await t.mutation(internal.users.createUser, { method: { name: 'discord', profile } });
    const user = await t.run(async (ctx) => ctx.db.get('users', userId));
    expect(user).toEqual({ _id: userId, _creationTime: expect.any(Number), name: 'n'.repeat(60) });
  });
});
