import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { fumadocsMdx } from 'fumadocs-mdx/vite';

export default defineConfig({
  base: '/docs/',
  plugins: [
    {
      name: 'docs-trailing-slash',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/docs') {
            res.statusCode = 302;
            res.setHeader('Location', '/docs/');
            res.end();
            return;
          }
          next();
        });
      },
    },
    fumadocsMdx(),
    tailwindcss(),
    reactRouter(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    port: 4301,
    host: 'localhost',
  },
});
