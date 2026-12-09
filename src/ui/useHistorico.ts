import { useCallback, useState } from 'react'
import { itensParaLinhas, parseHistoricoLinhas, type Historico } from '../core/historico'

const CHAVE = 'easygrad:historico:v1'

function ler(): Historico | null {
  try {
    const s = localStorage.getItem(CHAVE)
    return s ? (JSON.parse(s) as Historico) : null
  } catch {
    return null
  }
}

export function apagarHistorico() {
  localStorage.removeItem(CHAVE)
}

/** Só semestres, disciplinas, notas e índices: nenhum dado pessoal do PDF é guardado. */
export function useHistorico() {
  const [historico, setHistorico] = useState<Historico | null>(ler)
  const salvar = useCallback((h: Historico | null) => {
    if (h) localStorage.setItem(CHAVE, JSON.stringify(h))
    else localStorage.removeItem(CHAVE)
    setHistorico(h)
  }, [])
  return [historico, salvar] as const
}

/** Lê o PDF do histórico no navegador (pdf.js carregado só quando necessário). */
export async function lerHistoricoPdf(arquivo: File): Promise<Historico> {
  const [pdfjs, { default: worker }, { extrairItensPdf }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    import('../core/pdf'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const paginas = await extrairItensPdf(pdfjs as never, new Uint8Array(await arquivo.arrayBuffer()))
  return { ...parseHistoricoLinhas(itensParaLinhas(paginas)), importadoEm: new Date().toISOString() }
}
