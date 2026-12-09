import { useRef, useState } from 'react'
import { ErroImportacao, parseSisacad } from '../core/parseSisacad'
import { parseHistoricoLinhas, type Historico } from '../core/historico'
import type { DadosSisacad } from '../core/types'
import { Icone } from './comum'

export function Importar({ aoImportar, aoCancelar }: { aoImportar: (d: DadosSisacad, h?: Historico) => void; aoCancelar?: () => void }) {
  const [erro, setErro] = useState<string | null>(null)
  const [arrastando, setArrastando] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const processar = async (arquivo: File | undefined) => {
    if (!arquivo) return
    setErro(null)
    try {
      const html = await arquivo.text()
      aoImportar(parseSisacad(html))
    } catch (e) {
      setErro(
        e instanceof ErroImportacao
          ? e.message
          : 'Não consegui ler este arquivo. Confira se é a página "Controle Curricular" do SisAcad salva como HTML.',
      )
    }
  }

  const usarExemplo = async () => {
    const [{ default: html }, { linhasHistoricoExemplo }] = await Promise.all([
      import('../exemplo/sisacad-exemplo.html?raw'),
      import('../exemplo/historicoExemplo'),
    ])
    aoImportar(parseSisacad(html), { ...parseHistoricoLinhas(linhasHistoricoExemplo), importadoEm: new Date().toISOString() })
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-acento">EasyGrad</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Quanto falta para você se formar?</h1>
          <p className="mt-3 text-texto-2">
            Importe sua página do SisAcad e veja, de um jeito claro, o que já foi cumprido, o que falta e o caminho até a formatura.
          </p>
        </div>
        {aoCancelar && (
          <button onClick={aoCancelar} className="rounded-full p-2 text-texto-2 hover:bg-borda/60" aria-label="Fechar">
            <Icone nome="fechar" className="size-5" />
          </button>
        )}
      </div>

      <ol className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          <>
            Entre no{' '}
            <a className="font-medium text-acento underline-offset-2 hover:underline" href="https://sisacad.inf.ufsc.br/" target="_blank" rel="noreferrer">
              SisAcad
            </a>{' '}
            e abra <b>Discente → Controle Curricular</b>.
          </>,
          <>
            Salve a página: <b>Ctrl+S</b> (ou ⌘+S), formato “Página da Web”.
          </>,
          <>Arraste o arquivo <b>.html</b> salvo para o quadro abaixo.</>,
        ].map((t, i) => (
          <li key={i} className="flex gap-3 rounded-xl border border-borda bg-superficie p-4 text-sm">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-acento-trilho text-xs font-semibold text-acento-forte">
              {i + 1}
            </span>
            <span className="text-texto-2">{t}</span>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setArrastando(true)
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault()
          setArrastando(false)
          processar(e.dataTransfer.files[0])
        }}
        className={`flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-14 transition ${
          arrastando ? 'border-acento bg-acento-trilho' : 'border-borda bg-superficie hover:border-acento-claro'
        }`}
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-acento-trilho text-acento">
          <Icone nome="upload" className="size-6" />
        </span>
        <span className="font-medium">Arraste o arquivo aqui ou clique para escolher</span>
        <span className="text-sm text-texto-2">SisAcad - Sistema Acadêmico Experimental.html</span>
      </button>
      <input ref={input} type="file" accept=".html,.htm,text/html" className="hidden" onChange={(e) => processar(e.target.files?.[0])} />

      {erro && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-critico-fundo px-4 py-3 text-sm text-critico" role="alert">
          <Icone nome="alerta" className="mt-0.5 size-4 shrink-0" />
          {erro}
        </p>
      )}

      <div className="mt-6 flex flex-col items-center gap-2 text-center text-sm text-texto-2">
        <button onClick={usarExemplo} className="font-medium text-acento hover:underline">
          Ver com dados de exemplo
        </button>
        <p className="flex items-center gap-1.5">
          <Icone nome="cadeado" className="size-3.5" />
          O arquivo é lido no seu navegador e fica salvo só nele. Nenhum dado é enviado.
        </p>
      </div>
    </div>
  )
}
