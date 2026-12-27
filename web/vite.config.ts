import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  return {
    base: env.VITE_BASE_PATH || '/',
    plugins: [react(), tailwindcss(), {
      name: 'gtjp-offline-files',
      apply: 'build',
      writeBundle({ dir }) {
        if (!dir) throw new Error('Missing build output directory')
        const files = [
          './icon.svg', './manifest.webmanifest',
          ...readdirSync(join(dir, 'assets')).sort().map(name => './assets/' + name),
        ]
        const worker = join(dir, 'sw.js')
        const template = readFileSync(worker, 'utf8')
        const revision = createHash('sha256').update(template)
        for (const file of ['./index.html', ...files]) {
          revision.update(file).update(readFileSync(join(dir, file)))
        }
        const id = revision.digest('hex').slice(0, 16)
        writeFileSync(worker, `self.GTJP_RELEASE = "${id}";\nself.GTJP_FILES = ${JSON.stringify(files)};\n` + template)
      },
    }],
    optimizeDeps: {
      exclude: ['maplibre-gl'],
    },
    build: {
      chunkSizeWarningLimit: 950,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-maplibre',
                test: /node_modules[\\/]maplibre-gl/,
                priority: 30,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/]framer-motion/,
                priority: 25,
              },
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 20,
              },
              {
                name: 'data-topology',
                test: /src[\\/]data[\\/](topology[\\/]|map-topology|pass-map-coverage)/,
                priority: 15,
              },
              {
                name: 'data-passes',
                test: /src[\\/]data[\\/]passes-/,
                priority: 10,
              },
            ],
          },
        },
      },
    },
  }
})
