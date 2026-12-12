TEMA FITNESS PREMIUM — EU! PERSONAL!

Esta atualização adiciona dois temas visuais, sem duplicar telas nem alterar as funções do app:
- Atual: verde e menta, que continua disponível.
- Fitness colorido: base clara; Agenda e Financeiro em laranja, Encaixe em azul e Alunos/perfil em violeta.

A escolha aparece em Meu Personal / Configurações > Aparência e é lembrada neste navegador/aparelho. Não exige alteração no Supabase.

APLICAR
1. Faça uma cópia da pasta do projeto por segurança.
2. No PowerShell, entre na pasta do projeto e extraia o ZIP sobre ela, substituindo os arquivos quando solicitado:
   cd C:\Users\thiag\Desktop\rota-fit
   Expand-Archive -LiteralPath "$env:USERPROFILE\Downloads\tema-fitness-premium.zip" -DestinationPath . -Force
3. Confira os arquivos alterados com:
   git status --short
4. Gere e publique a atualização pelo fluxo normal do projeto.

Os caminhos dentro do ZIP começam em src/ e incluem tailwind.config.ts na raiz; não copie a pasta work/rota-fit-delivery.
