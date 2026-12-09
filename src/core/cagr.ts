// Leitura das respostas AJAX da página pública "Cadastro de Turmas" do CAGR.
// Usado pelo coletor (scripts/coletar-turmas.ts); não roda no navegador.
import type { Turma } from './turmas'

export interface LinhaCagr {
  codigo: string
  nome: string
  turma: Turma
  nomeCurso: string
}

export interface PaginaCagr {
  /** Total anunciado ("N resultados foram encontrados"); só na página da busca. */
  total: number | null
  /** Página ativa no paginador (null se não há paginador). */
  pagina: number | null
  temProxima: boolean
  linhas: LinhaCagr[]
}

const CABECALHO = ['', 'Ementa', 'Currículo', 'Disciplina', 'Turma', 'Nome da Disciplina', 'HorasAula', 'VagasOfertadas', 'VagasOcupadas', 'AlunosEspeciais', 'SaldoVagas', 'Pedidossem vaga', 'Horários', 'Professor']

const limpar = (s: string | null | undefined) => (s ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim()

/** Linhas de uma célula separadas por <br>. */
function linhasCelula(td: Element): string[] {
  const partes: string[] = ['']
  td.childNodes.forEach((n) => {
    if (n.nodeName.toLowerCase() === 'br') partes.push('')
    else partes[partes.length - 1] += n.textContent ?? ''
  })
  return partes.map(limpar).filter(Boolean)
}

function inteiro(td: Element, campo: string, ctx: string): number {
  const t = limpar(td.textContent)
  if (t === '') return 0
  if (/^lotada$/i.test(t)) return 0
  if (!/^\d+$/.test(t)) throw new Error(`${ctx}: ${campo} não numérico: "${t}"`)
  return Number(t)
}

export function lerPaginaCagr(texto: string, parser: DOMParser): PaginaCagr {
  // A resposta é XHTML; lida como HTML para tolerar entidades (&aacute; etc.).
  const doc = parser.parseFromString(texto.replace(/^<\?xml[^>]*\?>/, '').replace(/<(link|script|img|style)\b[^>]*>/gi, ''), 'text/html')
  const tabela = doc.getElementById('formBusca:dataTable')
  if (!tabela) throw new Error('Resposta do CAGR sem a tabela de turmas (formBusca:dataTable).')
  const cab = Array.from(tabela.querySelectorAll('thead th')).map((th) => limpar(th.textContent).replace(/\s/g, ''))
  const esperado = CABECALHO.map((c) => c.replace(/\s/g, ''))
  if (cab.join('|') !== esperado.join('|')) throw new Error(`Cabeçalho inesperado no CAGR: ${cab.join(' | ')}`)

  const grupo = doc.getElementById('formBusca:dataTableGroup')
  const m = /(\d+)\s*resultados foram encontrados/.exec(limpar(grupo?.textContent))
  const total = grupo ? (m ? Number(m[1]) : 0) : null

  const scroller = doc.getElementById('formBusca:dataScroller1_table')
  const ativa = scroller?.querySelector('.rich-datascr-act')
  const pagina = ativa ? Number(limpar(ativa.textContent)) : null
  const temProxima = !!scroller && Array.from(scroller.querySelectorAll('td[onclick]')).some((td) => /'page':\s*'next'/.test(td.getAttribute('onclick') ?? ''))

  const linhas: LinhaCagr[] = []
  const trs = Array.from(tabela.querySelectorAll('tbody > tr'))
  for (const tr of trs) {
    const td = Array.from(tr.children).filter((c) => c.tagName === 'TD')
    if (td.length !== 14) throw new Error(`Linha com ${td.length} células (esperado 14): ${limpar(tr.textContent).slice(0, 120)}`)
    const codigo = limpar(td[3].textContent)
    const idTurma = limpar(td[4].textContent)
    const ctx = `${codigo}/${idTurma}`
    const href = td[2].querySelector('a')?.getAttribute('href') ?? ''
    const curso = /curso=(\d+)/.exec(href)
    if (!curso) throw new Error(`${ctx}: sem link do currículo do curso`)
    const nomeLinhas = linhasCelula(td[5])
    const status = nomeLinhas.find((l) => /^\[.*\]$/.test(l))
    const nomeCurso = nomeLinhas.find((l) => l.startsWith('*'))
    const nome = nomeLinhas[0]
    if (!/^[A-Z]{3}\d{4}$/.test(codigo) || !idTurma || !nome || !nomeCurso) throw new Error(`${ctx}: linha fora do padrão: ${nomeLinhas.join(' / ')}`)
    linhas.push({
      codigo,
      nome,
      nomeCurso: nomeCurso.slice(1).trim(),
      turma: {
        id: idTurma,
        ch: inteiro(td[6], 'horas-aula', ctx),
        vagas: inteiro(td[7], 'vagas', ctx),
        ocupadas: inteiro(td[8], 'ocupadas', ctx),
        especiais: inteiro(td[9], 'especiais', ctx),
        saldo: inteiro(td[10], 'saldo', ctx),
        pedidosSemVaga: inteiro(td[11], 'pedidos', ctx),
        horarios: linhasCelula(td[12]),
        professores: linhasCelula(td[13]),
        curso: Number(curso[1]),
        status: status ? status.slice(1, -1).trim() : null,
      },
    })
  }
  return { total, pagina, temProxima, linhas }
}
