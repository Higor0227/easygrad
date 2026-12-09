import { describe, expect, it } from 'vitest'
import { codigosDe, parseEquacao, parseExpr } from './expr'

describe('parseExpr', () => {
  it('lê códigos simples e conjunções', () => {
    expect(parseExpr('MTM3100')).toEqual({ tipo: 'disc', codigo: 'MTM3100' })
    expect(parseExpr('FSC5101 e MTM3101')).toEqual({
      tipo: 'e',
      itens: [
        { tipo: 'disc', codigo: 'FSC5101' },
        { tipo: 'disc', codigo: 'MTM3101' },
      ],
    })
  })

  it('lê cargas mínimas', () => {
    expect(parseExpr('p1>=700')).toEqual({ tipo: 'carga', ref: 'p1', min: 700 })
    expect(parseExpr('EEL7889 e c5 >= 216')).toEqual({
      tipo: 'e',
      itens: [
        { tipo: 'disc', codigo: 'EEL7889' },
        { tipo: 'carga', ref: 'c5', min: 216 },
      ],
    })
  })

  it('respeita parênteses e precedência (e antes de ou)', () => {
    const e = parseExpr('(FSC5114) ou (FSC5002 e FSC5122)')
    expect(e?.tipo).toBe('ou')
    expect(codigosDe(e)).toEqual(['FSC5114', 'FSC5002', 'FSC5122'])
    const f = parseExpr('A111111 ou BBB2222 e CCC3333'.replace('A111111', 'AAA1111'))
    expect(f).toEqual({
      tipo: 'ou',
      itens: [
        { tipo: 'disc', codigo: 'AAA1111' },
        { tipo: 'e', itens: [{ tipo: 'disc', codigo: 'BBB2222' }, { tipo: 'disc', codigo: 'CCC3333' }] },
      ],
    })
  })

  it('vazio vira null e lixo gera erro', () => {
    expect(parseExpr('  ')).toBeNull()
    expect(() => parseExpr('EEL7055 e')).toThrow()
  })
})

describe('parseEquacao', () => {
  it('lê somas e seleção de áreas', () => {
    expect(parseEquacao('p1')).toEqual([{ ref: 'p1' }])
    expect(parseEquacao('p2+c1')).toEqual([{ ref: 'p2' }, { ref: 'c1' }])
    expect(parseEquacao('a1,2,3,4,5,6{4}#p2')).toEqual([
      { ref: 'p2', areas: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'], minAreas: 4 },
    ])
  })
})
