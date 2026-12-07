# Regras da GGG

Como o Guia do Exilado segue as regras da Grinding Gear Games para ferramentas de terceiros. É um resumo, não aconselhamento jurídico;
vale sempre o texto oficial: [Developer Docs](https://www.pathofexile.com/developer/docs) e
[Termos de Uso](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy).

| Regra da GGG | No Guia do Exilado |
| --- | --- |
| Macro: uma ação no jogo por tecla, sempre disparada pelo jogador | Cada tecla ou clique faz uma ação só ([SEGURANCA.md](SEGURANCA.md)) |
| Nada de ler memória, injetar código ou alterar o jogo | Não faz |
| Overlays podem mostrar informação, mas não jogar por você | Os overlays só mostram; não clicam nem andam |
| Ler a tela ou a área de transferência só uma vez por tecla | A tela nunca é lida; a área de transferência, só depois de você copiar um item |
| Respeitar os limites do site de trade | Segue os limites que o site informa e espera quando precisa |
| Sem uso comercial do jogo | App gratuito, sem anúncios, assinatura ou pagamento |
| Não se passar pela GGG | Aviso de não afiliação no app e no README |

## Olho O Poe Aee!

Notas desta versão (fork do Guia do Exilado), conferidas no código em 2026-12-06:

- **A área de transferência é lida por um vigia, não por tecla** (`main/src/shortcuts/clipboard-watch.cjs`). Um timer de
  200 ms compara o número de sequência do Windows e só lê o texto quando ele muda e o PoE2 está em foco (ou logo depois de
  um pedido de preço ou comparação feito pela tecla). Assim cada cópia é lida no máximo uma vez, mas qualquer cópia feita
  com o jogo em foco conta, inclusive um Ctrl+C à mão. Cópias feitas fora do jogo nunca são lidas.
- **Captura do Clã (gear, baú e empréstimo)**: enquanto a tela do Clã pede uma captura, o item que você copia no jogo
  também vai para essa tela, até você desligar o botão de captura. É a mesma cópia descrita acima: nada é lido sem você copiar.
- **Filtros de loot do Clã** só são gravados na pasta de filtros do PoE2, com um nome novo, sem sobrescrever nem ativar
  nada no jogo (`main/src/social/clan-filters.cjs`).
