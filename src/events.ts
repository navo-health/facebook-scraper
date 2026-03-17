import { EventEmitter } from 'events';

export const postBus = new EventEmitter();
postBus.setMaxListeners(50);
