# Session summary — designing a class-keyed, type-safe EventEmitter

This was a **design discussion**, not a code-generation session. Claude was used as a
sounding board to reason through TypeScript's type system; the user wrote most of the
code themselves between exchanges. This doc captures the back-and-forth because the
reasoning is the real artifact.

## The starting point

The original emitter used event **instances** that bundled three concerns into one class:

```ts
abstract class AppEvents<TPayload> {
  abstract readonly name: string;          // identity
  abstract handle(payload: TPayload): void; // behavior
}

class UserLoggedIn implements AppEvents<UserLoggedInPayload> {
  readonly name = "UserLoggedIn";          // hand-written name
  handle(payload) { /* ... */ }
}

emitter.register(new UserLoggedIn());            // an instance
emitter.emit(new UserLoggedIn(), payload);       // a 2nd instance just to read .name
```

**The user's opening ask:** can `emit` take the class name (`UserLoggedIn`) and figure
out the rest internally — like PHP's `Str::className` — and only accept valid event
classes?

## The questions, in order, and what each resolved

### Q1. "Can I derive the event name from the class instead of hand-writing it?"
**Yes.** TypeScript's equivalent of PHP `Str::className` is `Class.name` — every class has
a `.name` property at runtime. So `readonly name = "UserLoggedIn"` is redundant; the
emitter reads `eventClass.name`. This also means `emit`/`register` take the **class**, not
an instance.

### Q2. "How do I make the signature only accept valid classes — must I keep a list of names?"
**No list, no enum.** Switch the parameter from the *instance* type to the *constructor*
type:

```ts
type EventConstruct<E> = new (...args: unknown[]) => E;
```

This is structural, like an interface — anything newable into an event is accepted; a
string or plain object is a compile error. Self-maintaining: any new event class is
automatically valid.

### Q3. "TypeError: eventClass is not a constructor — why?"
Because the call site was still passing **instances** (`new UserLoggedIn()`), then
`new eventClass()` tried to `new` an instance. Types are erased at runtime, so the
annotation can't prevent this. Compounding it: **`@swc/jest` transpiles without
type-checking**, so even a real type error wouldn't block the run — it surfaces as a
runtime crash. Fix: pass the class (`UserLoggedIn`), not an instance.

### Q4. "In production, one event has many handlers (OrderPlaced → AllocateInventory, ProcessPayment, SendOrderReceivedEmail). The current design can't do that."
Correct — the original class **is** its own single handler, so one event = one `handle()`.
The fix is to **split Event from Handler**: the event keeps identity + payload type; the
behavior moves to separate handler classes registered against the event. The map was
already `Map<string, Handler[]>`, so many-handlers needed no structural change — just a
change in what's stored.

### Q5. "Doesn't splitting lose the value of classes? Maybe an enum?"
**An enum is the weakest option** — a name with no payload type:

| Approach | Auto name | Payload type-safe | 1→many handlers |
|---|---|---|---|
| Enum of names | ✗ | ✗ | ✓ but untyped |
| Class with `handle()` (original) | ✓ | ✓ | ✗ one handler |
| **Event class + separate handlers** | ✓ | ✓ | ✓ |

Splitting **doesn't remove the class** — only the `handle()` method leaves it. The class
keeps its two valuable jobs: being the typed key and defining the payload shape.

### Q6. "Handlers need to be aware of the payload — so they need to know the event class."
Exactly — and that requirement settles the design. The handler is typed by the event:
`HandlerFor<OrderPlaced>`, with the payload derived from the event via `PayloadOf`. Then
`register`/`emit` enforce that handler, event, and payload all agree.

### Q7. "What does `declare` do in `declare readonly payload: {...}`?"
`declare` means **type-only — emit no runtime code**. The field exists for the type
system but is erased from the output JS. `payload` is a *phantom marker*: never read or
written, its only job is to carry the payload type so `PayloadOf` can extract it. Without
`declare`, you'd ship a useless always-`undefined` field on every event.

### Q8. "Should the event be a `type` instead of a class?"
**The event must be a class** (it needs runtime presence: it's passed as an argument and
its `.name` is the registry key — a `type` is erased and can't be passed). **The payload,
however, is genuinely just a type.** So: event = class, payload = type, and the `payload`
marker glues them.

### Q9. "How do I type the map field?"
The map key is a runtime string, but each event has a different payload — a single `Map`
can't express "value type depends on key value." So **erase inside the map, recover at the
boundary**:

```ts
private eventsMap = new Map<string, AnyHandler[]>();
```

### Q10. "With `HandlerFor<unknown>` I get: `PayloadOf<E>` not assignable to `never`."
This is the key gotcha. `PayloadOf<unknown>` evaluates
`unknown extends { payload: infer P } ? P : never` → **`never`** (because `unknown`
doesn't extend `{ payload }`). So `HandlerFor<unknown>` becomes `handle(payload: never)`,
and passing anything to it fails. **Fix:** don't route the map's value through `PayloadOf`
— store the erased shape directly:

```ts
type AnyHandler = { handle(payload: unknown): void };
```

`unknown` accepts any payload at the call site; the public generics keep real safety.

## The final design

- **Event** = class with a `declare readonly payload` marker; runtime presence is just the
  `Class.name` key.
- **`PayloadOf<E>`** extracts the payload type from the marker.
- **`HandlerFor<E>`** ties a handler to its event's payload.
- **Handlers** = classes implementing `HandlerFor<E>`, registered as instances; many per
  event.
- **`register`/`emit`** are generic over `E extends { payload: unknown }`, accept the
  event class via `EventConstruct<E>`, and enforce the payload — recovering full
  compile-time safety over a deliberately erased internal map (`AnyHandler[]`).

## Final code-gen contribution

Claude's only direct edits were to **the test file** (`event-emitter.spec.ts`): three
tests were commented out, still written against an abandoned string-based API
(`register("greet", fn)`). They were rewritten against the final class+handler API —
preserving their intent (ordered fan-out, payload delivery, event isolation) — and
`it.only` was removed so all four tests run. No source files were changed. All tests pass.

## Recurring themes worth remembering

- **Types are compile-time only.** Annotations can't prevent runtime errors; the value is
  what matters at runtime.
- **`@swc/jest` doesn't type-check.** Verify type guarantees with `npx tsc --noEmit`, not
  jest.
- **Erase internally, recover at the boundary.** Homogeneous storage (`AnyHandler`) +
  generic method signatures is the standard pattern for heterogeneous, key-dependent
  value types.
- **Phantom markers + conditional types** (`declare readonly payload` + `PayloadOf`) let a
  runtime class carry a type without carrying data.
