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

Para manter o custo em zero, **não associe uma conta de faturamento nem mude
para o Blaze**. No Spark, os limites gratuitos atuais incluem 50 mil leituras e
20 mil gravações do Firestore por dia, 1 GiB de dados armazenados e 10 GiB/mês
de transferência. Ao atingir limites do Spark, o serviço pode ficar
indisponível até a cota renovar, em vez de gerar cobrança. O Vercel Hobby é
gratuito para uso pessoal/não comercial, sujeito às próprias cotas. Consulte
os [preços do Firebase](https://firebase.google.com/pricing) e o
[plano Hobby do Vercel](https://vercel.com/docs/plans/hobby).

1. Ative a API do Firestore no Google Cloud Console e crie o banco gratuito em
   `southamerica-east1`. Não habilite faturamento.
2. No Console do Firebase, habilite o provedor de e-mail/senha em Authentication.
3. Publique o frontend no Vercel:

   ```sh
   npm run build
   ```

   Importe o repositório Git no Vercel, selecione Vite, configure o comando
   `npm run build` e a pasta de saída `dist`. Cadastre no painel do Vercel as
   variáveis `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
   `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`,
   `VITE_FIREBASE_MESSAGING_SENDER_ID` e `VITE_FIREBASE_APP_ID` a partir do
   `.env` local. Não adicione `.env` ao Git.
4. Publique somente regras e índices do Firestore:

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

## Pendências para ativação

- **Firestore API/banco:** a CLI ainda não consegue acessar a API. Ative-a
  [no Google Cloud Console](https://console.developers.google.com/apis/api/firestore.googleapis.com/overview?project=toca-ba7bc)
  e crie o banco padrão na região `southamerica-east1`, sem habilitar billing.
- **Authentication:** habilite e-mail/senha no Console do Firebase.
- **Notificações:** avisos dentro do app funcionam em tempo real; notificações
  do sistema com o app fechado não fazem parte do modo Spark.
- **Vercel:** conecte o repositório Git, configure as variáveis de ambiente e
  publique com `npm run build` / `dist`.
- **Regras:** depois de ativar o Firestore, publique somente regras e índices
  com o comando acima.

O app tem cadastro/login, criação de casas, adição de moradores pelo UID
Firebase, lista sincronizada e atualização de status. Para adicionar alguém,
essa pessoa cria uma conta e compartilha o UID; o owner adiciona o UID na seção
**Moradores**.
