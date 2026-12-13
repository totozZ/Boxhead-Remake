import type { Server } from 'node:http';
import { attachRooms } from './server/rooms';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'cooperative-rooms',
    configureServer(server) { if (server.httpServer) attachRooms(server.httpServer as Server); },
    configurePreviewServer(server) {
      attachRooms(server.httpServer as Server);
    },
  }],
  root: 'apps/remake',
  publicDir: '../../.local/web',
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
  build: { outDir: '../../dist-remake', emptyOutDir: true },
});
