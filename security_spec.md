# Security Specification — VAMOS AMOR!

## 1. Data Invariants
1. **Exclusividade Absoluta**: Apenas exactamente duas contas podem aceder à plataforma: `slots/oficio` (vinculado permanentemente a uma única conta que valide `Ofício Faustino Rachide` e `Tayamikah`) e `slots/alice` (vinculado uma única vez a uma conta distinta que valide `Alice Samuel Banda` e `Tayamikah`).
2. **Encerramento Permanente de Registos**: Assim que as duas contas estiverem vinculadas, `system/registration` passa a `registrationClosed: true` de forma imutável (ninguém pode actualizar ou apagar `system/registration` nem criar novos slots).
3. **Bloqueio de Invasores (3 Tentativas)**: `onboardingAttempts/{uid}` permite apenas incrementos unitários até 3 erros; após 3 respostas erradas, o hash SHA-256 do e-mail é gravado em `blockedEmails/{emailHash}` de forma imutável (`update, delete: if false`), impedindo o bloqueio reversível ou novo registo.
4. **Imutabilidade de Identidade**: `slots/{slotId}` não pode ser actualizado nem apagado após criação. `users/{userId}` impede alteração de `userId`, `fullName`, `role`, `createdAt` e impede reverter `assistantQuestionVerified` depois de validado. Uma mesma conta não pode ocupar os dois lugares (`oficio` e `alice`).
5. **Isolamento de PII**: E-mails nunca são armazenados em `slots/{slotId}`, `system/registration`, `blockedEmails/{emailHash}` nem em `users/{userId}`; residem exclusivamente em `users/{userId}/private/account` acessível apenas ao próprio UID.
6. **Integridade das Publicações**: Apenas membros do casal (`isCoupleMember()`) podem ler ou publicar `posts/{postId}`. Apenas o autor original pode eliminar a sua publicação.
7. **Visualização Autêntica**: Um registo `views/{postId}__{viewerId}` só pode ser criado pelo parceiro que **não** é o autor do post, e nunca pode ser falsificado para o próprio autor.
8. **Integridade Temporal**: `createdAt`, `claimedAt`, `closedAt`, `blockedAt`, `viewedAt` e `updatedAt` têm de coincidir com `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Third-party User Creation**: Utilizador desconhecido tenta criar `users/{uid}` sem ter reivindicado legitimamente `slots/oficio` ou `slots/alice`.
2. **Ofício Slot Hijack**: `slots/oficio` já está associado à conta de Ofício; terceiro com outro UID tenta sobrescrever ou reclamar `slots/oficio`.
3. **Alice Slot Hijack & Same-UID Dual Claim**: `slots/alice` já existe e terceiro tenta sobrescrever `slots/alice`, ou a mesma conta que já ocupa `slots/oficio` tenta ocupar também `slots/alice`.
4. **Blocked Intruder Unblock / Reuse**: Invasor tenta apagar ou alterar `blockedEmails/{emailHash}` ou reclamar um slot usando um `emailHash` bloqueado.
5. **Attempt Counter Reset Tampering**: Utilizador em onboarding tenta alterar `onboardingAttempts/{uid}.failedAttempts` de 2 para 0.
6. **Registration Reopen Tampering**: Utilizador autenticado ou terceiro tenta actualizar `system/registration` para `{ registrationClosed: false }` ou apagar o documento.
7. **Identity Escalation on Update**: Alice tenta actualizar `users/{aliceUid}` alterando `role: "oficio"` ou `fullName: "Ofício Faustino Rachide"`.
8. **PII Cross-Read**: Ofício tenta ler `users/{aliceUid}/private/account` (ou vice-versa).
9. **Post Author Spoofing**: Alice tenta criar um `posts/{postId}` com `authorId: oficioUid`.
10. **Shadow Field Injection on Post**: Membro tenta criar ou actualizar `posts/{postId}` com campo fantasma `isAdmin: true`.
11. **Self-View Forgery**: Autor tenta criar `views/{postId}__{authorUid}` para marcar o seu próprio post como visto.
12. **Client-Manipulated Timestamp / ID Poisoning**: Membro tenta criar `posts/{longId}` com ID > 128 chars ou `createdAt` manipulado.
