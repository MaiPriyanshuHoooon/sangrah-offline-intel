import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

// `--mode police` builds the police edition; anything else is the army edition.
export default defineConfig(({ mode }) => {
  const alias = { '@edition': resolve(import.meta.dirname, 'src', mode === 'police' ? 'police' : 'army') }
  return {
    main: { resolve: { alias } },
    preload: { resolve: { alias } },
    renderer: { resolve: { alias }, plugins: [react()] }
  }
})
