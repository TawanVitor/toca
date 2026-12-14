# Toca

PWA de lista de compras compartilhada por moradores, com React, Vite e Firebase.
O visual usa tons de oliva, dourado e madeira, tem modo claro/escuro e uma
atmosfera de fantasia campestre discreta, sem imagens ou marcas de terceiros.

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
Hobby por integração Git. Cloud Functions foi removido da configuração de
deploy para evitar ativar serviços sujeitos a cobrança.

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
plano não está incluído: exigiria um servidor que não faz parte deste modo
gratuito.

## Modelo Firestore

- `houses/{houseId}` — nome da casa e metadados de criação.
- `houses/{houseId}/members/{uid}` — vínculo e papel `owner` ou `member`.
- `users/{uid}/houses/{houseId}` — índice privado para listar as casas do
  próprio morador.
- `houses/{houseId}/items/{itemId}` — nome, categoria, status (`tem`, `pouco`,
  `acabou`), autor e timestamps.

Cada casa é o limite de acesso: somente membros leem seus dados. Moradores podem
alterar o status e marcar itens como comprados; o criador da casa pode gerenciar
os vínculos dos demais moradores. A regra exige timestamps do servidor e
identifica quem fez cada alteração.

## Verificações

```sh
npm run build
npm run lint
npm run test:rules
```

## Próximo teste

O Firebase Auth por e-mail/senha e o domínio Vercel já estão configurados. No
site publicado, recarregue a página e crie sua conta ou entre com uma conta
existente; depois, crie uma casa para validar as gravações no Firestore. Se
aparecer um erro, copie somente o código/mensagem — nunca compartilhe senha ou
o arquivo `.env`.

O app tem cadastro/login, criação de casas, adição de moradores pelo UID
Firebase, lista sincronizada e atualização de status. Depois do cadastro, o hub
permite criar uma casa ou escolher a opção de entrar em uma casa existente.
Nesse caso, a pessoa compartilha o UID da conta; o responsável adiciona esse UID
na seção **Moradores**, e a casa aparece automaticamente na lista dela.
