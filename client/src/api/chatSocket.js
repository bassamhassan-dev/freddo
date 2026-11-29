import { io } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:5000' : '');
let socket = null;
let socketToken = null;

export function getChatSocket(accessToken) {
  if (!accessToken) return null;
  if (socket && socketToken === accessToken) return socket;
  if (socket) socket.disconnect();
  socketToken = accessToken;
  // An empty API_URL means "same origin", which io() reads as the current one.
  socket = io(API_URL || undefined, {
    auth: { token: accessToken },
    transports: ['websocket', 'polling'],
    // Sprint 42: this socket also carries notifications, and an admin
    // dashboard stays open all day on a café network. Giving up after five
    // attempts meant a dropped connection silently never came back; the
    // reconnect is now unlimited, with a capped delay so it cannot hammer
    // the server.
    reconnectionAttempts: Infinity,
    reconnectionDelayMax: 10000,
  });
  return socket;
}

export function closeChatSocket() {
  if (socket) socket.disconnect();
  socket = null;
  socketToken = null;
}
