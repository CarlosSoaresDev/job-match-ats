# Detalhamento Técnico — Task T015

## 📌 Escopo da Task T015
**Título:** Exportação de Perfil Base Completo na Aba Perfil, Contadores Restantes e Teto de 5.000 Caracteres no Campo da Vaga

### 1. Exportação Discreta do Perfil Base Completo (Aba Perfil)
- Adicionar botões de exportação discretos na barra superior/cabeçalho da aba **Perfil** (ex: `Exportar Perfil Base (.pdf)` e `(.docx)`).
- Essa exportação gera o currículo com **TODAS as experiências, certificações, idiomas, formações e competências originais do candidato**, sem aplicar os filtros de redução da vaga/otimização.
- Útil para salvar o currículo completo e importar em bancos de talentos de sistemas ATS corporativos.

### 2. Contadores de Caracteres Restantes (Textareas da Aba Perfil)
- **Resumo Profissional:** Adicionar `maxLength={2000}` e contador discreto no canto inferior esquerdo `0/2000`.
- **Competências:** Adicionar `maxLength={1000}` e contador discreto no canto inferior esquerdo `0/1000`.

### 3. Ajuste do Input de Descrição da Vaga (Aba Otimização)
- Aumentar o limite máximo do campo de descrição da vaga para **5.000 caracteres** (`maxLength={5000}`).
- Manter o contador discreto no canto inferior esquerdo informando o total preenchido até 5.000.
- Atualizar os esquemas de validação do Zod se aplicável.

---

## 🎯 Arquivos Impactados
1. `app/src/components/ProfileForm.tsx` (Botões discretos de exportação + contadores em Resumo e Competências)
2. `app/src/routes/index.tsx` ou `app/src/components/OptimizationTab.tsx` (Limite de 5.000 no campo da Vaga)
3. `app/src/lib/export.utils.ts` (Função auxiliar para exportação de Perfil Base completo sem filtro de result)
4. `app/src/__tests__/t015-export-base-profile.test.ts` (Testes automatizados)
