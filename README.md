# EasyGrad

Mostra, de um jeito claro, **quanto falta para você se formar** na UFSC: o que já foi cumprido, o que falta, o que já pode cursar, o caminho crítico de pré-requisitos e uma estimativa realista de formatura.

Os dados vêm da página **Controle Curricular** do [SisAcad](https://sisacad.inf.ufsc.br/). Ela já traz o currículo do aluno (com a versão certa), as regras de integralização e a situação de cada disciplina. Por isso o EasyGrad funciona para **qualquer curso**.

## Como usar

1. No SisAcad, abra **Discente → Controle Curricular**.
2. Salve a página (Ctrl+S / ⌘+S, "Página da Web").
3. Abra o EasyGrad e arraste o arquivo `.html`.

O arquivo é lido no navegador e fica salvo só nele (`localStorage`). Nada é enviado a servidor.

## Telas

- **Painel**: porcentagem do curso, previsões de formatura (mais cedo possível e no ritmo médio), cada requisito com barra de progresso, caminho crítico e prioridades.
- **O que falta**: obrigatórias separadas em cursando, liberadas e bloqueadas (mostrando o que falta para liberar), além de estágio, projetos, TCC e optativas.
- **Mapa do curso**: a matriz por fase. Ao clicar numa disciplina, aparece o que vem antes dela e o que depende dela.
- **Optativas**: progresso nas áreas (regra "4 das 6 áreas") e as optativas liberadas em cada uma.
- **Planejador**: os próximos semestres em colunas, com sugestão automática. Dá para arrastar disciplinas, e cada mudança valida pré-requisitos e o limite de carga. Mostra o que ainda faltaria ao fim do plano.
- **Montar grade**: com a oferta de turmas do CAGR (semestre e campus), escolha disciplinas — o app sugere as do seu planejamento e as liberadas — e, em cada uma, as turmas ou o professor. Mostra todas as combinações sem choque de horário numa grade semanal, ordenáveis por menos dias ou menos janelas, com vagas, turmas do seu curso e o total de aulas frente aos limites do currículo.
- **Desempenho** (opcional, com o PDF do histórico do CAGR): evolução do IA/IAA, carga aprovada e reprovada por semestre, tentativas de cada disciplina e o histórico completo. Só notas e semestres são guardados; CPF, RG e outros dados pessoais do PDF são descartados.

## Como funciona

| Arquivo | O que faz |
|---|---|
| `src/core/parseSisacad.ts` | Lê o HTML salvo: aluno, currículo, critérios, disciplinas, extracurriculares e sugestão. |
| `src/core/expr.ts` | Interpreta pré-requisitos (`EEL7055 e LLV7801 e c5>=72`, com `ou` e parênteses) e equações de critério (`p2+c1`, `a1,2,3,4,5,6{4}#p2`). |
| `src/core/planner.ts` | Sugestão de plano semestral (prioriza as cadeias mais longas) e validação de um plano. |
| `src/core/historico.ts` | Lê o PDF do histórico (duas colunas) a partir das posições dos textos extraídos pelo pdf.js. |
| `src/core/turmas.ts` | Horários da UFSC (`2.1010-2 / sala`), choques e geração das combinações de turmas. |
| `src/core/cagr.ts` + `scripts/coletar-turmas.ts` | Coletor da oferta pública de turmas do CAGR (busca por semestre e campus, paginação, conferência do total anunciado). |
| `src/core/engine.ts` | Calcula cada critério (integralizado, previsto e com atividades complementares), o status das disciplinas, os níveis, o caminho crítico e a previsão. |

O motor é conferido contra os números que o próprio SisAcad exibe. Uma página real em `fixtures/private/sisacad.html` e um histórico em `fixtures/private/historico.pdf` (ambos ignorados pelo git) ativam esses testes. Os exemplos versionados em `src/exemplo/` são **fictícios**.

## Desenvolvimento

```bash
npm install
npm run dev     # servidor local
npm test        # testes
npm run build   # gera dist/
```

O workflow `.github/workflows/deploy.yml` roda os testes e, na branch padrão (`master`), publica no GitHub Pages. Para isso, ative em *Settings → Pages → Source: GitHub Actions*.

### Oferta de turmas

O workflow `.github/workflows/turmas.yml` roda todo dia (e pode ser disparado à mão em *Actions*): coleta os dois semestres regulares mais recentes de todos os campi, grava em `public/turmas/<semestre>/<campus>.json` no branch órfão `dados` (só faz commit se algo mudou) e dispara uma nova publicação do site, que baixa esse branch antes do build. Para rodar localmente:

```bash
npx tsx scripts/coletar-turmas.ts                       # tudo, em public/turmas (ignorado pelo git)
npx tsx scripts/coletar-turmas.ts --semestres 20271 --campi FLO
```

> Estimativas não oficiais. Confirme sempre com a coordenação do curso.
