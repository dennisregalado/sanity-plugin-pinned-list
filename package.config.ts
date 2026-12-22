import {defineConfig} from '@sanity/pkg-utils'

export default defineConfig({
  dist: 'dist',
  tsconfig: 'tsconfig.dist.json',
  // Leave `sideEffects` in package.json as written instead of computing it on every build
  sideEffects: false,
})
