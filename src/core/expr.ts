import type { Equacao, Expr, Termo } from './types'

const CODIGO = /^[A-Z]{3}\d{4}$/

function tokenizar(s: string): string[] {
  return s
    .replace(/ /g, ' ')
    .replace(/([()])/g, ' $1 ')
    .replace(/\s*>=\s*/g, '>=')
    .split(/\s+/)
    .filter(Boolean)
}

/**
 * Lê uma expressão de pré-requisito do SisAcad.
 *   ou  := e ('ou' e)*
 *   e   := atomo ('e' atomo)*
 *   atomo := '(' ou ')' | CODIGO | REF>=N
 */
export function parseExpr(texto: string): Expr | null {
  const toks = tokenizar(texto)
  if (toks.length === 0) return null
  let i = 0

  const ou = (): Expr => {
    const itens = [e()]
    while (toks[i]?.toLowerCase() === 'ou') {
      i++
      itens.push(e())
    }
    return itens.length === 1 ? itens[0] : { tipo: 'ou', itens }
  }
  const e = (): Expr => {
    const itens = [atomo()]
    while (toks[i]?.toLowerCase() === 'e') {
      i++
      itens.push(atomo())
    }
    return itens.length === 1 ? itens[0] : { tipo: 'e', itens }
  }
  const atomo = (): Expr => {
    const t = toks[i++]
    if (t === undefined) throw new Error(`Expressão incompleta: "${texto}"`)
    if (t === '(') {
      const r = ou()
      if (toks[i++] !== ')') throw new Error(`Falta ")" em "${texto}"`)
      return r
    }
    const carga = /^([a-z]\d+)>=(\d+)$/i.exec(t)
    if (carga) return { tipo: 'carga', ref: carga[1].toLowerCase(), min: Number(carga[2]) }
    const cod = t.toUpperCase()
    if (CODIGO.test(cod)) return { tipo: 'disc', codigo: cod }
    throw new Error(`Termo desconhecido "${t}" em "${texto}"`)
  }

  const r = ou()
  if (i !== toks.length) throw new Error(`Sobrou texto em "${texto}"`)
  return r
}

/** Lista os códigos de disciplina citados numa expressão. */
export function codigosDe(expr: Expr | null): string[] {
  if (!expr) return []
  switch (expr.tipo) {
    case 'disc':
      return [expr.codigo]
    case 'carga':
      return []
    default:
      return expr.itens.flatMap(codigosDe)
  }
}

export function exprParaTexto(expr: Expr | null, raiz = true): string {
  if (!expr) return ''
  switch (expr.tipo) {
    case 'disc':
      return expr.codigo
    case 'carga':
      return `${expr.ref} ≥ ${expr.min}`
    default: {
      const s = expr.itens.map((x) => exprParaTexto(x, false)).join(expr.tipo === 'e' ? ' e ' : ' ou ')
      return raiz ? s : `(${s})`
    }
  }
}

/**
 * Lê a equação de um critério.
 *   "p1" | "p3+p4" | "a1,2,3,4,5,6{4}#p2"
 */
export function parseEquacao(texto: string): Equacao {
  const limpo = texto.replace(/\s+/g, '')
  if (!limpo) return []
  return limpo.split('+').map((parte): Termo => {
    const m = /^a([\d,]+)(?:\{(\d+)\})?#([a-z]\d+)$/i.exec(parte)
    if (m) {
      return {
        ref: m[3].toLowerCase(),
        areas: m[1].split(',').filter(Boolean).map((n) => `a${n}`),
        minAreas: m[2] ? Number(m[2]) : undefined,
      }
    }
    if (/^[a-z]+\d+$/i.test(parte)) return { ref: parte.toLowerCase() }
    throw new Error(`Equação não reconhecida: "${texto}"`)
  })
}
