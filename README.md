# 📄 Job Match ATS — Otimizador de Currículos Open Source

> **Ferramenta 100% gratuita e de código aberto desenvolvida para candidatos que buscam otimizar seu currículo, alinhar competências com descrições de vagas e aumentar exponencialmente as chances de aprovação nos filtros automáticos dos sistemas ATS.**

![Job Match ATS](jobmatchats2.png)

---

## 💡 Sobre o Projeto

O **Job Match ATS** ajuda candidatos a adaptarem seus currículos para passarem pelos robôs de triagem automática (**ATS - Applicant Tracking Systems**) das empresas. 

Este projeto teve como ponto de partida a iniciativa desenvolvida durante o Bootcamp **[Riachuelo - Criando produtos com IA](https://www.dio.me/bootcamp/riachuelo-criando-produtos-com-ia)** da **DIO** com o expert **Bruno de Lima**.

Iniciado como um protótipo na plataforma **Lovable**, o sistema foi refatorado e expandido para funcionar de forma **100% local, independente e gratuita**, utilizando a integração direta com a API do **Google Gemini**.

---

## 🎯 Fluxo Sequencial da Aplicação

Para garantir total precisão dos dados, simetria nas métricas e consistência histórica, o **Job Match ATS** opera em um fluxo estritamente sequencial:

```
[1. Perfil] ➔ [2. Vaga] ➔ [3. Análise Obrigatória] ➔ [4. Otimização por IA] ➔ [5. Correções] ➔ [6. Exportação]
```

1. **Preenchimento ou Importação do Perfil:** Insira seus dados ou importe um currículo anterior (PDF, DOC ou DOCX).
2. **Descrição da Vaga:** Cole a descrição (*Job Description*) da oportunidade desejada.
3. **Análise de Compatibilidade (Obrigatória):** O sistema extrai e fixa as palavras-chave da vaga, calculando a nota inicial do seu currículo original (**"Antes"**).
4. **Otimização do Currículo com IA:** Habilitada **somente após a realização da análise**, gerando o resumo impessoal e os tópicos de experiência alinhados à vaga (**"Depois"**).
5. **Correções e Reanálise:** Permite enviar instruções diretas ou tirar dúvidas com a IA para ajustar trechos específicos.
6. **Exportação Final:** Baixe o arquivo pronto em **.DOCX** (com metadados OpenXML nativos) ou **PDF**.

---

## 🔬 Metodologia de Cálculo de Match ATS e Algoritmo

O **Job Match ATS** utiliza uma **arquitetura de pontuação composta**: **80% do cálculo é puramente matemático e determinístico**, enquanto **20% é composto pela análise semântica da IA** (alinhamento de Cargo, Formação Acadêmica, Certificações e Diferenciais).

### 🛡️ Transparência e Blindagem Matemática
A inteligência artificial adapta resumos, reescreve tópicos de experiência e identifica a aderência de requisitos, mas o seu impacto no score total é limitado a **20%**. A parcela principal (**80%**) permanece matematicamente blindada e calculada estritamente pelo algoritmo com base na presença real de palavras-chave no texto.

$$\text{Score Final} = (80\% \times \text{Match Matemático de Keywords}) + (20\% \times \text{Avaliação Semântica da IA})$$

---

### 🔑 Extração Única por Vaga e Cache Determinístico de Keywords (`keywordsCache`)

A extração e refinamento de palavras-chave da vaga ocorrem **uma única vez por sessão de análise**:

1. **Início da Análise (`analyzeOriginalResume`):** O cache de palavras-chave é limpo (`clearKeywordsCache()`) e a IA refina os termos da vaga pela 1ª vez.
2. **Fixação do Denominador ($N$):** A quantidade total de termos da vaga ($N$) é registrada e mantida constante durante toda a sessão.
3. **Avaliação Autônoma "Antes" vs "Depois":**
   - **Score Inicial (Antes):** $\frac{\text{Keywords encontradas no Perfil Original}}{N} \times 100$
   - **Score Otimizado (Depois):** $\frac{\text{Keywords encontradas no Perfil Otimizado}}{N} \times 100$

> 💡 Como o total de palavras-chave da vaga ($N$) é exatamente o mesmo nas duas etapas, cada nova palavra-chave adicionada ao currículo eleva diretamente a nota matemática (80%).

---

### 🧠 Regra da Parcela Semântica (20%)

- **Otimização Padrão:** Reutiliza o `semanticScore` (20%) calculado na Análise Inicial, evitando requisições desnecessárias à IA e impedindo variações probabilísticas do modelo de linguagem.
- **Correções e Adaptação Criativa:** Quando o usuário envia uma instrução em *"Correções e Reanálise"* ou ativa a *"Adaptação Criativa"*, a IA reavalia os 20% semânticos para verificar se novos diferenciais da vaga foram preenchidos, permitindo somar pontos bônus.

---

### 1. Extração Inteligente de Palavras-Chave (Regex + IA)
- **1ª Etapa (Varredura por Regex):** Captura candidatos a termos técnicos na descrição da vaga (siglas em caixa alta, termos compostos, CamelCase, linguagens e ferramentas).
- **2ª Etapa (Refinamento por IA):** O modelo **Google Gemini** unifica expressões compostas reais do mercado (ex: `"testes"` + `"unitários"` $\rightarrow$ `"testes unitários"`) e elimina termos irrelevantes.

---

### 2. Resgate Automático de Keywords e Limite de 2 Páginas
- **✂️ Limite de 2 Páginas A4:** O algoritmo limita deterministicamente o volume do documento em no máximo 2 páginas A4, omitindo gradualmente as experiências profissionais mais antigas se o limite for ultrapassado.
- **🛡️ Resgate de Competências Faltantes:** Se uma experiência omitida pelo limite de páginas contiver palavras-chave relevantes, o sistema as consolida na seção **Competências** do documento.

---

## 📦 Injeção de Metadados e Formatos de Exportação (.DOCX vs PDF)

O **Job Match ATS** suporta exportação em **Documento Word (.DOCX binário OpenXML nativo)** e **PDF (Impressão nativa em texto)**.

### 📄 Metadados OpenXML Nativos (.DOCX)
No arquivo `.docx` gerado, o sistema injeta os seguintes metadados no container (`docProps/core.xml`):
- **Título (`Title`):** Cargo da vaga desejada.
- **Autor / Criador (`Creator`):** Nome completo do candidato.
- **Palavras-chave (`Keywords`):** Principais competências e hard skills do perfil.
- **Descrição (`Description`):** Resumo profissional otimizado.
- **Categoria (`Category`):** `curriculo`.

### 🖨️ Formato PDF
Gerado através da impressão vetorial nativa do navegador (`window.print()`), com texto 100% selecionável.

---

## 🔄 Fluxo de Dados e Requisições

```mermaid
flowchart TD
    A[Perfil Manual ou Importado PDF/DOCX] --> B(Perfil no LocalStorage)
    B --> C[Aba Vaga: Descrição do Cargo]
    C -->|1. Clique em Analisar Compatibilidade| D[Backend: Limpa Cache & Extrai Regex]
    D --> E[Gemini: Refina e Cacheia Keywords da Vaga]
    E --> F[Calcula Score Original: 80% Math + 20% Semântico]
    F --> G{Aba Análise Concluída}
    G -->|2. Clique em Otimizar com IA| H[Gemini: Gera Resumo Impessoal + Bullets de Impacto]
    H --> I[Corte de 2 Páginas + Resgate de Competências]
    I --> J[Calcula Score Otimizado 80% Math + 20% Semântico Mantido ou Reavaliado]
    J --> K[Aba Otimização: Exibe Comparativo + Ajustes Cirúrgicos / Exportação .DOCX e PDF]
```

## 🎨 Modo Avançado: Adaptação Criativa & Expansão de Responsabilidades

O sistema oferece um interruptor configurável na interface chamado **"Permitir Adaptação Criativa" (`allowCreative`)**:

### 🔒 Modo Rigoroso (`allowCreative` = false — Padrão)
- **Fidelidade Factual Absoluta:** A IA é estritamente proibida de inventar ou adicionar qualquer tecnologia, ferramenta, acrônimo ou experiência que não esteja expressamente escrita na ficha do seu perfil original.
- **Segurança Total:** Garante 0% de risco de adicionar termos desconhecidos ao seu currículo.

### ⚡ Modo Adaptação Criativa (`allowCreative` = true)
- **Expansão de Responsabilidades e Práticas:** A IA recebe permissão para enriquecer as descrições dos bullets e competências com práticas plausíveis do mercado e ferramentas relacionadas exigidas pela vaga.
- **Elevação do Score de Match:** Ao incorporar termos e práticas desejadas pela vaga de forma orgânica, a nota matemática (80%) e a semântica (20% de diferenciais) aumentam significativamente.
- **Preservação Cronológica:** Mesmo no modo criativo, **empresas, cargos ocupados e períodos cronológicos permanecem 100% intocados e protegidos**.

> ⚠️ **ATENÇÃO E CUIDADOS OBRIGATÓRIOS AO USAR O MODO CRIATIVO:**
> 1. **Revisão Humana Obrigatória:** O candidato DEVE obrigatoriamente ler e revisar todas as frases geradas antes de exportar e enviar o documento a recrutadores.
> 2. **Alinhamento com Entrevistas Técnicas:** Nunca mantenha no currículo tecnologias com as quais você não se sinta confortável para responder em uma entrevista técnica de alinhamento.
> 3. **Ajuste via Correções:** Se o modo criativo adicionar algo que você não domine, utilize o campo de **"Correções e Reanálise"** para solicitar a remoção imediata do termo (ex: *"Remova a ferramenta Kafka"*).

---

## 🚀 Funcionalidades

- 📥 **Importação Multiformato (PDF, DOC, DOCX):** Extrai dados de currículos anteriores ou perfis do LinkedIn.
- 🔒 **Persistência Seletiva no LocalStorage:** Salva o perfil do candidato (`ats-resume-profile-v1`) no navegador e limpa análises antigas ao iniciar uma nova execução.
- 🎯 **Análise de Match ATS Híbrida:** Avalia a compatibilidade combinando 80% de precisão matemática determinística + 20% de alinhamento semântico por IA.
- 🔗 **Hiperlinks Clicáveis:** Gera links interativos para LinkedIn e Portfólio no PDF e no arquivo `.docx`.
- 🏷️ **Metadados OpenXML Nativos:** Injeta Título, Autor, Palavras-Chave e Descrição nas propriedades internas do Word (`.docx`).
- ⚡ **Otimização Inteligente por IA:** Reescreve tópicos em linguagem impessoal e nominalizada com foco em resultados.
- ✍️ **Correções e Reanálise com IA:** Permite enviar instruções diretas por texto reanalisando e atualizando a nota.
- 📏 **Garantia de 2 Páginas:** Limita o documento em 2 páginas A4, resgatando competências de cargos omitidos.

---

## 🔑 Como Obter a Chave de API Gratuita (Google AI Studio)

O sistema utiliza os modelos da família Gemini no **Google AI Studio**, que disponibiliza uma cota gratuita robusta para uso pessoal:

1. Acesse o **[Google AI Studio](https://aistudio.google.com/app/apikey)** e faça login com sua conta Google.
2. Clique no botão **"Create API key"** (Criar chave de API).
3. Selecione um projeto ou crie um novo e confirme a criação.
4. Copie a chave gerada (ela começa com `AIzaSy...`) e cole-a no arquivo `.env` da aplicação (`GEMINI_API_KEY=sua_chave_aqui`).

- **Cota Gratuita dos Modelos Selecionados:** Os modelos escolhidos para esta aplicação (`gemini-3.5-flash-lite` e `gemini-3.1-flash-lite`) possuem uma cota de **500 requisições gratuitas por dia cada** no plano gratuito do Google AI Studio (com limite de 15 requisições por minuto).
- **Modelo Principal:** `gemini-3.5-flash-lite`.
- **Modelo de Fallback Automático:** `gemini-3.1-flash-lite`. Caso o modelo principal atinja a cota diária ou sofra indisponibilidade momentânea, o sistema chaveia automaticamente para este modelo de reserva.
- **Cota Total Combinada:** Como a aplicação utiliza failover automático entre os 2 modelos selecionados, você possui um total de **1.000 requisições gratuitas por dia**.

### 📊 Consumo e Arquitetura Modular de Requisições:

Para **minimizar alucinações da IA e garantir máxima precisão**, o sistema adota uma **Arquitetura Modular de Requisições (Single-Responsibility Pattern)**. Em vez de enviar prompts longos e confusos solicitando várias tarefas ao mesmo tempo, a aplicação divide a execução em chamadas isoladas e altamente especializadas:

- **Importação de Currículo (PDF / DOC / DOCX) — 1 Requisição:**  
  *Por que 1 requisição?* Focada exclusivamente em ler a estrutura de arquivos externos e extrair campos padronizados (Nome, Cargos, Períodos, Formação e Competências) para o perfil do candidato.

- **Análise Inicial de Compatibilidade — 2 Requisições:**  
  *Por que 2 requisições?*  
  1. **1ª Chamada (Extração de Keywords):** Especializada unicamente em unificar termos compostos da vaga (ex: `"testes unitários"`) e descartar termos genéricos de RH.  
  2. **2ª Chamada (Análise Semântica de 20%):** Especializada unicamente em avaliar o alinhamento de Cargo, Formação Acadêmica, Certificações e Diferenciais.

- **Otimização do Currículo — 1 Requisição:**  
  *Por que 1 requisição?* Focada unicamente em reescrever os tópicos de experiência em tom impessoal/nominalizado e focado em resultados, reutilizando as palavras-chave já fixadas no cache da análise inicial.

- **Correções e Reanálise — 2 Requisições por Instrução:**  
  *Por que 2 requisições?*  
  1. **1ª Chamada (Reescrita Cirúrgica):** Focada unicamente em aplicar a instrução exata enviada pelo usuário mantendo o restante do currículo intocado.  
  2. **2ª Chamada (Reavaliação Semântica):** Focada unicamente em verificar se a alteração atendeu a algum novo diferencial bônus da vaga.

Com a cota total de **1.000 requisições diárias** somando ambos os modelos (`gemini-3.5-flash-lite` + `gemini-3.1-flash-lite`), essa arquitetura modular permite realizar mais de **200 fluxos de otimização completos por dia** sem qualquer custo.

---

## 🛠️ Passo a Passo para Executar o Projeto

### Método 1: Execução com 1 Clique no Windows ⚡
1. Baixe ou clone este repositório.
2. Dê um duplo clique no arquivo **`iniciar.bat`**.
3. O script verificará o Node.js, instalará as dependências e criará o arquivo `.env`.
4. Insira sua chave de API do Gemini no arquivo `.env` quando solicitado e a aplicação abrirá no seu navegador.

---

### Método 2: Execução via Terminal

#### 1. Pré-requisitos
- **Node.js** (versão 18 ou superior)
- **npm** (incluso no Node.js)
- Uma chave de API gratuita do **Google AI Studio**.

#### 2. Clonar o Repositório
```bash
git clone https://github.com/CarlosSoaresDev/job-match-ats.git
cd job-match-ats
```

#### 3. Instalar Dependências
```bash
npm install --legacy-peer-deps
```

#### 4. Criar a Chave de API do Google Gemini
1. Acesse o **[Google AI Studio](https://aistudio.google.com/app/apikey)**.
2. Clique em **"Create API key"** e copie a chave.

#### 5. Configurar o Arquivo `.env`
1. Crie um arquivo `.env` na raiz do projeto baseado no `.env.example`:
   ```env
   GEMINI_API_KEY=sua_chave_do_google_aqui
   ```

#### 6. Iniciar o Servidor Local
```bash
npm run dev
```
Abra o navegador no endereço indicado (ex: `http://localhost:3000` ou `http://localhost:8080`).

---

## 📜 Licença (Uso Não-Comercial)

Este projeto é disponibilizado sob a licença **Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)**.

- ✅ **Permitido:** Uso pessoal, educacional, modificações, contribuições e compartilhamento gratuito.
- ❌ **Proibido:** Uso comercial de qualquer tipo. É proibido utilizar este código-fonte para criar serviços pagos (SaaS), vender o sistema ou monetizar sobre a ferramenta.

Consulte o arquivo `LICENSE` para os termos completos.

---

<p align="center">
  <strong><a href="https://carlossoares.dev">carlossoares.dev</a></strong>
</p>
