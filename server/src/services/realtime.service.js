/**
 * Realtime abstraction. Vercel functions cannot hold persistent sockets, so the initial release
 * uses client-side polling and this publisher is a no-op. A managed provider (Ably, Pusher) can be
 * plugged in by implementing `publish` without touching business logic.
 */
const noopProvider = {
  name: 'polling',
  async publish() {
    /* clients poll /notifications/unread-count */
  },
};

let provider = noopProvider;

export const realtime = {
  get mode() {
    return provider.name;
  },
  async publish(channel, event, payload) {
    try {
      await provider.publish(channel, event, payload);
    } catch {
      /* realtime delivery is best-effort; data is always persisted first */
    }
  },
  use(customProvider) {
    provider = customProvider;
  },
};
