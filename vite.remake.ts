import type { Server } from 'node:http';
import { attachRooms } from './server/rooms';
import { readBundle } from './tools/extraction/bundle';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'remake-bundle',
    apply: 'build',
    buildStart() {
      for (const [name,source] of readBundle('.local/web/remake-assets','web'))
        this.emitFile({type:'asset',fileName:'remake-assets/'+name,source});
    },
  }, {
    name: 'cooperative-rooms',
    configureServer(server) { if (server.httpServer) attachRooms(server.httpServer as Server); },
    configurePreviewServer(server) {
      attachRooms(server.httpServer as Server);
    },
  }],
  root: 'apps/remake',
  publicDir: '../../.local/web',
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
  build: { copyPublicDir: false, outDir: '../../dist-remake', emptyOutDir: true },
});
