import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

// One id per build. The app compares it with /version.json to tell people a newer version is live.
const buildId = process.env.GITHUB_SHA?.slice(0, 12) || String(Date.now())

function versionFile(): Plugin {
  return {
    name: 'nwp-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: buildId }) })
    },
  }
}

// BASE_PATH lets the same app deploy at a domain root or under a sub-path
// (for example GitHub Pages serves it at /newwebsiteprevclaude/).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  plugins: [react(), tailwindcss(), versionFile()],
})
