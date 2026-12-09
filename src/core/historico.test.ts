import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { itensParaLinhas, parseHistoricoLinhas, tentativas, type Historico } from './historico'
import { extrairItensPdf } from './pdf'

describe('histórico: linhas', () => {
  const linhas = [
    'Semestre 2023/1',
    'Disciplina Nota H/A Fr Tipo',
    'MTM3101 Cálculo 1 4.5 72 FS Ob',
    'FSC5101 Física I 7.0 72 FS Ob',
    'MTM3100 Pré-Cálculo V 72 FS Ob Rv',
    'IA - 5,75 IAA - 5,75 IAP - 7,00 H/A (total = 216 aprov = 144 )',
    'Semestre 2022/2',
    'EEL7011 Laboratório de Eletricidade Básica 0.0 36 FI Ob',
    'Provável semestre de formatura: 2027/1',
  ]
  const h = { ...parseHistoricoLinhas(linhas), importadoEm: '' } as Historico

  it('lê semestres em ordem, notas e índices', () => {
    expect(h.semestres.map((s) => s.periodo)).toEqual(['2022-2', '2023-1'])
    const s = h.semestres[1]
    expect(s.disciplinas.map((d) => [d.codigo, d.nota, d.situacao])).toEqual([
      ['MTM3101', 4.5, 'reprovada'],
      ['FSC5101', 7, 'aprovada'],
      ['MTM3100', null, 'validada'],
    ])
    expect(s).toMatchObject({ ia: 5.75, iaa: 5.75, iap: 7, haTotal: 216, haAprovadas: 144 })
    expect(h.semestres[0].disciplinas[0].situacao).toBe('reprovada-fi')
    expect(h.provavelFormatura).toBe('2027-1')
  })

  it('agrupa tentativas', () => {
    expect(tentativas(h).find((t) => t.codigo === 'MTM3101')?.vezes).toHaveLength(1)
  })

  it('separa as duas colunas da página', () => {
    const linhas = itensParaLinhas([
      {
        largura: 600,
        itens: [
          { x: 20, y: 500, texto: 'Semestre 2022/1' },
          { x: 320, y: 500, texto: 'Semestre 2024/1' },
          { x: 20, y: 490, texto: 'AAA1111' },
          { x: 60, y: 490, texto: 'Nome A' },
          { x: 320, y: 490, texto: 'BBB2222' },
        ],
      },
    ])
    expect(linhas).toEqual(['Semestre 2022/1', 'AAA1111 Nome A', 'Semestre 2024/1', 'BBB2222'])
  })
})

const real = resolve(process.cwd(), 'fixtures/private/historico.pdf')
describe.skipIf(!existsSync(real))('histórico real (PDF)', () => {
  it('lê todos os semestres do PDF', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const paginas = await extrairItensPdf(pdfjs as never, new Uint8Array(readFileSync(real)))
    const h = parseHistoricoLinhas(itensParaLinhas(paginas))
    expect(h.semestres.length).toBeGreaterThanOrEqual(9)
    expect(new Set(h.semestres.map((s) => s.periodo)).size).toBe(h.semestres.length)
    for (const s of h.semestres) if (s.disciplinas.some((d) => d.nota !== null)) expect(s.iaa).not.toBeNull()
    // a soma das cargas lidas bate com o total acumulado que o próprio histórico informa
    const ultimo = h.semestres.at(-1)!
    const total = h.semestres.flatMap((s) => s.disciplinas).reduce((a, d) => a + d.ch, 0)
    expect(total).toBe(ultimo.haTotal)
  })
})
