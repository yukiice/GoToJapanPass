import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  return {
    base: env.VITE_BASE_PATH || '/',
    plugins: [react(), tailwindcss()],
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
