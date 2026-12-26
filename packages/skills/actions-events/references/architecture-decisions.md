# Decide what deserves a separate abstraction

State the rule in domain terms before choosing a file. Look at real callers, including commands and workflows. Ask which change would force them to change together. A second caller is neither necessary nor sufficient for a service.

## Worked example: delete invitations

`CreateUser` and `InviteUser` both create accounts. Only invitations create a week-long token, choose welcome text and announce registration. Keep those steps in `users/actions/invite_user.ts`. A `UserService.create({ invite, skipMail, ... })` would make the remaining registration paths responsible for invitation choices.

Both paths must forbid unauthorized grants. That rule relates an executor, the role catalog and the account. `auth/services/role_assignments.ts` owns it alongside role replacement through the Authz store. `createWithRole` creates the account itself so the default-role exemption cannot be applied to an existing account. `replace` protects against self-demotion and audits actual changes. Neither decides whether to invite anyone.

Delete invitations: remove their route, endpoint, action, UI and specs. Search for event producers and consumers before removing bindings, workflows, translations or mail. Creation still uses the same initial-grant rule. Password reset still needs tokens. If a remaining wrapper only forwards a call, inline it. Run codegen, typecheck, lint and the surviving behavior tests; dynamic bindings need explicit checks.

## Counterexamples

- A screen-specific ordering choice stays in its query. Similar syntax on another screen is insufficient reason for a configurable sorting framework.
- An order that cannot be cancelled after delivery should check its own state in `order.cancel()`. A service that merely calls that method adds a hop.
- A price conversion with an independent exchange policy may justify a service even with one caller. A future payment vendor alone does not justify a hierarchy of adapters.
- When removing a feature, preserve migrations already applied in deployed systems. Decide separately how to retire data and outstanding durable runs.

## Why these choices

- Eric Evans, _Domain-Driven Design_ (2003), chapter 5: a domain service names an operation without a natural entity or value-object owner. Keep business state on the participants. A transaction client is scoped to one operation.
- Martin Fowler: [Transaction Script](https://martinfowler.com/eaaCatalog/transactionScript.html) explains simple procedural use cases; [Active Record](https://martinfowler.com/eaaCatalog/activeRecord.html) fits Lucid. [Anemic Domain Model](https://martinfowler.com/bliki/AnemicDomainModel.html) explains the cost of moving every invariant out of the entity.
- [YAGNI](https://martinfowler.com/bliki/Yagni.html) and Sandi Metz's [The Wrong Abstraction](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction): defer speculative variation; separate callers when flags encode different business intents.
- [Easy to delete](https://programmingisterrible.com/post/139222674273/write-code-that-is-easy-to-delete) and [Vertical Slice Architecture](https://www.jimmybogard.com/vertical-slice-architecture/): group behavior by lifetime even when the framework organizes files by layer.
- [Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html): keep HTTP out of the use case. This starter deliberately retains Lucid rather than requiring a repository for every model.
