# Visibilidade padrão e abas de Clã

- Execução direta pelo Codex com a skill development-coordinator. A mudança cruza configuração, sessão e dados da conta. Cursor e Antigravity têm revisão por CLI registrada, mas o fluxo disponível não foi validado para escrita. Delegar internamente acrescentaria revisão e coordenação a uma mudança acoplada. Limites e custo comparativo não foram medidos.
- Preservar preferências de Navegação e Ferramentas já salvas. Usar os padrões das capturas em configurações novas e na restauração. A visibilidade de Clã fica fixa para contas comuns e só é personalizável com a confirmação de `dev` no perfil da API.
- Validar com build Angular, i18n, typecheck e testes da API local.
- Validação concluída: build Angular de desenvolvimento, checagem de i18n, typecheck do backend e testes de integração da API local, incluindo tentativa de atribuir dev pelo perfil. Validação visual e migração no Neon não executadas.

# Integração na main

- Resolução direta dos conflitos do merge já em andamento. Cursor e Antigravity foram considerados para revisão, mas o trabalho depende do índice e dos dois lados do merge local. A validação será feita com build, traduções, testes e revisão do diff.
- Preservar a Central de Ajuda compacta, os padrões de navegação e a permissão Dev, junto da recuperação de conta e das mudanças de Clã da main remota. Padronizar o campo hiddenClanTabs com leitura do formato local anterior.
- Resultado verificado: build de produção, i18n, typecheck do backend e testes da API local, incluindo recuperação de conta. O build mantém os avisos de tamanho de CSS em Preço e Craft.
