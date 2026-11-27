/**
 * The bundle's substance is its two patch files: the `dsh.bundle.patch`
 * manifest field must name parseable patch lists, and the Crush composition —
 * registry default, persona text, preset rows, and skill roots — is pinned.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseEntryYaml } from '@deepseek-ai/cordis-plugin-include'

interface PatchRow {
  id?: string
  name?: string
  config?: unknown
  disabled?: { __jsExpr?: string }
  insert?: PatchRow[]
}

function rows(root: string, file: string): PatchRow[] {
  const parsed = parseEntryYaml(readFileSync(resolve(root, file), 'utf8'))
  if (!Array.isArray(parsed)) throw new TypeError(`${file} must parse to a patch list`)
  return (parsed as PatchRow[]).flatMap(patch => patch.insert ?? [patch])
}

describe('dsh-crush bundle', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))

  it('declares both patch layers through the dsh.bundle.patch manifest field', () => {
    const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      dsh?: { bundle?: { patch?: string[] } }
    }
    expect(manifest.dsh?.bundle?.patch).toEqual(['./cordis.patch.yml', './presets/crush.patch.yml'])
  })

  it('defaults the preset registry to crush and revoices the deployment persona', () => {
    const layered = rows(root, 'cordis.patch.yml')
    const registry = layered.find(row => row.id === 'agent-preset-registry')
    expect(registry?.config).toEqual({ default: 'crush' })
    const persona = layered.find(row => row.id === 'system-prompt')
    expect(String((persona?.config as { personaPrefix?: string })?.personaPrefix)).toContain('Crush')
  })

  it('declares a crush preset with persona, skills, web, and no coding-agent dev surface', () => {
    const preset = rows(root, 'presets/crush.patch.yml').find(row => row.id === 'preset-crush')
    expect(preset?.name).toBe('@deepseek-ai/dsh-agent-preset')
    const config = preset?.config as { id: string; order: number; plugins: PatchRow[] }
    expect(config.id).toBe('crush')
    const ids = config.plugins.map(plugin => plugin.id)
    expect(ids).toContain('persona')
    expect(ids).toContain('skill-filesystem')
    expect(ids).toContain('tool-skill')
    expect(ids).toContain('tool-web')
    for (const absent of ['plan-mode', 'tool-goal', 'tool-todo', 'tool-jobs', 'tool-schedule', 'tool-subagent']) {
      expect(ids, `crush preset must not mount ${absent}`).not.toContain(absent)
    }
    const persona = config.plugins.find(plugin => plugin.id === 'persona')
    expect(String((persona?.config as { prefix?: string })?.prefix)).toContain('像发微信一样说话')
    const skills = config.plugins.find(plugin => plugin.id === 'skill-filesystem')
    const dirs = (skills?.config as { customSkillDirs?: { __jsExpr?: string }[] })?.customSkillDirs ?? []
    expect(dirs.map(dir => dir.__jsExpr)).toEqual([
      expect.stringContaining("'crushes'"),
      expect.stringContaining('crush-skills'),
    ])
  })

  it('gates the two shell tools symmetrically by platform', () => {
    const config = rows(root, 'presets/crush.patch.yml').find(row => row.id === 'preset-crush')?.config as {
      plugins: PatchRow[]
    }
    const bash = config.plugins.find(plugin => plugin.id === 'tool-bash')?.disabled?.__jsExpr
    const pwsh = config.plugins.find(plugin => plugin.id === 'tool-pwsh')?.disabled?.__jsExpr
    expect(bash).toBe("process.platform === 'win32'")
    expect(pwsh).toBe("process.platform !== 'win32'")
  })
})
