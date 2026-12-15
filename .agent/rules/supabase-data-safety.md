---
trigger: always_on
description: Diretrizes obrigatórias de segurança e preservação de dados no Supabase para o FTR PITWALL.
---

# Regra Permanente: Segurança de Dados no Supabase (FTR PITWALL)

Antes de executar qualquer alteração de banco de dados, migração, atualização de schema, script de seed/upsert ou comando SQL/SDK no Supabase:

1. Leia e siga integralmente o arquivo `SKILL_SUPABASE_DATA_SAFETY.md` na raiz do projeto (`/home/leandroagiani/ftr-pitwall/SKILL_SUPABASE_DATA_SAFETY.md`).
2. Nunca execute `DROP TABLE`, `TRUNCATE`, `DELETE` sem `WHERE` específico, nem sobrescreva registros existentes sem leitura prévia e merge seguro que preserve `raceHistory` (`races`, `driverTotals`, `driverEntries`, `driverProfiles`, `driverSocials`, `driverTrophies`), `cars`, `eventConfig` e `eventSignups`.
3. Em scripts de inserção ou correção pontual, faça sempre leitura prévia do registro atual e mescle apenas os campos explicitamente solicitados pelo usuário.
