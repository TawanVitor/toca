# Toca

PWA de lista de compras compartilhada por moradores, com React, Vite e Firebase.
O visual usa tons de oliva, dourado e madeira, tem modo claro/escuro e uma
atmosfera de fantasia campestre discreta, com identidade visual própria.

## Rodar localmente

```sh
npm install
npm run dev
```

O tema inicial acompanha a preferência do sistema; a escolha pelo botão claro/
escuro fica salva neste navegador.

O projeto Firebase `toca-ba7bc` e o app Web `Toca` já foram confirmados e
registrados pela CLI. `.firebaserc`, `firebase.json` e as credenciais públicas
do app Web em `.env` também já estão preparados. A configuração foi limitada
ao Firebase Spark para Auth e Firestore, com o frontend publicado no Vercel
Hobby por integração Git. O envio de push em segundo plano usa uma Cloud
Function; a publicação dessa função exige o plano Blaze e associação de
faturamento. Ela não é implantada automaticamente.

O banco Firestore `(default)` já foi criado em `southamerica-east1`, e as
regras/índices testados foram publicados. O provedor de login por e-mail/senha
está ativo, e o domínio `toca-eta.vercel.app` está autorizado no Firebase Auth.

Para manter o custo em zero, **não associe uma conta de faturamento nem mude
para o Blaze**. No Spark, os limites gratuitos atuais incluem 50 mil leituras e
20 mil gravações do Firestore por dia, 1 GiB de dados armazenados e 10 GiB/mês
de transferência. Ao atingir limites do Spark, o serviço pode ficar
indisponível até a cota renovar, em vez de gerar cobrança. O Vercel Hobby é
gratuito para uso pessoal/não comercial, sujeito às próprias cotas. Consulte
os [preços do Firebase](https://firebase.google.com/pricing) e o
[plano Hobby do Vercel](https://vercel.com/docs/plans/hobby).

1. Para outros ambientes Vercel, adicione o respectivo domínio em
   **Authentication → Configurações → Domínios autorizados** no Firebase.
2. Publique o frontend no Vercel:

   ```sh
   npm run build
   ```

   Importe o repositório Git no Vercel, selecione Vite, configure o comando
   `npm run build` e a pasta de saída `dist`. Cadastre no painel do Vercel as
   variáveis `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
   `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`,
   `VITE_FIREBASE_MESSAGING_SENDER_ID` e `VITE_FIREBASE_APP_ID` a partir do
   `.env` local. Não adicione `.env` ao Git.
3. Publique somente regras e índices do Firestore:

   ```sh
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```

O Vercel hospeda `dist/`, que contém o app e o service worker instalável. O app
mostra avisos em tempo real na lista quando outro morador marca um item como
`pouco` ou `acabou`, desde que o app esteja aberto. Push do sistema em segundo
plano no Android requer cadastrar o app Android no Firebase e implantar a
Cloud Function abaixo; isso muda o projeto do Spark para o Blaze e pode gerar
cobranças.

## APK Android

O projeto Android usa Capacitor e o identificador fixo
`com.tawanvitor.toca`.

`public/toca-main.png` aparece no cabeçalho web e na tela de abertura Android.
O logo anterior continua como favicon, ícone PWA e ícone de instalação Android;
para regenerar os recursos nativos a partir de `assets/`, use
`npm run assets:android`.

1. No Firebase Console, cadastre um app Android com o identificador acima e
   baixe `google-services.json` para `android/app/google-services.json`.
   Mantenha esse arquivo local; não o publique no Git.
2. Gere e sincronize os arquivos do app:

   ```sh
   npm run build:android
   npx cap open android
   ```

   No Android Studio, gere um APK assinado para distribuição. Guarde o arquivo
   de assinatura (keystore) e suas senhas em local seguro: toda versão futura
   precisa ser assinada com a mesma chave para atualizar o APK instalado.
3. Implante as regras do Firestore e a função que envia os pushs:

   ```sh
   npx firebase-tools deploy --only firestore:rules,functions
   ```

   O Firebase exige o plano Blaze para Cloud Functions. Sem a função publicada,
   o cadastro de tokens continua funcionando, mas os pushs em segundo plano
   não serão enviados. Ao fazer login no Android, toque em **Ativar avisos** e
   aceite a permissão de notificações.
4. Para distribuir uma atualização direta, incremente `versionCode` e
   `versionName` em `android/app/build.gradle` e gere o APK assinado. Hospede-o
   em um URL HTTPS de download e atualize `public/android-update.json` com os
   mesmos valores de versão e esse URL. Publique o manifesto no Vercel; o app consulta
   `https://toca-eta.vercel.app/android-update.json` ao iniciar. Se o domínio
   Vercel for outro, configure `VITE_ANDROID_UPDATE_MANIFEST_URL` no ambiente
   de build. Cada pessoa autoriza a instalação de apps pelo Toca e confirma a
   atualização no instalador do Android. O Android não permite instalar
   silenciosamente um APK novo em aparelhos comuns.

O manifesto inicial tem versão `1` e link vazio, então não oferece atualização
até que uma nova versão assinada seja publicada. O conteúdo web e o APK são
atualizados por mecanismos diferentes: o service worker atualiza o site; no
APK, o verificador baixa a nova versão e abre o instalador do sistema.

## Modelo Firestore

- `houses/{houseId}` — nome da casa e metadados de criação.
- `houses/{houseId}/members/{uid}` — vínculo, papel `owner` ou `member` e nome
  de exibição escolhido pelo morador.
- `houses/{houseId}/invite/current` — código de convite legível somente pelo
  responsável da casa.
- `houseInviteCodes/{codeHash}` — índice não listável que valida códigos de
  convite; o código original não é armazenado nesse índice.
- `users/{uid}/houses/{houseId}` — índice privado para listar as casas do
  próprio morador.
- `users/{uid}/devices/{deviceId}` — token FCM do próprio usuário para receber
  notificações Android.
- `houses/{houseId}/items/{itemId}` — nome, categoria, status (`tem`, `pouco`,
  `acabou`), autor e timestamps.

Cada casa é o limite de acesso: somente membros leem seus dados. O responsável
gera e compartilha um código de convite; uma conta autenticada com código válido
pode entrar imediatamente. O código pode ser rotacionado, invalidando o
anterior. Moradores podem alterar o status e marcar itens como comprados; o
responsável pode remover moradores. A regra exige timestamps do servidor e
identifica quem fez cada alteração.

## Verificações

```sh
npm run build
npm run lint
npm run test:rules
```

## Próximo teste

O Firebase Auth por e-mail/senha e o domínio Vercel já estão configurados. No
site publicado, crie uma conta com seu nome ou entre com uma conta existente e
complete o nome caso seja solicitado. O responsável cria uma casa e gera um
código na seção **Moradores**; outra conta pode usar esse código no hub para
entrar imediatamente. Confirme que o nome escolhido aparece na lista de
moradores. Se aparecer um erro, copie somente o código/mensagem — nunca
compartilhe senha, código de convite ou o arquivo `.env`.
