# DateInput

The due-date control: a native date picker plus Clear (Q-034).

**Level:** Atom

**Use:** Due in Add task and the task drawer. Native `type="date"`, so the Windows picker, typing and screen readers all work.

**Avoid:** Not a free-text date field; the command bar handles words like "due Friday".

**You provide:** `value` (YYYY-MM-DD) or `defaultValue`, `onChange`, `onClear`, `disabled`, `invalid`, `id` (for its `Field`).

**States:** Empty (Clear disabled), with a date, disabled (archived), invalid, light and dark.

**Accessibility:** Labelled by its `Field`; Clear is named "Clear due date".
