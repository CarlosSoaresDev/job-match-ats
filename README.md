# 📄 Job Match ATS — Otimizador de Currículos Open Source

> **Ferramenta 100% gratuita e código aberto pensada como uma alternativa acessível para quem está desempregado ou sem recursos financeiros para conseguir otimizar seu currículo e aumentar as chances de passar pelos filtros automáticos dos sistemas ATS.**

![Job Match ATS](image.png)

---

## 💡 Sobre o Projeto

O **Job Match ATS** ajuda candidatos a adaptarem seus currículos para passarem pelos robôs de triagem automática (**ATS - Applicant Tracking Systems**) das empresas. 

Este projeto teve como ponto de partida a iniciativa desenvolvida durante o Bootcamp **[Riachuelo - Criando produtos com IA](https://www.dio.me/bootcamp/riachuelo-criando-produtos-com-ia)** da **DIO** com o expert **Bruno de Lima**.

Iniciado como um protótipo na plataforma **Lovable**, o sistema foi posteriormente adaptado e refatorado para funcionar de forma **100% local, independente e gratuita**, utilizando a API direta do **Google Gemini (AI SDK)**.

---

## 🔬 Metodologia de Cálculo de Match ATS e Algoritmo

O **Job Match ATS** utiliza uma **arquitetura híbrida de pontuação**: **80% do cálculo é puramente matemático e determinístico**, enquanto **20% é composto pela análise semântica da IA** (alinhamento de Cargo, Formação e Certificações).

### 🛡️ Proteção contra Alucinação da IA
A inteligência artificial toma decisões importantes referentes ao perfil (adaptando resumos, reescrevendo bullets e identificando a aderência do cargo), mas **mesmo se a IA alucinar, ela NÃO tem poder de alterar completamente a nota**. O impacto máximo da IA no score final é limitado a **20%**, garantindo que 80% da pontuação permaneça matematicamente blindada e calculada estritamente pelo código.

```
Score Final = (80% × Match Matemático de Keywords) + (20% × Avaliação Semântica da IA) + (Bônus Diferenciais)
```

### ⚖️ Régua Ponderada e Simétrica entre o "Antes" e o "Depois"
A avaliação semântica dos 20% é realizada pela IA com base nos dados reais do candidato (Cargo no histórico, Formação Acadêmica e Certificações). Para garantir total justiça e simetria na comparação exibida na tela, **a nota semântica dos 20% é somada de forma idêntica TANTO no cálculo do score inicial (Antes) QUANTO no cálculo do score otimizado (Depois)**:

- **Score Inicial (Antes):** $(80\% \times \text{Keywords no Perfil Bruto}) + (20\% \times \text{Avaliação Semântica da IA}) + \text{Diferenciais}$
- **Score Final (Depois):** $(80\% \times \text{Keywords no Perfil Otimizado}) + (20\% \times \text{Avaliação Semântica da IA}) + \text{Diferenciais}$

> 💡 Se o candidato já possui uma formação compatível ou experiência previa equivalente, ele **recebe os 20% semânticos desde a nota do Antes**. A evolução percebida na barra de match (**Antes ➔ Depois**) reflete com 100% de fidelidade o ganho conquistado na otimização dos **80% de palavras-chave** e densidade textual no documento exportado.

### 1. Extração de Palavras-Chave da Vaga em 2 Grupos (Hard vs Soft Skills)
O algoritmo lê a descrição da vaga (*Job Description*) e extrai até 25 palavras-chave altamente relevantes divididas em duas categorias:

- **⚙️ Hard Skills (Ferramentas, Linguagens e Tecnologias):**
  - Identificadas via regras de padronização estrutural: siglas em caixa alta (`AWS`, `GCP`, `SQL`, `REST`, `JWT`, `SLA`), nomes compostos com caracteres especiais (`CI/CD`, `Node.js`, `C++`, `.NET`, `Power-BI`) e padrões CamelCase (`TypeScript`, `Kubernetes`, `PostgreSQL`).
  - *Regra Estrita:* No modo padrão (fatos reais), a IA **nunca adiciona** ferramentas que o candidato não possui.
- **💡 Soft Skills e Práticas (Competências e Metodologias):**
  - Identificadas por frequência relativa na descrição da vaga (palavras com 2 ou mais ocorrências que não sejam ruído).
  - *Regra Estrita:* A IA **pode e deve** incorporar organicamente essas competências no resumo e nos bullets (ex: *metodologia ágil, trabalho em equipe, visão analítica*), pois o candidato pode possuir tais habilidades mesmo sem ter escrito explicitamente no currículo original.
- **🚫 Filtro Exaustivo de Ruído (`NOISE_WORDS`):** 
  - Uma lista exaustiva com centenas de termos elimina conectivos, preposições, artigos (em PT e EN), siglas de estados brasileiros, cidades, modalidades de trabalho (`presencial`, `remoto`), senioridade (`júnior`, `pleno`, `sênior`) e verbos genéricos de RH (`contribuir`, `atuar`, `apoiar`).

### 2. Redistribuição Inteligente de Pesos (Sem Penalização Injusta)
- **🎓 Formação Acadêmica Não-Exigida:** Se a descrição da vaga não exigir formação acadêmica, a pontuação atribuída a esse quesito na parcela semântica é **redistribuída automaticamente para o alinhamento de cargo**, impedindo que um candidato qualificado perca nota injustamente por não possuir um diploma que a vaga sequer exige.
- **⭐ Diferenciais/Bônus:** Requisitos listados como diferenciais ou desejáveis **apenas somam pontos bônus** (até +15%), nunca penalizando a pontuação se o candidato não os possuir.

### 3. Resgate Automático de Keywords e Limite Determinístico de 2 Páginas
- **✂️ Limite de 2 Páginas A4:** Para manter o documento dentro do limite recomendado do mercado (máximo 2 páginas A4), o sistema calcula o comprimento estático do texto (~5.800 caracteres). Se o limite for excedido, uma função determinística no código **omite gradualmente as experiências profissionais mais antigas**, preservando a continuidade cronológica e evitando lacunas temporais (*gaps* de emprego).
- **🛡️ Resgate de Competências Faltantes (`rescueSet`):** 
  - Se alguma experiência antiga (cortada pelo limite de 2 páginas) continha palavras-chave reais do candidato, o algoritmo **resgata automaticamente** essas palavras e as adiciona na seção **Competências** do documento.
  - Isso garante que o currículo **atinge o seu score máximo logo na 1ª otimização**, sem perder histórico relevante de competências.

---

## 📦 Injeção de Metadados e Formatos de Exportação (.DOCX vs PDF)

O **Job Match ATS** suporta exportação em dois formatos: **Documento Word (.DOCX binário nativo)** e **PDF (Impressão nativa em texto)**.

### 📄 Por que os Sistemas ATS leem melhor arquivos `.DOCX`?
A grande maioria dos softwares de recrutamento e triagem automática (**Applicant Tracking Systems** como *Gupy, Workday, Greenhouse, Taleo, Kenoby, SAP SuccessFactors*) foi construída originalmente para processar e ler a árvore de nós XML e a estrutura de metadados de arquivos em formato **OpenXML (.DOCX)**.

No **Job Match ATS**, a exportação `.docx` é gerada nativamente utilizando a especificação OpenXML, onde injetamos os seguintes **metadados nativos no container interno (`docProps/core.xml`)**:

- **Título (`Title`):** Cargo da vaga desejada.
- **Autor / Criador (`Creator`):** Nome completo do candidato.
- **Palavras-chave (`Keywords`):** Principais competências e hard skills do perfil.
- **Descrição (`Description`):** Resumo profissional otimizado.
- **Categoria (`Category`):** `curriculo`.

> 💡 Ao abrir o arquivo `.docx` gerado no Windows Explorer (*Botão direito > Propriedades > Detalhes*), todos esses metadados aparecem preenchidos nativamente. Isso permite que os robôs ATS identifiquem instantaneamente a autoria e as competências-chave do candidato antes mesmo de analisar o corpo do texto.

### 🖨️ Limitação do PDF em relação aos Metadados
O arquivo **PDF** é gerado utilizando o motor de renderização e impressão do navegador (`window.print()`).
- **Pontos Positivos:** O PDF é excelente para leitura humana, mantendo o texto 100% selecionável e visualmente idêntico em qualquer tela ou dispositivo.
- **Limitação de Metadados:** Por questões de segurança dos navegadores web, a função de impressão nativa em PDF **não grava a estrutura de metadados binários estendidos** no arquivo. 
- **Recomendação de Uso:** Para candidaturas enviadas diretamente através de robôs de triagem ATS, dê preferência ao envio do arquivo em formato **`.docx`**. Para envio direto por e-mail a recrutadores ou mensagens no LinkedIn, utilize o formato **PDF**.

---

## 🔄 Fluxo de Dados e Requisições

```mermaid
flowchart TD
    A[Currículo PDF, DOC, DOCX ou Perfil Manual] -->|1. Importação opcional - 1 Req Gemini| B(Perfil JSON no LocalStorage)
    B --> C{Aba 2: Descrição da Vaga}
    C -->|Clique em Analisar e Otimizar| D[Backend: Extração de Keywords da Vaga]
    D --> E[Cálculo do Score Matemático ORIGINAL - 80%]
    E -->|2. Requisição de IA: Otimização Textual| F[IA gera Resumo Impessoal + Bullets por Cargo]
    F --> G[Algoritmo de Resgate & Corte Determinístico para 2 Páginas]
    G --> H[Cálculo do Score Matemático OTIMIZADO - 80%]
    H -->|3. Requisição de IA: Análise Semântica| I[IA avalia 20%: Cargo, Formação exigida/compatível e Diferenciais]
    I --> J[Cálculo Composto Simétrico: 80% Matemático + 20% Semântico]
    J --> K[Exibição do Resultado + Download .DOCX com Metadados / PDF]
```

### Consumo de Requisições da API (Cota Gratuita Gemini):
1. **Importação do Currículo PDF/DOC/DOCX ou LinkedIn (opcional):** Consome **1 requisição de IA** *(processamento e extração de dados do documento via Gemini)*.
2. **Reescrita e Otimização Textual do Currículo:** Consome **1 requisição de IA** *(geração do resumo impessoal, tópicos de experiência focados em impacto e densidade estratégica de keywords)*.
3. **Análise Semântica Estruturada (Cargo, Formação e Diferenciais):** Consome **1 requisição de IA** *(a IA avalia e retorna um JSON com a equivalência de cargo, verificação se a vaga exige ou não formação acadêmica (`required: true/false`), compatibilidade de área e validação dos requisitos diferenciais)*.

> 💡 **Resumo do uso:** O processo de **Analisar e Otimizar** realiza **2 requisições de IA por vaga** (uma para a reescrita do texto e outra para a avaliação semântica dos 20%). Caso você também importe seu perfil via PDF/DOCX/LinkedIn na 1ª etapa, o processo inicial consumirá **3 requisições no total**. Como a cota gratuita do Google AI Studio oferece até 1.000 requisições diárias, você pode realizar centenas de otimizações gratuitas todos os dias!

---

## 🚀 Funcionalidades

- 📥 **Importação Multiformato (PDF, DOC, DOCX):** Importa dados pessoais, experiências, formação e competências diretamente de arquivos PDF, DOC ou DOCX (incluindo o perfil exportado do LinkedIn ou versões otimizadas baixadas anteriormente).
- 🎯 **Análise de Match ATS Híbrida:** Avalia a compatibilidade combinando 80% de precisão matemática determinística + 20% de alinhamento semântico por IA.
- 🔗 **Hiperlinks Clicáveis:** Gera links interativos e clicáveis para LinkedIn e Portfólio no PDF e no arquivo `.docx`.
- 🏷️ **Metadados OpenXML Nativos:** Injeta Título, Autor, Palavras-Chave e Descrição nas propriedades nativas do documento Word (`.docx`).
- ⚡ **Otimização Inteligente por IA:** Reescreve e formata seus tópicos de experiência, destaca palavras-chave encontradas e ausentes e sugere melhorias.
- ✍️ **Correções e Reanálise com IA (Modo Cirúrgico):** Permite ao candidato conversar ou solicitar ajustes diretos por prompt de texto (ex: tirar tecnologias, mudar o tom ou reescrever bullets) aplicando edições cirúrgicas no documento sem reescrever o currículo do zero. A IA responde diretamente a dúvidas/questionamentos do usuário (exibidas no painel *💬 Resposta da IA*). Inclui histórico cronológico das **últimas 10 solicitações da sessão**, sanitização em 3 camadas contra *Prompt Injection*.
- 📏 **Garantia de 2 Páginas Sem Gaps:** Oculta de forma determinística as experiências mais antigas quando ultrapassa 2 páginas, mantendo a continuidade cronológica.
- 🏆 **Detecção de Currículo Otimizado:** Exibe mensagem especial de confirmação quando o currículo já atingiu o nível máximo possível de match para aquela vaga.
- 🤫 **Modo "Permitir que a IA minta no seu currículo":** Opção para adaptar descrições, expandir escopos e alinhar correspondências de forma flexível.
- 💾 **Persistência no LocalStorage:** Todos os dados do perfil, vaga e resultado ficam salvos automaticamente no seu navegador. Você não perde nada ao atualizar a página.
- 🖨️ **Exportação em Texto Nativo (ATS-Friendly):** O PDF é exportado utilizando o motor de renderização nativo do navegador (via `window.print()`), garantindo um PDF em modo texto 100% selecionável.
- 📝 **Download em Formato Editável (.DOCX):** Gera um arquivo `.docx` binário OpenXML compatível com Microsoft Word, Google Docs e LibreOffice.

---

## 🤫 Entenda o recurso: "Permitir que a IA minta no seu currículo"

Esta funcionalidade foi criada para dar total controle ao usuário sobre o grau de flexibilidade da inteligência artificial ao otimizar o currículo.

### ⚠️ Considerações Éticas e Cuidados
- **Inventar experiências ou inflar responsabilidades pode ser antiético** e perigoso. Se um candidato afirmar ter liderado projetos complexos ou utilizado tecnologias que na realidade desconhece, poderá ser facilmente desqualificado durante a entrevista técnica com o recrutador ou gestor da vaga.
- Use este recurso com responsabilidade e certifique-se de que você consegue defender verbalmente e fundamentar tudo o que constar no seu currículo durante o processo seletivo!

### ⚙️ Como funciona Tecnicamente (Prompt de IA)
Quando a chave **"Permitir que a IA minta"** (`allowCreativeAdaptation`) está **DESATIVADA (Modo Factual Estrito)**:
- A instrução (*System Prompt*) enviada ao modelo LLM (Google Gemini) exige rigor estrito:
  > *"Siga estritamente os fatos fornecidos pelo usuário. NÃO adicione ferramentas/tecnologias que o candidato não possui."*

Quando a chave está **ATIVADA (Modo Flexível / Criativo)**:
- A instrução do sistema é alterada para permitir adaptação livre:
  > *"Você tem permissão para incorporar ferramentas e habilidades ausentes nos bullets de forma verossímil, priorizando maximizar a pontuação de match ATS."*

---

## 🔑 Como Funciona a Cota Gratuita da API do Google Gemini

O sistema foi arquitetado para funcionar dentro da cota **100% gratuita** do Google AI Studio.

### Estrutura de Modelos com Fallback Automático:
- **Modelo Principal:** `gemini-3.5-flash-lite` (500 requisições diárias gratuitas)
- **Modelo de Fallback (Reserva):** `gemini-3.1-flash-lite` (500 requisições diárias gratuitas)

> 💡 **Total de requisições:** Você tem até **1.000 análises/importações gratuitas por dia** utilizando uma única chave de API pessoal do Google!

---

## 🛠️ Passo a Passo para Executar o Projeto na Sua Máquina

### Método 1: Execução Fácil no Windows (Com 1 clique) ⚡
1. Baixe ou clone este repositório.
2. Dê um duplo clique no arquivo **`iniciar.bat`**.
3. O script verificará se o Node.js está instalado, instalará as dependências automaticamente e criará o arquivo de configuração `.env`.
4. Insira sua chave de API gratuita do Gemini no arquivo `.env` (quando solicitado) e pronto! O servidor iniciará automaticamente no seu navegador.

---

### Método 2: Execução via Terminal

#### 1. Pré-requisitos
- **Node.js** (versão 18 ou superior)
- **npm** (incluso no Node.js)
- Uma conta no **Google** para gerar a chave de API gratuita.

#### 2. Clonar o Repositório
```bash
git clone https://github.com/CarlosSoaresDev/job-match-ats.git
cd job-match-ats
```

#### 3. Instalar as Dependências
```bash
npm install --legacy-peer-deps
```

#### 4. Criar a Sua Chave de API Gratuita do Google Gemini
1. Acesse o portal oficial do **[Google AI Studio](https://aistudio.google.com/app/apikey)**.
2. Faça login com a sua conta do Google.
3. Clique no botão **"Create API key"** (Criar chave de API).
4. Copie a chave gerada.

#### 5. Configurar a Chave diretamente no arquivo `.env`
1. Na raiz do projeto, faça uma cópia do arquivo `.env.example` e renomeie-o para `.env` (o executável `iniciar.bat` já faz isso automaticamente).
2. **Abra o arquivo `.env` usando o Bloco de Notas** (ou qualquer editor de texto).
3. Substitua o texto e cole a sua chave do Gemini diretamente no arquivo `.env`, depois salve (`Ctrl + S`):
   ```env
   GEMINI_API_KEY=sua_chave_do_google_aqui
   ```

#### 6. Iniciar o Servidor Local
```bash
npm run dev
# ou se preferir:
npm start
```

Abra o seu navegador no endereço indicado no terminal (geralmente **`http://localhost:8080`** ou **`http://localhost:3000`**).

---

## 📖 Como Usar a Aplicação

1. **Aba Perfil:** 
   - Preencha seus dados manualmente ou clique em **Importar Currículo (PDF, DOC, DOCX)**.
   - *Instruções do LinkedIn:* No seu perfil do LinkedIn, clique no botão **"Mais"** (ou `...` ao lado de *Aprimorar perfil*) e selecione **"Salvar como PDF"**.
2. **Aba Vaga:** 
   - Cole a descrição completa da vaga desejada (*Job Description*).
3. **Analisar e Otimizar:** 
   - Escolha se deseja ativar a chave *"Permitir que a IA minta no seu currículo"* e clique no botão **Analisar e Otimizar Currículo**.
4. **Exportar PDF ou Baixar Editável (.DOCX):** 
   - Clique em **Exportar PDF** para gerar um PDF em texto nativo pronto para envio.
   - Clique em **Baixar editável** para obter o currículo em formato de documento Word (`.docx` com metadados), permitindo que você altere, edite ou reimporte o próprio `.docx` para calcular a nova nota.

---

## 📜 Licença (Uso Não-Comercial)

Este projeto é disponibilizado sob a licença **Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)**.

- ✅ **Permitido:** Uso pessoal, educacional, modificações, contribuições e compartilhamento gratuito.
- ❌ **Proibido:** Uso comercial de qualquer tipo. É estritamente proibido pegar este código-fonte para criar serviços pagos (SaaS), vender o sistema ou monetizar sobre a ferramenta sem autorização prévia.

Consulte o arquivo `LICENSE` para ler os termos completos.

---

<p align="center">
  <strong><a href="https://carlossoares.dev">carlossoares.dev</a></strong>
</p>
