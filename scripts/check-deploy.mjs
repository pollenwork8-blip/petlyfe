// Deployment guard. The manifest Worker is the only thing that gives the
// deployed manifest an absolute related-app id, and desktop Chrome needs it to
// detect an installed app. A plain static upload of dist/ silently drops that
// Worker, so every build validates sites.deploy.json and the built manifest.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const DEPLOY_FILE = 'sites.deploy.json'
const problems = []

const fail = (message) => problems.push(message)

if (!existsSync(DEPLOY_FILE)) {
  fail(`${DEPLOY_FILE} is missing — deploys must ship the manifest Worker, not just dist/`)
} else {
  let deploy
  try {
    deploy = JSON.parse(readFileSync(DEPLOY_FILE, 'utf8'))
  } catch (error) {
    fail(`${DEPLOY_FILE} is not valid JSON: ${error.message}`)
  }

  if (deploy) {
    const modules = Array.isArray(deploy.modules) ? deploy.modules : []
    const entry = modules.find((module) => module.name === deploy.entrypoint)

    if (!entry) {
      fail(`${DEPLOY_FILE}: entrypoint "${deploy.entrypoint}" has no matching module`)
    } else {
      if (entry.type !== 'esm') fail(`${DEPLOY_FILE}: ${entry.path} must be an esm module`)
      if (!existsSync(entry.path)) {
        fail(`${DEPLOY_FILE}: worker module ${entry.path} does not exist`)
      } else {
        const source = readFileSync(entry.path, 'utf8')
        if (!/manifest\.webmanifest/.test(source)) {
          fail(`${entry.path}: does not handle /manifest.webmanifest`)
        }
        if (!/related_applications/.test(source)) {
          fail(`${entry.path}: does not set related_applications (the related-app id)`)
        }
        if (!/url\.origin|APP_ORIGIN/.test(source)) {
          fail(`${entry.path}: does not derive the id from the request origin or APP_ORIGIN`)
        }
      }
    }

    if (deploy.assetsDirectory !== 'dist') {
      fail(`${DEPLOY_FILE}: assetsDirectory must be "dist" so the built app is uploaded`)
    }

    const builtManifest = resolve(deploy.assetsDirectory ?? 'dist', 'manifest.webmanifest')
    if (!existsSync(builtManifest)) {
      fail(`${builtManifest} is missing — run the build before deploying`)
    } else {
      try {
        const manifest = JSON.parse(readFileSync(builtManifest, 'utf8'))
        const related = Array.isArray(manifest.related_applications)
          ? manifest.related_applications.find((app) => app.platform === 'webapp')
          : undefined
        if (!related) {
          fail(`${builtManifest}: no webapp related_applications entry for the Worker to extend`)
        } else if (!related.url) {
          fail(`${builtManifest}: the webapp related entry has no manifest url`)
        }
      } catch (error) {
        fail(`${builtManifest} is not valid JSON: ${error.message}`)
      }
    }
  }
}

// The static deploy output from an earlier publish still exists in the
// workspace; deploying it would serve the manifest without the Worker.
const staleManifest = 'freebuff-sites-build/manifest.json'
if (existsSync(staleManifest)) {
  console.warn(
    `note: ${staleManifest} is a static deploy artifact — deploy ${DEPLOY_FILE} instead, ` +
      'or the manifest Worker is dropped.',
  )
}

if (problems.length > 0) {
  console.error('deploy check failed:')
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

console.log('deploy check ok — use sites_deploy manifestPath=sites.deploy.json (worker + dist).')
console.log('A static upload of dist/ alone serves the manifest without the related-app id.')
