import { Refusal } from '../../core/commands.ts';
import type { Bridge, Remote } from '../../core/protocol.ts';

declare global {
  interface Window { asistan: Bridge }
}

/** Ana sürece çağrı. Reddedilen işlem, kullanıcıya gösterilebilir bir Refusal olarak döner. */
export const api = new Proxy({} as Remote, {
  get: (_, method: string) => async (...args: unknown[]) => {
    const reply = await window.asistan.call(method, ...args);
    if (!reply.ok) throw new Refusal(reply.message);
    return reply.value;
  },
});
