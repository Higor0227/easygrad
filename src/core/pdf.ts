import type { ItemTexto } from './historico'

/** Interface mínima do pdf.js usada aqui (permite usar o build do navegador ou o "legacy" do Node). */
interface PdfJs {
  getDocument(src: { data: Uint8Array; disableFontFace?: boolean; isEvalSupported?: boolean }): {
    promise: Promise<{
      numPages: number
      getPage(n: number): Promise<{
        getViewport(o: { scale: number }): { width: number }
        getTextContent(): Promise<{ items: unknown[] }>
      }>
    }>
    destroy?(): Promise<void>
  }
}

/** Extrai os textos de cada página com a posição (x, y). */
export async function extrairItensPdf(pdfjs: PdfJs, dados: Uint8Array) {
  const tarefa = pdfjs.getDocument({ data: dados, disableFontFace: true, isEvalSupported: false })
  const doc = await tarefa.promise
  const paginas: { largura: number; itens: ItemTexto[] }[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const pagina = await doc.getPage(n)
    const { items } = await pagina.getTextContent()
    paginas.push({
      largura: pagina.getViewport({ scale: 1 }).width,
      itens: (items as { str?: string; transform?: number[] }[])
        .filter((i) => typeof i.str === 'string' && i.transform)
        .map((i) => ({ x: i.transform![4], y: i.transform![5], texto: i.str! })),
    })
  }
  await tarefa.destroy?.()
  return paginas
}
