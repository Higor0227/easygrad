import { parseEquacao, parseExpr } from './expr'
import type {
  Aluno,
  Criterio,
  Curriculo,
  DadosSisacad,
  Disciplina,
  Extracurricular,
  Rotulo,
  Situacao,
  SugestaoPeriodo,
  ValoresCH,
} from './types'

export class ErroImportacao extends Error {}

const limpar = (s: string | null | undefined) => (s ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim()

/** Texto de uma célula, com <br> e itens de lista separados por "\n". */
function textoCelula(el: Element | undefined): string {
  if (!el) return ''
  const clone = el.cloneNode(true) as Element
  clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
  clone.querySelectorAll('li').forEach((li) => li.append('\n'))
  return (clone.textContent ?? '')
    .split('\n')
    .map(limpar)
    .filter(Boolean)
    .join('\n')
}

const numero = (s: string): number | null => {
  const m = /-?\d+(?:[.,]\d+)?/.exec(s)
  return m ? Number(m[0].replace(',', '.')) : null
}

/** "20262" → "2026-2"; "2026-2" fica igual. */
export const formatarPeriodo = (s: string): string | null => {
  const m = /(\d{4})-?(\d)/.exec(s)
  return m ? `${m[1]}-${m[2]}` : null
}

function celulasDiretas(tr: Element): Element[] {
  return Array.from(tr.children).filter((c) => c.tagName === 'TD' || c.tagName === 'TH')
}

function linhas(tabela: Element): Element[] {
  // Apenas linhas da própria tabela (não das tabelas aninhadas).
  return Array.from(tabela.querySelectorAll(':scope > tbody > tr, :scope > thead > tr, :scope > tr'))
}

function tabelaPorLegenda(doc: Document, inicio: string): Element | null {
  for (const cap of Array.from(doc.querySelectorAll('caption'))) {
    if (limpar(cap.textContent).toLowerCase().startsWith(inicio.toLowerCase())) return cap.closest('table')
  }
  return null
}

function tabelaAposTitulo(doc: Document, seletor: string, inicio: string): Element | null {
  for (const h of Array.from(doc.querySelectorAll(seletor))) {
    if (!limpar(h.textContent).toLowerCase().startsWith(inicio.toLowerCase())) continue
    let el: Element | null = h.nextElementSibling
    while (el && el.tagName !== 'TABLE') el = el.nextElementSibling
    if (el) return el
  }
  return null
}

function paresChaveValor(tabela: Element | null): Record<string, string> {
  const r: Record<string, string> = {}
  if (!tabela) return r
  for (const tr of linhas(tabela)) {
    const c = celulasDiretas(tr)
    if (c.length >= 2) r[limpar(c[0].textContent)] = textoCelula(c[1])
  }
  return r
}

function rotulos(texto: string): Rotulo[] {
  return texto
    .split('\n')
    .map((l) => /^([a-z]\d+)\s*-\s*(.+)$/i.exec(l))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ id: m[1].toLowerCase(), nome: m[2] }))
}

function lerAluno(doc: Document): Aluno {
  const campos = paresChaveValor(tabelaAposTitulo(doc, 'h4', 'Aluno'))
  if (!campos['Matrícula'] && !campos['Curso']) {
    throw new ErroImportacao('Não encontrei a tabela "Aluno". Esta é a página Controle Curricular do SisAcad?')
  }
  const n = (k: string) => (campos[k] ? numero(campos[k]) : null)
  return {
    matricula: campos['Matrícula'] ?? '',
    nome: campos['Nome'] ?? '',
    curso: campos['Curso'] ?? '',
    situacao: campos['Situação'] ?? '',
    ingresso: campos['Ingresso'] ?? '',
    periodoCorrente: formatarPeriodo(campos['Período corrente'] ?? '') ?? '',
    iaa: n('IAA'),
    ipc: n('IPC'),
    periodosCursados: n('Períodos já cursados'),
    periodosMax: n('Períodos máximos'),
    periodosRestantes: n('Períodos restantes'),
    previsaoFormatura: formatarPeriodo(campos['Previsão de formatura'] ?? ''),
    aprovacoes: n('Aprovações'),
    reprovacoes: n('Reprovações'),
    campos,
  }
}

function lerCurriculo(doc: Document): Curriculo {
  const campos = paresChaveValor(tabelaPorLegenda(doc, 'Currículo'))
  const n = (k: string) => numero(campos[k] ?? '') ?? 0
  /** "27 aulas (486 horas-aula)" → 486; sem parênteses, aulas × 18. */
  const ha = (k: string) => {
    const m = /\((\d+)\s*horas?-aula\)/i.exec(campos[k] ?? '')
    return m ? Number(m[1]) : n(k) * 18
  }
  return {
    curso: campos['Curso'] ?? '',
    versao: campos['Currículo'] ?? '',
    chTotal: n('Horas-aula total'),
    chEfetiva: n('Horas-aula efetiva (s/AtvComp)'),
    periodosMin: n('Nº mínimo de períodos'),
    periodosEsperado: n('Nº esperado de períodos'),
    periodosMax: n('Nº máximo de períodos'),
    aulasMin: n('Horas-aula mínimas p/período'),
    aulasMedia: n('Horas-aula médias p/período'),
    aulasMax: n('Horas-aula máximas p/período'),
    haMin: ha('Horas-aula mínimas p/período'),
    haMedia: ha('Horas-aula médias p/período'),
    haMax: ha('Horas-aula máximas p/período'),
    areas: rotulos(campos['Áreas/ênfases'] ?? ''),
    etiquetas: rotulos(campos['Etiquetas'] ?? ''),
  }
}

function lerCriterios(doc: Document): Criterio[] {
  const tabela = tabelaPorLegenda(doc, 'Requisitos para conclusão')
  if (!tabela) throw new ErroImportacao('Não encontrei a tabela "Requisitos para conclusão do curso".')
  const r: Criterio[] = []
  for (const tr of linhas(tabela)) {
    const c = celulasDiretas(tr)
    if (c.length < 18 || c[0].tagName !== 'TD') continue
    const t = c.map(textoCelula)
    const id = t[0].toLowerCase()
    if (!id || id === 'total') continue
    const v = (k: number): ValoresCH => ({ calc: numero(t[k]), ajust: numero(t[k + 1]), resta: numero(t[k + 2]) })
    r.push({
      id,
      nome: t[1],
      equacaoTexto: t[2],
      equacao: parseEquacao(t[2]),
      min: numero(t[3]) ?? 0,
      max: numero(t[4]) ?? 0,
      participaTotal: t[5].toLowerCase() === 'sim',
      participaIpc: t[6].toLowerCase() === 'sim',
      sisacad: {
        integralizada: v(7),
        prevista: v(10),
        comAtv: v(13),
        hoje: t[16].split('\n').filter(Boolean),
        prevista_situacao: t[17].split('\n').filter(Boolean),
      },
    })
  }
  return r
}

function lerSituacao(obs: string): { situacao: Situacao; periodo: string | null } {
  const periodo = formatarPeriodo(obs)
  const o = obs.toLowerCase()
  if (o.startsWith('aprova')) return { situacao: 'aprovada', periodo }
  if (o.startsWith('validad') || o.includes('dispens') || o.includes('equival')) return { situacao: 'validada', periodo }
  if (o.startsWith('cursando') || o.startsWith('matriculad')) return { situacao: 'cursando', periodo }
  return { situacao: 'pendente', periodo: null }
}

function separarRequisitos(texto: string): { pre: string; co: string } {
  let pre = ''
  let co = ''
  for (const parte of texto.split(/(?=(?:Pré|Pre|Co|Cor)-?req(?:uisito)?s?:)/i)) {
    const m = /^(Pré|Pre|Co|Cor)-?req(?:uisito)?s?:\s*(.*)$/is.exec(parte.trim())
    if (!m) continue
    if (/^pr/i.test(m[1])) pre += (pre ? ' e ' : '') + m[2]
    else co += (co ? ' e ' : '') + m[2]
  }
  return { pre: limpar(pre), co: limpar(co) }
}

function exprSegura(texto: string) {
  try {
    return parseExpr(texto)
  } catch {
    return null
  }
}

function lerDisciplinas(doc: Document): Disciplina[] {
  const tabela = tabelaPorLegenda(doc, 'Controle Curricular')
  if (!tabela) throw new ErroImportacao('Não encontrei a tabela "Controle Curricular".')
  const r: Disciplina[] = []
  let fase: number | null = null
  for (const tr of linhas(tabela)) {
    const c = celulasDiretas(tr)
    if (c.length > 0 && c[0].tagName === 'TH') {
      const titulo = limpar(c[0].textContent)
      const m = /^Fase\s+(\d+)/i.exec(titulo)
      if (m) fase = Number(m[1])
      else if (titulo && titulo !== 'Disciplina') fase = null
      continue
    }
    if (c.length < 10) continue
    const t = c.map(textoCelula)
    const m = /^([A-Z]{3}\d{4})\s*-\s*(.+)$/.exec(t[1].replace(/\n/g, ' '))
    if (!m) continue
    const { pre, co } = separarRequisitos(t[5].replace(/\n/g, ' '))
    const { situacao, periodo } = lerSituacao(t[9])
    const ok = t[6].toLowerCase()
    r.push({
      codigo: m[1],
      nome: limpar(m[2]),
      ch: numero(t[2]) ?? 0,
      chPcc: numero(t[3]) ?? 0,
      equivalencias: t[4] ? t[4].replace(/\n/g, ' ').split(/\s+ou\s+/i).map(limpar).filter(Boolean) : [],
      prereqTexto: pre,
      prereq: exprSegura(pre),
      coreqTexto: co,
      coreq: exprSegura(co),
      prereqOkSisacad: ok === 'ok' ? true : ok === 'não' || ok === 'nao' ? false : null,
      areas: t[7] ? t[7].split(/[,\n]/).map((s) => limpar(s).toLowerCase()).filter(Boolean) : [],
      etiquetas: t[8] ? t[8].split(/[,\n]/).map((s) => limpar(s).toLowerCase()).filter(Boolean) : [],
      fase,
      situacao,
      periodo,
      observacao: t[9].replace(/\n/g, ' · '),
    })
  }
  if (r.length === 0) throw new ErroImportacao('A tabela "Controle Curricular" está vazia.')
  return r
}

function lerExtracurriculares(doc: Document): Extracurricular[] {
  const tabela = tabelaPorLegenda(doc, 'Disciplinas extracurriculares')
  if (!tabela) return []
  const r: Extracurricular[] = []
  for (const tr of linhas(tabela)) {
    const c = celulasDiretas(tr)
    if (c.length < 3 || c[0].tagName !== 'TD') continue
    const t = c.map(textoCelula)
    const m = /^([A-Z]{3}\d{4})\s*-\s*(.+)$/.exec(t[0])
    if (!m) continue
    const crit = /crit[ée]rio:\s*([a-z]\d+)/i.exec(t[2])
    r.push({
      codigo: m[1],
      nome: m[2],
      ch: numero(t[1]) ?? 0,
      periodo: /aprova/i.test(t[2]) ? formatarPeriodo(t[2]) : null,
      criterio: crit ? crit[1].toLowerCase() : null,
    })
  }
  return r
}

function lerSugestao(doc: Document): SugestaoPeriodo[] {
  const tabela = tabelaAposTitulo(doc, 'h3', 'Sugestão para cursar')
  if (!tabela) return []
  const r: SugestaoPeriodo[] = []
  for (const tr of linhas(tabela)) {
    const c = celulasDiretas(tr)
    if (c[0]?.tagName === 'TH') {
      const m = /^(\d+)º/.exec(limpar(c[0].textContent))
      if (m) r.push({ ordem: Number(m[1]), disciplinas: [] })
      continue
    }
    const t = c.map(textoCelula)
    const m = /^([A-Z]{3}\d{4})\s*-\s*(.+)$/.exec(t[1] ?? '')
    if (!m || r.length === 0) continue
    r[r.length - 1].disciplinas.push({
      codigo: m[1],
      nome: m[2],
      ch: numero(t[2]) ?? 0,
      fase: numero(t[4] ?? ''),
      niveis: numero(t[5] ?? ''),
    })
  }
  return r
}

/** Lê o HTML salvo da página "Controle Curricular" do SisAcad. */
export function parseSisacad(html: string): DadosSisacad {
  // Remove recursos externos: só interessam as tabelas.
  const limpo = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(link|img|iframe|meta)\b[^>]*>/gi, '')
  const doc = new DOMParser().parseFromString(limpo, 'text/html')
  return {
    aluno: lerAluno(doc),
    curriculo: lerCurriculo(doc),
    criterios: lerCriterios(doc),
    disciplinas: lerDisciplinas(doc),
    extracurriculares: lerExtracurriculares(doc),
    sugestao: lerSugestao(doc),
    importadoEm: new Date().toISOString(),
  }
}
