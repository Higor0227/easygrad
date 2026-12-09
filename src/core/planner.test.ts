import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseSisacad } from './parseSisacad'
import { avaliarPlano, sugerirPlano } from './planner'

const exemplo = parseSisacad(readFileSync(resolve(process.cwd(), 'src/exemplo/sisacad-exemplo.html'), 'utf-8'))

describe('planejador', () => {
  it('sugestão respeita pré-requisitos e limite de carga', () => {
    const plano = sugerirPlano(exemplo, 432)
    const av = avaliarPlano(exemplo, plano)
    for (const s of av.semestres) {
      expect(s.itens.filter((i) => !i.ok)).toEqual([])
      expect(s.ch).toBeLessThanOrEqual(432)
    }
    const todos = plano.semestres.flat()
    expect(new Set(todos).size).toBe(todos.length)
    expect(todos).toContain('EEL7890')
    expect(todos.indexOf('EEL7889')).toBeLessThan(todos.indexOf('EEL7890'))
    expect(av.semestres[0].periodo).toBe('2026-1')
  })

  it('inclui o estágio quando falta', () => {
    const todos = sugerirPlano(exemplo, 432).semestres.flat()
    expect(todos.some((c) => ['EEL7872', 'EEL7830'].includes(c))).toBe(true)
  })

  it('aponta pré-requisito faltando, repetição e excesso de carga', () => {
    const av = avaliarPlano(exemplo, { limite: 432, semestres: [['EEL7062', 'EEL7011'], ['EEL7063']] })
    const [s1, s2] = av.semestres
    expect(s1.itens[0]).toMatchObject({ codigo: 'EEL7062', ok: true }) // EEL7052 está sendo cursada
    expect(s1.itens[1]).toMatchObject({ codigo: 'EEL7011', duplicada: true, ok: false })
    expect(s2.itens[0].ok).toBe(true)
    const pesado = avaliarPlano(exemplo, { limite: 432, semestres: [['EEL7063', 'EEL7522', 'EEL7064', 'EEL7072', 'EEL7300', 'EEL7030', 'INE5118']] })
    expect(pesado.semestres[0].alertas.some((a) => a.tipo === 'erro')).toBe(true)
    expect(av.completo).toBe(false)
  })
})

const real = resolve(process.cwd(), 'fixtures/private/sisacad.html')
describe.skipIf(!existsSync(real))('planejador com página real', () => {
  it('gera plano válido', () => {
    const d = parseSisacad(readFileSync(real, 'utf-8'))
    const plano = sugerirPlano(d, 432)
    const av = avaliarPlano(d, plano)
    console.log(av.semestres.map((s) => `${s.periodo} ${s.ch}: ${s.itens.map((i) => i.codigo).join(' ')}`).join('\n'))
    console.log(av.final.todosCriterios('integralizada').filter((r) => !r.ok).map((r) => `${r.criterio.id} falta ${r.resta}`))
    expect(av.semestres.every((s) => s.itens.every((i) => i.ok))).toBe(true)
  })
})
