import { describe, expect, it } from 'vitest'
import { aulasDa, custoGrade, candidatas, combinacoes, descreverHorario, paresIncompativeis, type OfertaCampus, type Turma } from './turmas'

const t = (id: string, horarios: string[], extra: Partial<Turma> = {}): Turma => ({
  id, ch: 72, vagas: 30, ocupadas: 10, especiais: 0, saldo: 20, pedidosSemVaga: 0, horarios, professores: [], curso: 202, status: null, ...extra,
})

describe('horários', () => {
  it('expande blocos em aulas', () => {
    expect(aulasDa(t('A', ['2.1010-2 / CTC-107', '4.1830-3 / X']))).toEqual([
      { dia: 0, slot: 3, sala: 'CTC-107' }, { dia: 0, slot: 4, sala: 'CTC-107' },
      { dia: 2, slot: 10, sala: 'X' }, { dia: 2, slot: 11, sala: 'X' }, { dia: 2, slot: 12, sala: 'X' },
    ])
    expect(descreverHorario('3.0730-2 / CTC-CTC107')).toBe('Ter 07:30 (2 aulas) · CTC-CTC107')
  })
})

describe('combinações', () => {
  const a = [t('A1', ['2.0730-2 / s']), t('A2', ['3.0730-2 / s'])]
  const b = [t('B1', ['2.0820-2 / s']), t('B2', ['4.0730-2 / s'])]
  const c = [t('C1', ['3.0730-2 / s'])]
  it('evita choques', () => {
    const r = combinacoes([a, b, c])
    expect(r.map((x) => x.map((y) => y.id).join())).toEqual(['A1,B2,C1'])
  })
  it('explica disciplinas incompatíveis', () => {
    expect(combinacoes([[a[1]], c])).toEqual([])
    expect(paresIncompativeis(['A', 'C'], [[a[1]], c])).toEqual([['A', 'C']])
  })
  it('filtra canceladas e sem vaga', () => {
    const oferta: OfertaCampus = { semestre: '20271', campus: 'FLO', atualizadoEm: '', cursos: {}, disciplinas: {
      EEL7000: { nome: 'X', turmas: [t('1', ['2.0730-2 / s']), t('2', ['2.0730-2 / s'], { saldo: 0 }), t('3', [], { status: 'Cancelada' })] },
    } }
    expect(candidatas(oferta, { codigo: 'EEL7000', turmas: [] }, { soComVaga: true, soDoCurso: null }).map((x) => x.id)).toEqual(['1'])
    expect(candidatas(oferta, { codigo: 'EEL7000', turmas: ['2'] }, { soComVaga: true, soDoCurso: null }).map((x) => x.id)).toEqual(['2'])
  })
})

it('conta dias e janelas', () => {
  expect(custoGrade([t('A', ['2.0730-1 / s', '2.1010-2 / s', '2.1330-2 / s']), t('B', ['4.0730-2 / s'])])).toEqual({ dias: 2, janelas: 2 })
})
