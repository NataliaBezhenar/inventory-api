# inventory-api

## Робота з тікетами

Тікет має номер і назву (наприклад `01-register`) та відповідний issue у GitHub Issues зі своїм номером.

1. Після implement тікет **чекає на рев'ю користувача**. Не вважай його виконаним і не закривай.
2. Познач тікет виконаним, лише коли користувач скаже, що рев'ю пройдено.
3. Тоді спершу закоміть усі незакомічені зміни цього тікета.
4. У GitHub Issues спершу запуш коміти, потім закрий issue.

### Коміти

- Повідомлення англійською у форматі Conventional Commits (`feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `chore:`).
- У комітах тікета вказуй його номер і назву, наприклад `feat(01-register): add user registration endpoint`.
- У GitHub Issues посилайся на номер issue, наприклад `Closes #12`.

### Специфікації фіч

Специфікація фічі — це її батьківський issue у GitHub Issues. Закритий issue специфікації означає завершену фічу: не читай специфікації завершених фіч (і їхні тікети), вони лише для архіву.

## Agent skills

### Issue tracker

Issues live in GitHub Issues (`gh` CLI). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
