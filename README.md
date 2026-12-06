# Olho O Poe Aee!

O **Olho O Poe Aee!** é um app de apoio para jogadores de **Path of Exile 2** no Windows. Ele ajuda a acompanhar a campanha, consultar o preço de itens, montar buscas para o jogo e organizar o clã. É um fork open source do Guia do Exilado, feito com Angular e Electron, com interface em português e inglês.

## Baixar para Windows

**[Baixar a versão mais recente do Olho O Poe Aee!](https://github.com/GabrielSelvino-hub/Poe2Over/releases/latest)**

Na seção **Assets** da release, escolha o arquivo **`instalador.exe`** para instalar o app ou o **`portatil.exe`** para executar sem instalar. O link acompanha a última release publicada do fork.

## O que você pode fazer ao abrir o app

| Área | Como ajuda durante a partida |
| --- | --- |
| **Campanha** | Acompanhe o próximo passo da rota e confira recompensas e bônus permanentes de cada ato. O HUD mostra o progresso enquanto você joga. O cronômetro acompanha a sessão e pausa, por padrão, quando o jogo perde o foco, durante inatividade ou no esconderijo. |
| **Regex** | Monte e salve buscas para localizar itens em listas do jogo, como gemas, mapas, tábuas, relíquias e bases. Abra as buscas favoritas com **F6**, copie a expressão e cole no campo de busca do jogo. |
| **Economia e preço de itens** | Consulte referências de preços de moedas e use **Ctrl+D** sobre um item no inventário para comparar anúncios. Os modificadores reconhecidos vêm selecionados por padrão. Você pode refinar a consulta, mudar a liga e ajustar o tamanho da janela e da fonte pelos botões **−** e **+**. |
| **Ferramentas** | Abra o menu de macros com **F3** e use **F5** para enviar `/hideout`. A aba também reúne **Alarmes**, **Notas** e **Trocas**. |
| **Clã** | Crie ou entre em um clã por convite, consulte a lista de membros e veja os equipamentos compartilhados. Em **Meu Perfil & Gear**, salve equipamentos por personagem, acompanhe suas sessões e gerencie sua biblioteca de loot filters para publicar no clã. |

Com o PoE 2 em foco, segure **Esc** para abrir a janela principal quando essa opção estiver ativa. Use a **Central de Ajuda** para ver os atalhos do seu perfil e **Configurações → Atalhos** para personalizá-los.

## Como o app vem configurado

- A barra superior mostra **Campanha, Regex, Economia, Ferramentas, Clã e Configurações**. **Guias, Builds e Ranking** começam ocultos e podem ser reativados em **Configurações → Navegação**.
- Em **Ferramentas**, **Macros, Alarmes, Notas e Trocas** aparecem inicialmente. **Simulador de Craft** e **Profit Calculator** começam ocultos.
- O layout de **Clã** mostra **Membros & Clã** e **Meu Perfil & Gear**. **Comparar Amigos, Baú da Guilda, Empréstimos e Inspecionar Código** ficam ocultos nesse layout. A conta precisa ter a permissão **Dev** para personalizar a visibilidade das abas de Clã.
- **Mostrar os atalhos ao copiar um item** começa desligado. A consulta de preço pelo **Ctrl+D** continua disponível.

## Integração com o jogo e privacidade

O app usa o `Client.txt` para acompanhar a partida e a área de transferência para receber itens copiados no jogo. A integração usa atalhos acionados pelo jogador. Consulte as [notas de segurança](docs/SEGURANCA.md) e a [política de privacidade](docs/PRIVACIDADE.md).

## Desenvolvimento

Use Node.js 24, a versão utilizada no fluxo de release do projeto.

```powershell
npm.cmd ci
npm.cmd run dev
```

No Windows, `npm.cmd run dist` gera o instalador e a versão portátil na pasta `release/`. Consulte as [regras do projeto](docs/REGRAS.md) para contribuir.

## Créditos e licença

O Olho O Poe Aee! é um fork do **Guia do Exilado**, projeto original de [zahduk](https://github.com/zahduk) inspirado no **Exile-UI**. Parte dos dados de buscas vem do poe.re. Consulte os [créditos e avisos de terceiros](NOTICE.md) e as [releases do Guia do Exilado original](https://github.com/zahduk/guia-do-exilado/releases/latest).

O código é distribuído sob a [licença MIT](LICENSE). Path of Exile é marca da Grinding Gear Games. Este é um projeto independente.
