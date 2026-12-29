import { EventEmitter } from 'node:events';

class EventBus extends EventEmitter {}

export const eventBus = new EventBus();
eventBus.setMaxListeners(100);

export function broadcastEvent(type, payload) {
  eventBus.emit('sse', { type, payload, ts: Date.now() });
}
