// Confere o motor contra os números que o próprio SisAcad mostra.
// Usa uma página real salva em fixtures/private/ (fora do git); é pulado se ela não existir.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Motor, type Modo } from './engine'
import { parseSisacad } from './parseSisacad'

const arquivo = resolve(process.cwd(), 'fixtures/private/sisacad.html')
const existe = existsSync(arquivo)

describe.skipIf(!existe)('página real do SisAcad', () => {
  const dados = existe ? parseSisacad(readFileSync(arquivo, 'utf-8')) : null!
  const motor = existe ? new Motor(dados) : null!

  it('lê todas as seções', () => {
    expect(dados.criterios.length).toBeGreaterThan(5)
    expect(dados.disciplinas.length).toBeGreaterThan(50)
    expect(dados.curriculo.areas.length).toBeGreaterThan(0)
    expect(dados.disciplinas.filter((d) => d.prereqTexto && !d.prereq)).toEqual([])
  })

  const modos: [Modo, 'integralizada' | 'prevista' | 'comAtv'][] = [
    ['integralizada', 'integralizada'],
    ['prevista', 'prevista'],
    ['comAtv', 'comAtv'],
  ]
  for (const [modo, col] of modos) {
    it(`bate com o SisAcad em cada critério (${modo})`, () => {
      for (const c of dados.criterios) {
        const r = motor.criterio(c.id, modo)
        const s = c.sisacad![col]
        expect({ id: c.id, calc: r.calc, ajust: r.ajust, resta: r.resta }).toEqual({
          id: c.id,
          calc: s.calc ?? 0,
          ajust: s.ajust ?? 0,
          resta: s.resta ?? 0,
        })
      }
    })
  }

  it('bate com o SisAcad no "ok/não" de pré-requisito', () => {
    for (const d of dados.disciplinas) {
      if (d.prereqOkSisacad === null) continue
      expect({ cod: d.codigo, ok: motor.satisfaz(d.prereq) }).toEqual({ cod: d.codigo, ok: d.prereqOkSisacad })
    }
  })

  it('situação "OK" dos critérios bate', () => {
    for (const c of dados.criterios) {
      const ok = c.sisacad!.hoje.every((s) => s === 'OK')
      expect({ id: c.id, ok: motor.criterio(c.id, 'integralizada').ok }).toEqual({ id: c.id, ok })
    }
  })
})
