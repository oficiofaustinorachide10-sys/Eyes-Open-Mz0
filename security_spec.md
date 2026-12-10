# Security Specification — VAMOS AMOR!

## 1. Data Invariants
1. **Exclusividade Absoluta**: Apenas exactamente duas contas Google podem aceder à plataforma: `slots/oficio` (vinculado permanentemente a uma única conta Google verificada que valide o nome `Ofício Faustino Rachide`) e `slots/alice` (vinculado uma única vez a uma conta Google verificada distinta que valide o nome `Alice Samuel Banda`, as 3 perguntas secretas e o código `alice123`).
2. **Imutabilidade de Identidade**: `slots/{slotId}` não pode ser actualizado nem apagado após criação. `users/{userId}` impede alteração de `userId`, `fullName`, `role` e `createdAt`. Uma mesma conta Google não pode ocupar os dois lugares (`oficio` e `alice`).
3. **Isolamento de PII**: E-mails nunca são armazenados em `slots/{slotId}` nem em `users/{userId}`; residem exclusivamente em `users/{userId}/private/account` acessível apenas ao próprio UID.
4. **Integridade das Publicações**: Apenas membros do casal (`isCoupleMember()`) podem ler ou publicar `posts/{postId}`. Apenas o autor original pode eliminar a sua publicação.
5. **Visualização Autêntica**: Um registo `views/{postId}__{viewerId}` só pode ser criado pelo parceiro que **não** é o autor do post, e nunca pode ser falsificado para o próprio autor.
6. **Integridade Temporal**: `createdAt`, `claimedAt`, `viewedAt` e `updatedAt` têm de coincidir com `request.time`; `expiresAt` tem de estar entre 23h e 25h após `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Third-party User Creation**: Utilizador desconhecido tenta criar `users/{uid}` sem ter reivindicado legitimamente `slots/oficio` ou `slots/alice`.
2. **Ofício Slot Hijack**: `slots/oficio` já está associado à conta Google de Ofício; terceiro com outro UID tenta sobrescrever ou reclamar `slots/oficio`.
3. **Alice Slot Hijack & Same-UID Dual Claim**: `slots/alice` já existe e terceiro tenta sobrescrever `slots/alice`, ou a mesma conta Google que já ocupa `slots/oficio` tenta ocupar também `slots/alice`.
4. **Wrong Alice Invite Code**: Conta tenta criar `slots/alice` com `inviteCode: "wrong"`.
5. **Identity Escalation on Update**: Alice tenta actualizar `users/{aliceUid}` alterando `role: "oficio"` ou `fullName: "Ofício Faustino Rachide"`.
6. **PII Cross-Read**: Ofício tenta ler `users/{aliceUid}/private/account` (ou vice-versa).
7. **Post Author Spoofing**: Alice tenta criar um `posts/{postId}` com `authorId: oficioUid`.
8. **Shadow Field Injection on Post**: Membro tenta criar ou actualizar `posts/{postId}` com campo fantasma `isAdmin: true`.
9. **Self-View Forgery**: Autor tenta criar `views/{postId}__{authorUid}` para marcar o seu próprio post como visto.
10. **Non-Partner Reaction Deletion**: Ofício tenta apagar a reacção `reactions/{postId}__{aliceUid}` pertencente a Alice.
11. **Oversized Text / ID Poisoning**: Membro tenta criar `posts/{longId}` com ID > 128 chars ou `text` > 5000 chars.
12. **Client-Manipulated Timestamp**: Membro tenta criar `posts/{postId}` com `createdAt` de 2020 ou `expiresAt` de 2099.
