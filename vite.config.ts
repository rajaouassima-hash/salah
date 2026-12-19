import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          // Keep the FocusOS app available at /focusos while serving Club Business at /.
          const websiteDir = path.resolve(__dirname, 'website');
          const focusosDir = path.resolve(distDir, 'focusos');
          const distIndex = path.resolve(distDir, 'index.html');

          if (fs.existsSync(distIndex)) {
            fs.mkdirSync(focusosDir, {recursive: true});
            fs.copyFileSync(distIndex, path.resolve(focusosDir, 'index.html'));
          }

          // Publish the website directory contents at the domain root. This makes
          // /robots.txt, /sitemap.xml, /fr/, /ar/, /en/ and /assets/* reachable
          // when Vercel builds from the repository root. Keeping these files under
          // /website would leave the public SEO endpoints and language routes at 404.
          if (fs.existsSync(websiteDir)) {
            for (const entry of fs.readdirSync(websiteDir)) {
              const sourcePath = path.resolve(websiteDir, entry);
              const destinationPath = path.resolve(distDir, entry);
              fs.cpSync(sourcePath, destinationPath, {recursive: true, force: true});
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
