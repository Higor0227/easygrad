// Coleta a oferta de turmas da página pública "Cadastro de Turmas" do CAGR/UFSC
// e grava um JSON por semestre/campus.
//
//   npx tsx scripts/coletar-turmas.ts [--saida dir] [--semestres 20271,20262] [--campi FLO,JOI]
//
// Sem --semestres, coleta os 2 semestres regulares (final 1 ou 2) mais recentes.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Window } from 'happy-dom'
import { lerPaginaCagr } from '../src/core/cagr.ts'
import type { DisciplinaOfertada, IndiceOferta, OfertaCampus } from '../src/core/turmas.ts'

const BASE = 'https://cagr.sistemas.ufsc.br/modules/comunidade/cadastroTurmas/index.xhtml'
const CAMPI_CAGR: Record<string, string> = { FLO: '1', JOI: '2', CBS: '3', ARA: '4', BLN: '5' }
const PAUSA_MS = 400

const arg = (nome: string) => {
  const i = process.argv.indexOf(`--${nome}`)
  return i > 0 ? process.argv[i + 1] : undefined
}
const saida = arg('saida') ?? 'public/turmas'
const campiPedidos = (arg('campi') ?? Object.keys(CAMPI_CAGR).join(',')).split(',')
const parser = new new Window().DOMParser() as unknown as DOMParser
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function tentar<T>(f: () => Promise<T>, rotulo: string): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await f()
    } catch (e) {
      if (i >= 4) throw e
      console.warn(`  ${rotulo}: tentativa ${i} falhou (${(e as Error).message}); repetindo`)
      await dormir(2000 * i)
    }
  }
}

/** Uma sessão JSF: cookie, ViewState e campos do formulário. */
class Sessao {
  cookies = new Map<string, string>()
  campos: Record<string, string> = {}
  acao = BASE
  botao = ''
  semestres: string[] = []

  private guardar(r: Response) {
    for (const c of r.headers.getSetCookie()) {
      const [kv] = c.split(';')
      const i = kv.indexOf('=')
      this.cookies.set(kv.slice(0, i).trim(), kv.slice(i + 1))
    }
  }
  private get cookie() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
  }

  async abrir() {
    const r = await fetch(BASE, { headers: { cookie: this.cookie } })
    if (!r.ok) throw new Error(`GET ${r.status}`)
    this.guardar(r)
    const html = await r.text()
    const doc = parser.parseFromString(html.replace(/<(link|script|img|style)\b[^>]*>/gi, ''), 'text/html')
    const form = doc.getElementById('formBusca') as HTMLFormElement | null
    if (!form) throw new Error('formulário formBusca não encontrado')
    this.acao = new URL(form.getAttribute('action') ?? '', BASE).href
    this.campos = {}
    for (const el of Array.from(form.querySelectorAll('input, select'))) {
      const nome = el.getAttribute('name')
      if (!nome) continue
      const tipo = el.getAttribute('type')
      if (tipo === 'submit' || tipo === 'button' || tipo === 'image') {
        if (el.getAttribute('value') === 'Buscar') this.botao = nome
        continue
      }
      if (el.tagName === 'SELECT') {
        const ops = Array.from(el.querySelectorAll('option'))
        this.campos[nome] = (ops.find((o) => o.hasAttribute('selected')) ?? ops[0])?.getAttribute('value') ?? ''
        if (nome === 'formBusca:selectSemestre') this.semestres = ops.map((o) => o.getAttribute('value') ?? '')
      } else if (tipo === 'checkbox' || tipo === 'radio') {
        if (el.hasAttribute('checked')) this.campos[nome] = el.getAttribute('value') ?? 'on'
      } else this.campos[nome] = el.getAttribute('value') ?? ''
    }
    const vs = /id="javax\.faces\.ViewState" value="([^"]*)"/.exec(html)?.[1]
    if (!vs) throw new Error('ViewState não encontrado')
    this.campos['javax.faces.ViewState'] = vs
    if (!this.botao) throw new Error('botão Buscar não encontrado')
  }

  async post(extra: Record<string, string>): Promise<string> {
    const corpo = new URLSearchParams({ AJAXREQUEST: '_viewRoot', ...this.campos, ...extra, isoladas: '', 'AJAX:EVENTS_COUNT': '1' })
    const r = await fetch(this.acao, {
      method: 'POST',
      headers: { cookie: this.cookie, 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      body: corpo,
    })
    if (!r.ok) throw new Error(`POST ${r.status}`)
    this.guardar(r)
    return r.text()
  }
}

async function coletar(semestre: string, campus: string): Promise<OfertaCampus> {
  const s = new Sessao()
  await tentar(() => s.abrir(), 'abrir')
  const filtro = { 'formBusca:selectSemestre': semestre, 'formBusca:selectCampus': CAMPI_CAGR[campus] }
  const primeira = lerPaginaCagr(await tentar(() => s.post({ ...filtro, [s.botao]: s.botao }), 'busca'), parser)
  const total = primeira.total ?? 0
  const linhas = [...primeira.linhas]
  let pagina = 1
  let atual = primeira
  while (atual.temProxima) {
    pagina++
    await dormir(PAUSA_MS)
    atual = await tentar(async () => {
      const p = lerPaginaCagr(await s.post({ ...filtro, 'formBusca:dataScroller1': String(pagina) }), parser)
      if (p.pagina !== pagina) throw new Error(`página ativa ${p.pagina}, esperada ${pagina}`)
      return p
    }, `página ${pagina}`)
    linhas.push(...atual.linhas)
    if (pagina % 20 === 0) console.log(`  ${linhas.length}/${total}`)
  }
  if (linhas.length !== total) throw new Error(`${semestre}/${campus}: ${linhas.length} linhas, anunciadas ${total}`)

  const cursos: Record<string, string> = {}
  const disciplinas: Record<string, DisciplinaOfertada> = {}
  for (const l of linhas) {
    cursos[l.turma.curso] = l.nomeCurso
    const d = (disciplinas[l.codigo] ??= { nome: l.nome, turmas: [] })
    if (!d.turmas.some((t) => t.id === l.turma.id)) d.turmas.push(l.turma)
  }
  return { semestre, campus, atualizadoEm: new Date().toISOString(), cursos, disciplinas }
}

async function main() {
  let semestres = arg('semestres')?.split(',')
  if (!semestres) {
    const s = new Sessao()
    await tentar(() => s.abrir(), 'abrir')
    semestres = s.semestres
      .filter((x) => /^20\d\d[12]$/.test(x))
      .sort()
      .reverse()
      .slice(0, 2)
  }
  const indice: IndiceOferta = { atualizadoEm: '', semestres: [] }
  const datas: string[] = []
  for (const semestre of semestres) {
    const campi: string[] = []
    for (const campus of campiPedidos) {
      console.log(`${semestre} ${campus}…`)
      const oferta = await coletar(semestre, campus)
      const n = Object.values(oferta.disciplinas).reduce((a, d) => a + d.turmas.length, 0)
      console.log(`  ${Object.keys(oferta.disciplinas).length} disciplinas, ${n} turmas`)
      if (n === 0) continue
      mkdirSync(join(saida, semestre), { recursive: true })
      const arquivo = join(saida, semestre, `${campus}.json`)
      // Mantém a data anterior se nada mudou: o commit diário só acontece com mudança real.
      if (existsSync(arquivo)) {
        const antes = JSON.parse(readFileSync(arquivo, 'utf8')) as OfertaCampus
        if (JSON.stringify({ ...antes, atualizadoEm: '' }) === JSON.stringify({ ...oferta, atualizadoEm: '' })) oferta.atualizadoEm = antes.atualizadoEm
      }
      writeFileSync(arquivo, JSON.stringify(oferta))
      datas.push(oferta.atualizadoEm)
      campi.push(campus)
    }
    if (campi.length) indice.semestres.push({ semestre, campi })
  }
  if (!indice.semestres.length) throw new Error('Nada coletado.')
  // Semestres que saíram da lista não são mais publicados.
  if (!arg('semestres'))
    for (const d of readdirSync(saida)) if (/^\d{5}$/.test(d) && !semestres.includes(d)) rmSync(join(saida, d), { recursive: true })
  indice.atualizadoEm = datas.sort().at(-1)!
  writeFileSync(join(saida, 'index.json'), JSON.stringify(indice, null, 1))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
