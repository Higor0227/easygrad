import { useCallback, useEffect, useState } from 'react'
import { sugerirPlano, type Plano } from '../core/planner'
import type { DadosSisacad } from '../core/types'

const chave = (d: DadosSisacad) => `easygrad:plano:v1:${d.aluno.matricula || 'anon'}:${d.curriculo.versao}`

function carregar(d: DadosSisacad): Plano {
  try {
    const s = localStorage.getItem(chave(d))
    if (s) {
      const p = JSON.parse(s) as Plano
      if (Array.isArray(p.semestres)) return p
    }
  } catch {
    /* ignora plano corrompido */
  }
  return sugerirPlano(d, 432)
}

/** Plano de semestres salvo neste navegador, por aluno e versão do currículo. */
export function usePlano(dados: DadosSisacad) {
  const [plano, setPlano] = useState<Plano>(() => carregar(dados))
  useEffect(() => setPlano(carregar(dados)), [dados])
  const salvar = useCallback(
    (p: Plano) => {
      localStorage.setItem(chave(dados), JSON.stringify(p))
      setPlano(p)
    },
    [dados],
  )
  return [plano, salvar] as const
}
