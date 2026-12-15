# Skill: Gestão Segura de Dados e Edição Manual no Supabase (FTR PITWALL)

## 1. Regras Obrigatórias para o Agente (Antigravity)
- **Proibição de Comandos Destrutivos:** NUNCA execute `DROP TABLE`, `TRUNCATE`, `DELETE` sem cláusula `WHERE` específica, nem scripts de reset/re-seed que apaguem ou sobrescrevam registros existentes no Supabase.
- **Preservação de Histórico:** Todos os dados já cadastrados (corridas antigas, histórico de endurances, pilotos, stints, carros e configurações) devem ser preservados integralmente durante migrações ou atualizações de schema.
- **Inserções Seguras:** Quando for necessário inserir novos registros via código ou SQL, utilize exclusivamente `INSERT INTO ... ON CONFLICT DO NOTHING` ou `UPSERT` apenas em chaves explicitamente solicitadas pelo usuário, sem alterar IDs ou registros históricos existentes.
- **Consulta Prévia:** Sempre leia e siga este arquivo antes de gerar migrations, schemas ou scripts que interajam com o banco de dados Supabase.

## 2. Guia de Edição e Inserção Manual pelo Usuário (Dashboard Web)
Para inserir dados antigos ou corrigir registros diretamente sem depender de scripts:

1. **Acesso ao Painel:** Entre em [supabase.com/dashboard](https://supabase.com/dashboard) e abra o projeto do **FTR PITWALL**.
2. **Table Editor:** No menu lateral esquerdo, clique em **Table Editor** (ícone de tabela) e selecione a tabela desejada (ex.: histórico de endurances, pilotos, stints ou carros).
3. **Editar Registro Existente:** Dê um duplo clique diretamente na célula que deseja alterar, digite o novo valor e pressione `Enter` (ou clique em **Save**).
4. **Inserir Novo Registro (ex.: Corrida Antiga):**
   - Clique no botão verde **+ Insert** no topo da tabela > **Insert row**.
   - Preencha os campos no formulário lateral.
   - Deixe em branco campos gerados automaticamente (`id`, `created_at`, `updated_at`), caso possuam valor padrão/auto-incremento.
   - Clique em **Save**.
5. **Importação em Lote (CSV):** Para subir várias corridas ou registros antigos de uma só vez, clique em **+ Insert** > **Import data from CSV** e faça o upload da planilha formatada com os mesmos nomes de colunas da tabela.

## 3. Protocolo de Backup Rápido
Antes de qualquer alteração estrutural grande nas tabelas:
1. No **Table Editor** do Supabase, marque a caixa de seleção no canto superior esquerdo para selecionar todas as linhas.
2. Clique em **Export to CSV** para salvar uma cópia de segurança local antes de aplicar mudanças.
