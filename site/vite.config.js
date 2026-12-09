import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import { skillDownload } from './download.js'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), {
    name: 'skill-download',
    configureServer(server) {
      server.middlewares.use(skillDownload(loadEnv(mode, server.config.root, 'SKILL_')))
    },
  }],
  server: {
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem,zip}', '**/.git/**'],
      allow: [
        searchForWorkspaceRoot(fileURLToPath(new URL('.', import.meta.url))),
        fileURLToPath(new URL('../samples/', import.meta.url)),
      ],
    },
  },
}))
