/** The web preview has no push notifications. Same shape as push.ts. */
export const pushTokenForLogout = (): string | undefined => undefined;
export function usePush(_session: string | null, _firebase: unknown, _channelName: string) {}
export const usePushBlocked = (_firebase: unknown) => ({ blocked: false, allow: async (_channelName: string) => {} });
