import { useCallback, useEffect, useState } from 'react'

const cache = new Map<string, Promise<unknown>>()

function buscar<T>(caminho: string): Promise<T> {
  let p = cache.get(caminho)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}${caminho}`).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`)
      return r.json()
    })
    p.catch(() => cache.delete(caminho))
    cache.set(caminho, p)
  }
  return p as Promise<T>
}

export type Carga<T> = { estado: 'carregando' } | { estado: 'erro' } | { estado: 'ok'; dados: T }

/** JSON estático publicado junto com o site (ex.: turmas/index.json). */
export function useJson<T>(caminho: string | null): Carga<T> {
  const [r, setR] = useState<{ caminho: string | null; carga: Carga<T> }>({ caminho, carga: { estado: 'carregando' } })
  useEffect(() => {
    if (!caminho) return
    let vivo = true
    buscar<T>(caminho).then(
      (dados) => vivo && setR({ caminho, carga: { estado: 'ok', dados } }),
      () => vivo && setR({ caminho, carga: { estado: 'erro' } }),
    )
    return () => {
      vivo = false
    }
  }, [caminho])
  return r.caminho === caminho ? r.carga : { estado: 'carregando' }
}

/** Estado salvo no localStorage; relê quando a chave muda. */
export function usePersistente<T>(chave: string, inicial: T) {
  const ler = useCallback((): T => {
    try {
      const s = localStorage.getItem(chave)
      if (s) return { ...inicial, ...(JSON.parse(s) as T) }
    } catch {
      /* valor corrompido: usa o inicial */
    }
    return inicial
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  const [v, setV] = useState<{ chave: string; valor: T }>(() => ({ chave, valor: ler() }))
  const valor = v.chave === chave ? v.valor : ler()
  const salvar = useCallback(
    (novo: T) => {
      localStorage.setItem(chave, JSON.stringify(novo))
      setV({ chave, valor: novo })
    },
    [chave],
  )
  return [valor, salvar] as const
}
