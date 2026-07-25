# 📄 Job Match ATS — Otimizador de Currículos Open Source

> **Ferramenta 100% gratuita e código aberto pensada como uma alternativa acessível para quem está desempregado ou sem recursos financeiros para conseguir otimizar seu currículo e aumentar as chances de passar pelos filtros automáticos dos sistemas ATS.**

![Job Match ATS](image.png)

---

## 💡 Sobre o Projeto

O **Job Match ATS** ajuda candidatos a adaptarem seus currículos para passarem pelos robôs de triagem automática (**ATS - Applicant Tracking Systems**) das empresas. 

Este projeto foi baseado no projeto original desenvolvido durante o Bootcamp **[Riachuelo - Criando produtos com IA](https://www.dio.me/bootcamp/riachuelo-criando-produtos-com-ia)** da **DIO** com o expert **Bruno de Lima**.

Iniciado como um protótipo na plataforma **Lovable**, o sistema foi posteriormente adaptado e refatorado para funcionar de forma **100% local, independente e gratuita**, utilizando a API direta do **Google Gemini (AI SDK)**.

---

## 🚀 Funcionalidades

- 📥 **Importação do LinkedIn:** Importa dados pessoais, experiências, formação e competências diretamente do arquivo PDF exportado do seu perfil no LinkedIn (*Perfil > Mais > Salvar como PDF*).
- 🎯 **Análise de Match ATS:** Compara seu perfil com o texto da vaga (*Job Description*) e calcula um score percentual de aderência.
- ⚡ **Otimização Inteligente por IA:** Reescreve e formata seus tópicos de experiência, destaca palavras-chave encontradas e ausentes e sugere melhorias.
- 🤫 **Modo "Permitir que a IA minta no seu currículo":** Opção para adaptar descrições, expandir escopos e alinhar correspondências de forma flexível. *(Veja a seção dedicada abaixo para entender a ética e a explicação técnica deste recurso)*.
- 💾 **Persistência no LocalStorage:** Todos os dados do perfil, vaga e resultado ficam salvos automaticamente no seu navegador. Você não perde nada ao atualizar a página.
- 🖨️ **Exportação em Texto Nativo (ATS-Friendly):** O arquivo é exportado utilizando o motor de renderização nativo do navegador (via `window.print()`), garantindo um PDF em modo texto 100% selecionável, sem erros de layout, quebras de linha ou sobreposições.
- 📝 **Download em Formato Editável (.DOC / .DOCX):** Botão *"Baixar editável"* para gerar um arquivo compatível com Microsoft Word, Google Docs e LibreOffice, permitindo alterações e revisões manuais no texto do novo currículo.

---

## 🤫 Entenda o recurso: "Permitir que a IA minta no seu currículo"

Esta funcionalidade foi criada para dar total controle ao usuário sobre o grau de flexibilidade da inteligência artificial ao otimizar o currículo.

### ⚠️ Considerações Éticas e Cuidados
- **Inventar experiências ou inflar responsabilidades pode ser antiético** e perigoso. Se um candidato afirmar ter liderado projetos complexos ou utilizado tecnologias que na realidade desconhece, poderá ser facilmente desqualificado durante a entrevista técnica com o recrutador ou gestor da vaga.
- Use este recurso com responsabilidade e certifique-se de que você consegue defender verbalmente e fundamentar tudo o que constar no seu currículo durante o processo seletivo!

### ⚙️ Como funciona Tecnicamente (Prompt de IA)
Quando a chave **"Permitir que a IA minta"** (`allowCreativeAdaptation`) está **DESATIVADA (Modo Factual Estrito)**:
- A instrução (*System Prompt*) enviada ao modelo LLM (Google Gemini) exige rigor estrito:
  > *"Siga estritamente os fatos fornecidos pelo usuário. NÃO invente cargos, tecnologias, empresas ou conquistas que não foram explicitamente mencionadas."*

Quando a chave está **ATIVADA (Modo Flexível / Criativo)**:
- A instrução do sistema é alterada para permitir adaptação livre:
  > *"Você tem permissão para adaptar criativamente descrições, expandir escopos de atuação, reorganizar conquistas e incluir correspondências de palavras-chave da vaga de forma convincente, priorizando maximizar a pontuação de match ATS mesmo que precise ajustar detalhes das experiências passadas."*

---

## 🔑 Como Funciona a Cota Gratuita da API do Google Gemini

O sistema foi arquitetado para funcionar dentro da cota **100% gratuita** do Google AI Studio.

### Estrutura de Modelos com Fallback Automático:
- **Modelo Principal:** `gemini-3.5-flash-lite` (500 requisições diárias gratuitas)
- **Modelo de Fallback (Reserva):** `gemini-3.1-flash-lite` (500 requisições diárias gratuitas)

> 💡 **Total de requisições:** Você tem até **1.000 análises/importações gratuitas por dia** utilizando uma única chave de API pessoal do Google!

### Consumo de Requisições por Uso:
1. **Importação do PDF do LinkedIn (opcional):** Gasta **1 requisição**.
2. **Análise e Otimização com IA:** Gasta **1 requisição**.

Como os dados ficam armazenados no seu navegador (`localStorage`), para novas análises ou ajustes no mesmo perfil você gastará apenas **1 requisição por otimização**.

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
