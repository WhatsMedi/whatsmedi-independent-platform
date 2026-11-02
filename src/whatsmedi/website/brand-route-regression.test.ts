import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name)
    return entry.isDirectory() ? filesUnder(file) : [file]
  })
}

describe('route-wide WhatsMedi brand lock', () => {
  it('enumerates every route module and excludes API-only modules from visible branding checks', () => {
    const appRoot = path.join(process.cwd(), 'src', 'app')
    const routeFiles = filesUnder(appRoot).filter((file) => /(?:^|[\\/])(page|layout|error|not-found|loading|route)\.tsx?$/.test(file))
    const visibleRoutes = routeFiles.filter((file) => !file.split(path.sep).includes('api'))
    const apiOnlyRoutes = routeFiles.filter((file) => file.split(path.sep).includes('api'))

    expect(routeFiles.length).toBeGreaterThan(40)
    expect(visibleRoutes.length).toBeGreaterThan(20)
    expect(apiOnlyRoutes.length).toBeGreaterThan(0)
  })

  it('rejects framework/default logo references in active route and shared UI source', () => {
    const roots = [path.join(process.cwd(), 'src', 'app'), path.join(process.cwd(), 'src', 'components'), path.join(process.cwd(), 'src', 'whatsmedi', 'website')]
    const sourceFiles = roots.flatMap(filesUnder).filter((file) => /\.(tsx?|jsx?)$/.test(file) && !file.endsWith('.test.ts') && !file.endsWith('.test.tsx'))
    const source = sourceFiles.map((file) => readFileSync(file, 'utf8')).join('\n')

    expect(source).not.toMatch(/(?:\/|\\)(?:next|vercel)\.svg/i)
    expect(source).not.toMatch(/(?:src|href)\s*=\s*["']\/?(?:logo|favicon)\.(?:svg|png|ico)["']/i)
    expect(source).toContain("WHATSMEDI_BRAND_ASSETS.master")
  })

  it('keeps the canonical metadata and icon surfaces wired to the registry', () => {
    const layout = readFileSync(path.join(process.cwd(), 'src', 'app', 'layout.tsx'), 'utf8')
    const manifest = readFileSync(path.join(process.cwd(), 'public', 'brand', 'manifest.webmanifest'), 'utf8')

    expect(layout).toContain('WHATSMEDI_BRAND_ASSETS.favicon')
    expect(layout).toContain('WHATSMEDI_BRAND_ASSETS.appleTouchIcon')
    expect(existsSync(path.join(process.cwd(), 'src', 'app', 'icon.tsx'))).toBe(false)
    expect(layout).toContain("/brand/favicon/favicon-16x16.png")
    expect(layout).toContain("/brand/favicon/favicon-32x32.png")
    expect(layout).toContain("/brand/favicon/favicon-48x48.png")
    expect(manifest).toContain('/brand/pwa/icon-192x192.png')
    expect(manifest).toContain('/brand/pwa/icon-512x512.png')
  })
})
