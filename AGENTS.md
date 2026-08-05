# Job Match ATS — Instruções para Agentes de IA

> **DIRETRIZ OBRIGATÓRIA PARA AGENTES:**
> Antes de realizar qualquer alteração no código, depuração, adição de funcionalidades ou atualização da documentação deste repositório, você **DEVE** obrigatoriamente ler e seguir rigorosamente o arquivo [`README.md`](file:///H:/CURSOS/DIO/15-Lovable/README.md).

---

## 🎯 Regras Globais de Comportamento do Agente

1. **Consulta Obrigatória ao README:**
   - O arquivo [`README.md`](file:///H:/CURSOS/DIO/15-Lovable/README.md) é a fonte da verdade da arquitetura, fluxo sequencial, metodologia de cálculo (80% matemático + 20% semântico), regras de limite de 2 páginas e formato de exportação (.DOCX com metadados OpenXML e PDF vetorial).

2. **Zero Alucinações de Habilidades:**
   - No Modo Rigoroso (`allowCreative` = false), a IA NUNCA deve inventar competências ou ferramentas não citadas no perfil real do candidato.
   - Em Modo de Correções (`isCorrectionMode` = true), alterações solicitadas expressamente pelo usuário têm precedência total e devem ser preservadas.

3. **Arquitetura de Pontuação e Cache Determinístico (`keywordsCache`):**
   - Respeite estritamente o cálculo híbrido (80% matemático + 20% semântico).
   - O denominador $N$ das palavras-chave da vaga é extraído uma única vez por sessão e fixado no `keywordsCache`.

4. **Idioma de Comunicação:**
   - Responda sempre em Português (Brasil), com respostas diretas, concisas e orientadas a fatos.
