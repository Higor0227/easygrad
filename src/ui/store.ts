import { useCallback, useState } from 'react'
import type { DadosSisacad } from '../core/types'

const CHAVE = 'easygrad:dados:v1'

function ler(): DadosSisacad | null {
  try {
    const s = localStorage.getItem(CHAVE)
    return s ? (JSON.parse(s) as DadosSisacad) : null
  } catch {
    return null
  }
}

/** Os dados ficam só neste navegador (localStorage). Nada é enviado a servidor. */
export function useDados() {
  const [dados, setDados] = useState<DadosSisacad | null>(ler)
  const salvar = useCallback((d: DadosSisacad | null) => {
    if (d) localStorage.setItem(CHAVE, JSON.stringify(d))
    else localStorage.removeItem(CHAVE)
    setDados(d)
  }, [])
  return [dados, salvar] as const
}
