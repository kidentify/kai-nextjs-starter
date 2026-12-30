import { registerHooks } from 'node:module'

// Lets `node --test` load the app's server modules as written: Node strips the types itself, but it needs
// extensions on relative imports, `server-only` throws outside a React Server Component, and
// `next/headers` only works inside a Next request. The tests drive the cookie jar through globalThis.cookieJar.
const nextHeaders = `
const jar = () => (globalThis.cookieJar ??= new Map())
export async function cookies() {
  return {
    get: (name) => (jar().has(name) ? { name, value: jar().get(name) } : undefined),
    set: (name, value) => void jar().set(name, value),
    delete: (name) => void jar().delete(name),
  }
}
`

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true }
    if (specifier === 'next/headers') {
      return { url: `data:text/javascript,${encodeURIComponent(nextHeaders)}`, shortCircuit: true }
    }
    if (specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context)
    }
    return nextResolve(specifier, context)
  },
})
