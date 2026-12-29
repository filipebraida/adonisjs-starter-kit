A tela **Usuários**, em Administração, lista todas as contas do app.

![A lista de usuários, com a busca, o filtro por papel e as ações de cada linha](images/users-list.png)

## Achar alguém

Escreva parte do nome ou do e-mail em **Pesquisar...**: a lista se atualiza enquanto você digita. O filtro **Papel** mostra só quem tem os papéis marcados. **Limpar filtros** volta a lista inteira. Clique no título de uma coluna para ordenar por ela.

## Adicionar ou convidar

**Adicionar** cria a conta na hora: você escreve o nome, o e-mail, escolhe o papel e, se quiser, uma senha. **Convidar** só pede o e-mail e o papel: a própria pessoa escolhe a senha.

O convite segue este caminho:

```mermaid
flowchart LR
  accTitle: O caminho de um convite
  accDescr: Você convida, a conta é criada, o e-mail de boas-vindas é enviado, a pessoa cria a senha e entra.
  A[Você convida] --> B[Conta criada]
  B --> C[E-mail de boas-vindas]
  C --> D[Ela cria a senha]
  D --> E[Ela entra]
```

Dar um papel acima de **Usuário** exige poder gerenciar papéis. Só um administrador torna outra pessoa administradora.

## Editar, excluir e entrar como

O menu **…** no fim de cada linha mostra só o que você pode fazer com aquela conta:

- **Editar** muda o nome, o e-mail, o papel ou a senha. Uma senha nova encerra as sessões da pessoa e exclui os tokens de API dela. A pessoa é avisada por e-mail de uma senha ou de um e-mail novo; neste caso, também no endereço anterior. Na sua própria conta, os dois pedem a sua senha atual.
- **Entrar como** abre o app como aquela pessoa, para ver o que ela vê. Uma faixa no topo avisa com quem você está, e **Voltar como** retorna à sua conta. Enquanto isso, a senha, o e-mail e os papéis da pessoa ficam como estão, e nenhum token de API é criado.
- **Ver atividade** abre o registro filtrado por aquela pessoa.
- **Excluir** apaga a conta. Para confirmar, você escreve o e-mail dela.

> [!WARNING]
> Excluir não tem volta. Se a pessoa só não deve mais entrar, considere tirar o papel dela em vez de excluir a conta.

Ninguém exclui a própria conta, e quem é gerente só adiciona e convida. A conta de um administrador só é editada, excluída ou assumida por outro administrador, mesmo que o seu papel permita isso nas demais.
