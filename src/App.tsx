import { useMemo, useState } from 'react'
import { Motor } from './core/engine'
import { Icone } from './ui/comum'
import { Falta } from './ui/Falta'
import { Grade } from './ui/Grade'
import { Importar } from './ui/Importar'
import { Mapa } from './ui/Mapa'
import { Optativas } from './ui/Optativas'
import { Painel } from './ui/Painel'
import { Desempenho } from './ui/Desempenho'
import { Planejador } from './ui/Planejador'
import { useHistorico } from './ui/useHistorico'
import { useDados } from './ui/store'

type Aba = 'painel' | 'falta' | 'mapa' | 'optativas' | 'planejador' | 'grade' | 'desempenho'

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'painel', rotulo: 'Painel' },
  { id: 'falta', rotulo: 'O que falta' },
  { id: 'mapa', rotulo: 'Mapa do curso' },
  { id: 'optativas', rotulo: 'Optativas' },
  { id: 'planejador', rotulo: 'Planejador' },
  { id: 'grade', rotulo: 'Montar grade' },
  { id: 'desempenho', rotulo: 'Desempenho' },
]

export default function App() {
  const [dados, salvar] = useDados()
  const [historico, salvarHistorico] = useHistorico()
  const [aba, setAba] = useState<Aba>('painel')
  const [importando, setImportando] = useState(false)
  const motor = useMemo(() => (dados ? new Motor(dados) : null), [dados])

  if (!dados || !motor || importando) {
    return (
      <Importar
        aoImportar={(d, h) => {
          salvar(d)
          if (h) salvarHistorico(h)
          setImportando(false)
          setAba('painel')
        }}
        aoCancelar={dados ? () => setImportando(false) : undefined}
      />
    )
  }

  const irPara = (a: Aba) => {
    setAba(a)
    window.scrollTo({ top: 0 })
  }
  const importadoEm = new Date(dados.importadoEm).toLocaleDateString('pt-BR')

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-borda bg-superficie/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 pt-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-acento">EasyGrad</p>
            <p className="truncate text-sm text-texto-2">
              <span className="font-medium text-texto">{dados.aluno.nome || 'Aluno'}</span> · {dados.curriculo.curso || dados.aluno.curso} ·
              currículo {dados.curriculo.versao}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => setImportando(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-borda px-3 py-1.5 text-sm hover:bg-fundo"
              title={`Dados importados em ${importadoEm}`}
            >
              <Icone nome="upload" />
              <span className="hidden sm:inline">Atualizar dados</span>
            </button>
            <button
              onClick={() => {
                if (confirm('Apagar os dados salvos neste navegador?')) {
                  salvar(null)
                  salvarHistorico(null)
                }
              }}
              className="rounded-full px-3 py-1.5 text-sm text-texto-2 hover:bg-fundo"
            >
              Sair
            </button>
          </div>
        </div>
        <nav className="mx-auto max-w-7xl overflow-x-auto px-4" aria-label="Seções">
          <ul className="flex gap-1">
            {ABAS.map((a) => (
              <li key={a.id}>
                <button
                  onClick={() => irPara(a.id)}
                  aria-current={aba === a.id ? 'page' : undefined}
                  className={`border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition ${
                    aba === a.id ? 'border-acento font-medium text-texto' : 'border-transparent text-texto-2 hover:text-texto'
                  }`}
                >
                  {a.rotulo}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {aba === 'painel' && <Painel motor={motor} irPara={irPara} />}
        {aba === 'falta' && <Falta motor={motor} irPara={irPara} />}
        {aba === 'mapa' && <Mapa motor={motor} />}
        {aba === 'optativas' && <Optativas motor={motor} />}
        {aba === 'planejador' && <Planejador motor={motor} />}
        {aba === 'grade' && <Grade motor={motor} />}
        {aba === 'desempenho' && <Desempenho historico={historico} aoImportar={salvarHistorico} aoApagar={() => salvarHistorico(null)} />}
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-texto-3">
        Dados do SisAcad importados em {importadoEm}. Estimativas não oficiais; confirme com a coordenação do curso.
      </footer>
    </div>
  )
}
