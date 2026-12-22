import tutorialkit from '@tutorialkit/astro';
import type { AstroIntegration } from 'astro';
import { defineConfig } from 'astro/config';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EXPLAINER_FILE, EXPLAINER_MISSING, EXPLAINER_PATH, PREVIEW_PORTS, WORKSPACE } from './runtime/config.ts';
import { attachRuntime } from './runtime/server.ts';

const client = fileURLToPath(new URL('./runtime/client.ts', import.meta.url));

/** 课程代码在本机运行：把 WebContainer 换成 runtime/client.ts，开发服务器上挂本机运行时。 */
const localRuntime: AstroIntegration = {
  name: 'local-runtime',
  hooks: {
    'astro:config:setup': ({ updateConfig }) => {
      updateConfig({
        vite: {
          resolve: {
            alias: [
              { find: /^@webcontainer\/api(\/utils)?$/, replacement: client },
            ],
          },
        },
      });
    },
    'astro:server:setup': ({ server }) => {
      if (server.httpServer) attachRuntime(server.httpServer as import('node:http').Server, { workspace: WORKSPACE, ports: PREVIEW_PORTS });
      // 图解页是 apps/explainer 构建出来的一个 HTML 文件，开发服务器上原样提供。
      server.middlewares.use((request, response, next) => {
        const pathname = (request.url ?? '').split('?')[0];
        if (pathname !== EXPLAINER_PATH && `${pathname}/` !== EXPLAINER_PATH) return next();
        const built = existsSync(EXPLAINER_FILE);
        response.writeHead(built ? 200 : 404, { 'content-type': built ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8' });
        response.end(built ? readFileSync(EXPLAINER_FILE) : EXPLAINER_MISSING);
      });
    },
  },
};

export default defineConfig({
  devToolbar: {
    enabled: false,
  },
  integrations: [
    tutorialkit({
      components: { TopBar: './src/components/TopBar.astro' },
    }),
    localRuntime,
  ],
});
