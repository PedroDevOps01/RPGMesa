# Coroa de Cinzas

RPG de mesa de fantasia para o navegador.

## Jogar
- **Sozinho / mesa local:** abra `public/index.html` no navegador.
- **Rede local:** `node server.js` e abra, em cada aparelho, o endereço mostrado no terminal (mesma rede Wi‑Fi). O primeiro a sentar à mesa inicia a partida.

A campanha solo/local é salva automaticamente no navegador. A partida em rede vive enquanto o servidor estiver rodando.

## Modos de jogo
- **Ação 3D (padrão):** tempo real. WASD anda, mouse mira, botão direito gira a câmera, clique ataca, 1–7 habilidades, Espaço pula, Q usa poção. Círculos vermelhos avisam ataques em área. No celular há joystick na metade esquerda. Segure o clique para tensionar o arco (carga total atravessa inimigos), carregar magia ou golpe pesado; C defende e apara; Shift corre e V (ou clique direito) rola; Z/X giram a câmera e ⚙️ ajusta sensibilidade, distância e altura; pulo duplo e ataque aéreo; barris explodem; orbes verdes curam; 3 golpes seguidos fazem combo.
- **Mesa (turnos):** iniciativa, grade e d20, como no RPG de mesa.

## Duelo 1x1
Dois jogadores, cada um no seu computador (Rede Local, com 2 pessoas na mesa e "Duelo 1x1" nas fases), no mesmo teclado ou contra o computador.

- **Escolha 1 de 3:** arma, armadura, acessório, montaria, pet e habilidades extras vêm em trios da mesma raridade. Em rede, o rival não vê suas escolhas antes da primeira luta.
- **Pronto:** a luta só começa quando os dois confirmam. Cada um pode sortear o próprio herói de novo uma vez.
- **Quem perde a rodada** pode trocar 1 item.
- **Troca de classe:** entre as rodadas, cada jogador pode mudar de classe e escolher os itens de novo (dá para desligar).
- **Golpe final:** a luta segue por uns instantes em câmera lenta para mostrar o ataque e a queda.
- **Aviso de golpe:** habilidades de ataque (0,35 s) e o golpe supremo (0,7 s) mostram um anel e um "!" vermelhos antes de sair. Role (V), apare (C na hora certa) ou atordoe o rival para interromper. "!" amarelo: golpe carregado pronto.
- **Opções:** montaria, pet, rodadas, raridade dos itens, habilidades extras, classe sorteada ou escolhida, sorteio, troca de quem perde e modo espelho.

## Conteúdo
9 classes, campanha em 5 atos, arena de ondas, vila, contratos, montarias, pets, evoluções e 3 dificuldades.

Loja (equipamentos por herói e consumíveis, com estoque que cresce a cada ato), itens iniciais por classe e, a cada nível, um ponto para aprender uma habilidade ou talento.

## Simulador
`node tools/sim.js` joga todos os modos sozinho e aponta erros. Exemplos:

- `node tools/sim.js --modo duelo --piloto humano --partidas 2000`: vitórias por classe, confrontos e peso de cada item.
- `node tools/sim.js --modo duelo --opcoes '{"mount":false,"gear":"epico"}'`: duelo com outras opções.
- `node tools/sim.js --modo rede`: sobe um servidor temporário e joga com dois clientes.
- `node tools/sim.js --ajuda`: todas as opções.

## Créditos
Regras baseadas no System Reference Document 5.1 (Wizards of the Coast LLC), licença CC-BY-4.0: https://creativecommons.org/licenses/by/4.0/. Mundo, arte, história e música originais. Projeto não oficial.
