import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Motor, somarPeriodo } from './engine'
import { parseSisacad } from './parseSisacad'

const dados = parseSisacad(readFileSync(resolve(process.cwd(), 'src/exemplo/sisacad-exemplo.html'), 'utf-8'))
const motor = new Motor(dados)

describe('página de exemplo (aluno fictício)', () => {
  it('lê aluno, currículo e critérios', () => {
    expect(dados.aluno.nome).toBe('Aluno Exemplo')
    expect(dados.aluno.periodoCorrente).toBe('2025-2')
    expect(dados.curriculo.areas.map((a) => a.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'])
    expect(dados.curriculo.haMax).toBe(486)
    expect(dados.criterios.map((c) => c.id)).toContain('c2')
  })

  it('reconhece situação e fase das disciplinas', () => {
    const d = (c: string) => dados.disciplinas.find((x) => x.codigo === c)!
    expect(d('EEL7011')).toMatchObject({ fase: 1, situacao: 'aprovada', periodo: '2023-1' })
    expect(d('EEL7052')).toMatchObject({ fase: 5, situacao: 'cursando' })
    expect(d('EEL7083')).toMatchObject({ fase: null, situacao: 'aprovada', etiquetas: ['p2'] })
    expect(d('EEL7083').areas).toHaveLength(6)
    expect(dados.disciplinas.filter((x) => x.prereqTexto && !x.prereq)).toEqual([])
  })

  it('calcula critérios, áreas e pré-requisitos', () => {
    expect(motor.criterio('p2', 'integralizada').calc).toBe(72)
    const c2 = motor.criterio('c2', 'integralizada')
    expect(c2.areas).toMatchObject({ exigidas: 4, restam: 3 })
    expect(motor.criterio('e3', 'prevista').calc).toBe(144)
    expect(motor.status('EEL7062')).toBe('bloqueada')
    expect(motor.faltando(dados.disciplinas.find((x) => x.codigo === 'EEL7062')!.prereq)).toEqual(['EEL7052'])
    expect(motor.status('EEL7072')).toBe('bloqueada')
  })

  it('estima caminho crítico e formatura', () => {
    expect(motor.caminhoCritico().at(-1)?.codigo).toBe('EEL7890')
    const p = motor.previsao()
    expect(p.minimo.semestres).toBeGreaterThanOrEqual(p.porCadeia)
    expect(p.minimo.periodo).toBe(somarPeriodo('2025-2', p.minimo.semestres))
  })
})

describe('somarPeriodo', () => {
  it('avança e volta semestres', () => {
    expect(somarPeriodo('2026-2', 1)).toBe('2027-1')
    expect(somarPeriodo('2026-1', 3)).toBe('2027-2')
    expect(somarPeriodo('2026-1', -1)).toBe('2025-2')
  })
})
