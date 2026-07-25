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

O **Job Match ATS** utiliza uma **abordagem puramente matemática e determinística** para calcular o percentual de aderência (*Match Score*). A inteligência artificial é utilizada **exclusivamente para a reescrita e otimização textual** do currículo, enquanto a nota de compatibilidade é calculada via algoritmo estrito no código.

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

### 2. Cálculo Determinístico do Score de Match
$$MatchScore = \left( \frac{\text{Quantidade de Keywords Presentes no Documento Exportado}}{\text{Total de Keywords Extraídas da Vaga}} \right) \times 100$$

- **Sem Variação:** A mesma vaga e o mesmo perfil gerarão **sempre** exatamente a mesma nota (100% simétrico).
- **Fidelidade ao PDF Exportado:** O score é calculado exclusivamente sobre o texto que **estará presente no documento PDF final** (resumo + 4 experiências + formação + competências).

### 3. Resgate Automático de Keywords e Limite de 2 Páginas
- **✂️ Limite de 2 Páginas A4:** Para manter o currículo dentro do padrão de mercado de no máximo 2 páginas, o sistema filtra e mantém apenas as **4 experiências profissionais mais recentes e relevantes**, limitadas a até 4 tópicos (*bullets*) por cargo.
- **🛡️ Resgate de Competências Faltantes (`rescueSet`):** 
  - Se alguma experiência antiga (cortada pelo limite de 2 páginas) continha palavras-chave reais do candidato, ou se alguma soft skill da vaga não foi inserida nos bullets pela IA, o algoritmo **resgata automaticamente** essas palavras e as adiciona na seção **Competências** do PDF.
  - Isso garante que o currículo **atinge o seu score máximo logo na 1ª otimização**, eliminando a necessidade de reotimizar várias vezes.
  - Ao reimportar o PDF gerado pelo sistema, a nota será **100% consistente** com a nota otimizada anterior, exibindo a mensagem de parabéns por atingir a capacidade máxima real.

---

## 🔄 Fluxo de Dados e Requisições

```mermaid
flowchart TD
    A[PDF do LinkedIn / Perfil Manual] -->|1. Importação PDF opcional - 1 Req Gemini| B(Perfil JSON no LocalStorage)
    B --> C{Aba 2: Descrição da Vaga}
    C -->|2. Executar Otimização - 1 Req Gemini| D[Backend: extractJobKeywords]
    D --> E[Cálculo do Score ORIGINAL - Determinístico]
    E --> F[Prompt Estrito ou Flexível para IA Gemini]
    F --> G[IA gera Resumo + 4 Experiências Otimizadas]
    G --> H[Algoritmo de Resgate: rescueSet -> Competências]
    H --> I[Cálculo do Score OTIMIZADO - Fiel ao PDF]
    I --> J[Exibição do Resultado + Preview PDF / Editável .DOC]
```

### Consumo de Requisições da API (Cota Gratuita Gemini):
1. **Importação do PDF do LinkedIn (opcional):** Consome **1 requisição de IA** *(processamento de documento PDF via Gemini)*.
2. **Leitura da Vaga e Extração de Palavras-Chave:** Consome **0 requisições de IA** *(100% executado via código/algoritmo determinístico no backend)*.
3. **Análise e Otimização com IA:** Consome **1 requisição de IA** *(geração do resumo e bullets otimizados)*.

> 💡 **Resumo do uso:** O processo de análise e otimização consome apenas **1 requisição de IA por vaga**. Caso você também importe seu perfil via PDF do LinkedIn, o primeiro uso consumirá **2 requisições no total**. Todos os dados ficam salvos localmente no `localStorage`.

---

## 🚀 Funcionalidades

- 📥 **Importação do LinkedIn:** Importa dados pessoais, experiências, formação e competências diretamente do arquivo PDF exportado do seu perfil no LinkedIn (*Perfil > Mais > Salvar como PDF*).
- 🎯 **Análise de Match ATS:** Compara seu perfil com o texto da vaga (*Job Description*) e calcula um score percentual de aderência 100% determinístico.
- ⚡ **Otimização Inteligente por IA:** Reescreve e formata seus tópicos de experiência, destaca palavras-chave encontradas e ausentes e sugere melhorias.
- 📏 **Garantia de 2 Páginas:** Seleciona automaticamente as 4 experiências mais relevantes com até 4 bullets por cargo, resgatando competências excedentes na seção final para não perder pontuação.
- 🏆 **Detecção de Currículo Otimizado:** Exibe mensagem especial de confirmação quando o currículo já atingiu o nível máximo possível de match para aquela vaga.
- 🤫 **Modo "Permitir que a IA minta no seu currículo":** Opção para adaptar descrições, expandir escopos e alinhar correspondências de forma flexível.
- 💾 **Persistência no LocalStorage:** Todos os dados do perfil, vaga e resultado ficam salvos automaticamente no seu navegador. Você não perde nada ao atualizar a página.
- 🖨️ **Exportação em Texto Nativo (ATS-Friendly):** O arquivo é exportado utilizando o motor de renderização nativo do navegador (via `window.print()`), garantindo um PDF em modo texto 100% selecionável.
- 📝 **Download em Formato Editável (.DOC / .DOCX):** Botão *"Baixar editável"* para gerar um arquivo compatível com Microsoft Word, Google Docs e LibreOffice.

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
```

Abra o seu navegador no endereço indicado no terminal (geralmente **`http://localhost:8080`** ou **`http://localhost:3000`**).

---

## 📖 Como Usar a Aplicação

1. **Aba Perfil:** 
   - Preencha seus dados manualmente ou clique em **Importar PDF do LinkedIn**.
   - *Instruções do LinkedIn:* No seu perfil do LinkedIn, clique no botão **"Mais"** (ou `...` ao lado de *Aprimorar perfil*) e selecione **"Salvar como PDF"**.
2. **Aba Vaga:** 
   - Cole a descrição completa da vaga desejada (*Job Description*).
3. **Analisar e Otimizar:** 
   - Escolha se deseja ativar a chave *"Permitir que a IA minta no seu currículo"* e clique no botão **Analisar e Otimizar**.
4. **Exportar PDF ou Baixar Editável:** 
   - Clique em **Exportar PDF** para gerar um PDF em texto nativo pronto para envio.
   - Clique em **Baixar editável** para obter o currículo em formato de documento Word (`.doc/.docx`), permitindo que você altere, edite ou remova qualquer trecho antes de salvar.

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
