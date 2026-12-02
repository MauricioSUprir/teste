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
