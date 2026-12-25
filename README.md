# Jelly Craft

Um jogo de blocos no estilo Minecraft em que tudo balança como gelatina: o chão, as criaturas e até você.

Explore, junte materiais, monte ferramentas, construa um abrigo e sobreviva à noite. Ou ligue o **modo livre** para criar à vontade, sem dano e com blocos infinitos.

## Como jogar

Baixe o projeto, abra o arquivo `index.html` no navegador e clique em **Jogar**. Não precisa instalar nada.

É preciso ter teclado, mouse e um navegador atualizado com WebGL2 (Chrome, Edge ou Firefox).

## Controles

| Ação                       | Tecla                      |
| -------------------------- | -------------------------- |
| Andar                      | `W` `A` `S` `D` ou setas   |
| Olhar                      | Mouse                      |
| Pular (segure para quicar) | `Espaço`                   |
| Correr                     | `Shift`                    |
| Agachar                    | `C`                        |
| Quebrar ou bater           | Clique esquerdo            |
| Colocar bloco ou agarrar   | Clique direito             |
| Arremessar bloco           | `Q`                        |
| Escolher item              | `1` a `0` ou roda do mouse |
| Mochila e montagem         | `E`                        |
| Comer fruta                | `F`                        |
| Virar gelatina mole        | `R`                        |
| Mudar câmera               | `V`                        |
| Voar (modo livre)          | `Espaço` duas vezes        |
| Pausar                     | `Esc`                      |

## Progresso

O mundo é salvo sozinho no navegador. Limpar os dados do navegador apaga o mundo.

## Para mexer no código

O código fica em `src/`, e o `index.html` da raiz é gerado a partir dele. Com o Node instalado:

```bash
npm ci
npm run build
npm test
```

O [AGENTS.md](AGENTS.md) explica como tudo está organizado.

## Licença

[MIT](LICENSE)

---

leo was here
