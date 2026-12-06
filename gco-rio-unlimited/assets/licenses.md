# Origem e licença dos assets

Todo arquivo de arte, som ou dado de terceiros entra nesta lista antes de ir
para o jogo.

## Texturas fotográficas (Poly Haven, licença CC0)

CC0 = domínio público: uso comercial livre, sem atribuição obrigatória (mesmo
assim registramos os autores). Arquivos convertidos para WebP 1024 e 512 px
por `tools/pipeline/textures.sh`, em `public/textures/`.

| Nome no jogo | Asset original | Autor | Licença | Data |
|--------------|----------------|-------|---------|------|
| areia | [Dense Sand](https://polyhaven.com/a/dense_sand) | Dimitrios Savva | CC0 | 02/12/2026 |
| asfalto, ciclovia | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel | CC0 | 02/12/2026 |
| concreto (meio-fio, pátios, coberturas) | [Concrete Floor 01](https://polyhaven.com/a/concrete_floor_01) | Rob Tuytel | CC0 | 02/12/2026 |
| calcada (calçadas da cidade) | [Hexagonal Concrete Paving](https://polyhaven.com/a/hexagonal_concrete_paving) | Stephan Seeliger | CC0 | 02/12/2026 |
| pedra (pedras nas pontas da praia) | [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02) | Rob Tuytel | CC0 | 02/12/2026 |
| mata (morros, copas) | [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) | Rob Tuytel | CC0 | 02/12/2026 |
| casca (troncos) | [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Rob Tuytel | CC0 | 02/12/2026 |
| madeira (balcões, bancos) | [Dark Wooden Planks](https://polyhaven.com/a/dark_wooden_planks) | Amal Kumar | CC0 | 02/12/2026 |
| reboco_detalhe (textura fina das fachadas) | [White Stucco](https://polyhaven.com/a/white_stucco) | Amal Kumar | CC0 | 02/12/2026 |

## Marca e abertura (fornecidas pelo proprietário)

| Arquivo | Origem | Observações | Data |
|---------|--------|-------------|------|
| `assets/source/marca/abertura-original.mp4` → `public/intro/abertura-*.mp4/webm` | Vídeo enviado pelo proprietário, gerado com **Kling AI 4.0** | Tem marcas d'água "AI" e "KlingAI 4.0", mantidas sem alteração. Antes de lançar comercialmente: confirmar nos termos da Kling se o plano usado permite uso comercial e gerar uma versão sem marca d'água (planos pagos). | 02/12/2026 |
| `public/marca/gco-logo.webp` | Último quadro do vídeo de abertura, recortado e com fundo transparente (`tools/pipeline/brand.sh`) | Contém a silhueta do Cristo Redentor: ver ponto de atenção em `docs/design/decisoes-do-proprietario.md` | 02/12/2026 |
| `public/marca/icone-*.png` | Ícone simplificado da folha de marca "Tropical Freedom" (`assets/source/marca/folha-de-marca.webp`) | Idem | 02/12/2026 |

## Gerado pelo próprio projeto

Calçadão em pedra portuguesa, fachadas (5 estilos), vitrines, letreiros de
lojas fictícias, água, espuma, nuvens, estrelas, folhas de palmeira e todo o
som ambiente são gerados por código.

## Personagens e animações (Quaternius, licença CC0)

Baixados dos canais oficiais do autor (versões gratuitas "Standard") e
preparados por `tools/pipeline/characters.mjs` (texturas WebP, malha
compactada, cabelos convertidos para o espaço do osso da cabeça, só as
animações usadas). Os pacotes originais ficam fora do repositório
(`assets/source/personagens/` está no `.gitignore`).

| Arquivo no jogo | Asset original | Autor | Licença | Data |
|-----------------|----------------|-------|---------|------|
| `public/personagens/homem.glb`, `mulher.glb` | [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) (Superhero Male/Female, via [itch.io](https://quaternius.itch.io/universal-base-characters)) | Quaternius | CC0 | 03/12/2026 |
| `public/personagens/cabelos.glb` | Mesmo pacote: penteados, barba e sobrancelhas ("Rigged to Head Bone") | Quaternius | CC0 | 03/12/2026 |
| `public/personagens/animacoes.glb` | [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) (Standard, via [OpenGameArt](https://opengameart.org/content/universal-animation-library)): 32 das 45 animações | Quaternius | CC0 | 03/12/2026 |

As roupas dos personagens são geradas pelo jogo a partir do corpo
(`src/characters/garments.ts`); não vêm de pacote de terceiros.

## Fontes (licença SIL Open Font License 1.1)

Escolhidas pelo proprietário (decisão 30, opção A "Placa de rua"). Arquivos
WOFF2 do pacote [Fontsource](https://fontsource.org) 5.3.0, só o subconjunto
latino (cobre português: acentos, ç, R$, º), servidos pelo próprio jogo (sem
depender de servidor de fora). A OFL permite usar, embutir e distribuir junto
com o jogo, inclusive comercialmente; o texto da licença vai junto dos
arquivos.

| Arquivo no jogo | Fonte | Autores | Licença | Data |
|-----------------|-------|---------|---------|------|
| `src/ui/fonts/big-shoulders-display-latin-800/900-normal.woff2` | [Big Shoulders Display](https://github.com/xotypeco/big_shoulders) (títulos) | The Big Shoulders Project Authors (Patric King, XO Type) | OFL 1.1 (`src/ui/fonts/OFL-BigShouldersDisplay.txt`) | 04/12/2026 |
| `src/ui/fonts/barlow-latin-500/600/700/800-normal.woff2` | [Barlow](https://github.com/jpt/barlow) (leitura) | The Barlow Project Authors (Jeremy Tribby) | OFL 1.1 (`src/ui/fonts/OFL-Barlow.txt`) | 04/12/2026 |
