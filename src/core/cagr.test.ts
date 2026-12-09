import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lerPaginaCagr } from './cagr'

const xml = readFileSync(resolve(process.cwd(), 'src/core/__fixtures__/cagr-pagina1.xml'), 'utf8')

describe('lerPaginaCagr', () => {
  const p = lerPaginaCagr(xml, new DOMParser())
  it('lê total, página e linhas', () => {
    expect(p.total).toBe(5460)
    expect(p.pagina).toBe(1)
    expect(p.temProxima).toBe(true)
    expect(p.linhas.length).toBe(50)
  })
  it('linhas bem formadas', () => {
    for (const l of p.linhas) {
      expect(l.codigo).toMatch(/^[A-Z]{3}\d{4}$/)
      expect(l.turma.curso).toBeGreaterThan(0)
      for (const h of l.turma.horarios) expect(h).toMatch(/^[2-7]\.\d{4}-\d+/)
    }
  })
})
