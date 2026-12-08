// DEV ONLY: stand-in for Telegram Serverless's `sdk` module.
export { db } from './db.mjs';
import { fakeUserGifts, fakeFile } from './fake-gifts.mjs';

export class EndpointError extends Error {
  constructor(description, parameters) {
    if (typeof description !== 'string') throw new TypeError('EndpointError description must be a string');
    if (parameters !== undefined && (parameters === null || typeof parameters !== 'object')) {
      throw new TypeError('EndpointError parameters must be a plain object');
    }
    super(description);
    this.description = description;
    this.parameters = parameters;
  }
}

export class BotApiError extends Error {}

export class InputFile {
  constructor(bytes, name, opts) { this.bytes = bytes; this.name = name; this.type = opts && opts.type; }
}

// Bot API calls are only logged locally (gift calls return fake test data).
const DEV_API = {
  getUserGifts: async () => fakeUserGifts(),
  getFileContent: async (fileId) => fakeFile(typeof fileId === 'string' ? fileId : fileId.file_id),
  // Circles: any @name is a channel the dev bot admins and the caller created.
  getMe: async () => ({ id: 1, is_bot: true, username: 'ClubNeonDevBot' }),
  getChat: async ({ chat_id }) => {
    const name = String(chat_id).replace(/^@/, '');
    const id = /^-?\d+$/.test(name) ? Number(name) : -1000000000 - (name.length * 7919);
    return { id, type: 'channel', title: /^-?\d+$/.test(name) ? 'Dev Channel' : name[0].toUpperCase() + name.slice(1) + ' Channel', username: /^-?\d+$/.test(name) ? '' : name, description: 'A local test channel' };
  },
  getChatMember: async ({ user_id }) => ({ status: user_id === 1 ? 'administrator' : 'creator' }),
};
export const api = new Proxy({}, {
  get: (_, method) => DEV_API[method] || (async (params) => {
    console.log(`[dev api] ${String(method)}`, JSON.stringify(params));
    return {};
  }),
});

export const fetch = globalThis.fetch;
