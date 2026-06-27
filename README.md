# event-emitter

A small, type-safe event emitter for TypeScript where **events are classes** and a
single event can fan out to **many handlers**.

The design goal: emit and register against the **event class itself** (e.g.
`OrderPlaced`) and let the emitter derive everything else — the event name, the payload
type, the matching handlers — internally, with full compile-time safety and **no string
keys, no enums, and no hand-maintained registry of event names**.

## Core ideas

- **The event is a class.** It exists at runtime purely as the registry key (via
  `Class.name`) and carries its payload type as a phantom marker. It is never `new`ed by
  the emitter.
- **The payload is a type**, declared on the event as `declare readonly payload: {...}`.
  `declare` erases the field at runtime — it's a type-only marker, so nothing ships.
- **Handlers are classes** that implement `HandlerFor<TEvent>` (a single
  `handle(payload)` method). Register as many as you like against one event.
- **Type-safety is recovered at the boundary.** The internal map is intentionally
  homogeneous (`AnyHandler[]`); the precise per-event payload type is re-applied through
  generic `register` / `emit` signatures, so callers always get the exact type and the
  internal `unknown` never leaks out.

## Usage

```ts
import { EventEmitter } from "./src/event-emitter";
import { OrderPlaced, AllocateInventory, SendOrderReceivedEmail } from "./src/events";

const emitter = new EventEmitter();

// One event, many handlers.
emitter.register(OrderPlaced, new AllocateInventory());
emitter.register(OrderPlaced, new SendOrderReceivedEmail());

// Pass the event CLASS + a payload. The payload is type-checked against the event.
emitter.emit(OrderPlaced, { orderId: "1001" });
// → both handlers run, in registration order
```

What the compiler enforces:

```ts
emitter.emit(OrderPlaced, { userId: "u1" });        // ❌ wrong payload shape
emitter.emit("OrderPlaced", { orderId: "1" });      // ❌ string is not an event class
emitter.register(UserLoggedIn, new AllocateInventory()); // ❌ handler's event ≠ event
```

## Defining an event and its handlers

```ts
// events.ts
import { HandlerFor, PayloadOf } from "./types";

class OrderPlaced {
  declare readonly payload: { orderId: string }; // type-only marker, erased at runtime
}

class AllocateInventory implements HandlerFor<OrderPlaced> {
  handle(payload: PayloadOf<OrderPlaced>): void {
    // payload is { orderId: string }
    console.log(`AllocateInventory for orderId ${payload.orderId}`);
  }
}
```

## The type plumbing (`types.ts`)

```ts
type PayloadOf<TEvent>     = TEvent extends { payload: infer P } ? P : never;
type EventConstruct<E>     = new (...args: unknown[]) => E;
type AnyHandler            = { handle(payload: unknown): void };
interface HandlerFor<TEvent> { handle(payload: PayloadOf<TEvent>): void }
```

- `PayloadOf<E>` extracts the payload type from an event class via the `payload` marker.
- `EventConstruct<E>` is "a class whose instances are `E`" — used to accept the class,
  not an instance.
- `AnyHandler` is the erased shape stored in the map (handler that accepts `unknown`);
  this is the deliberate widening that keeps the map homogeneous.
- `HandlerFor<E>` ties a handler's `handle` parameter to that event's payload.

> **Why `AnyHandler` / `unknown` and not `HandlerFor<unknown>`?**
> `PayloadOf<unknown>` resolves to `never` (since `unknown` doesn't extend
> `{ payload: ... }`), which would make `handle` accept `never` and break every call
> site. Storing handlers as `{ handle(payload: unknown) }` avoids that while keeping the
> public generics precise. See `SESSION.md` for the full reasoning.

## The emitter (`event-emitter.ts`)

```ts
export class EventEmitter {
  private eventsMap = new Map<string, AnyHandler[]>();

  public register<E extends { payload: unknown }>(
    eventClass: EventConstruct<E>,
    handler: HandlerFor<E>,
  ): void { /* keyed by eventClass.name */ }

  public emit<E extends { payload: unknown }>(
    eventClass: EventConstruct<E>,
    payload: PayloadOf<E>,
  ): void { /* look up by name, run every handler */ }
}
```

The `E extends { payload: unknown }` constraint is what makes only real event classes
assignable — that's the "valid classes only" guarantee, enforced structurally.

## Project layout

```
src/
  types.ts               PayloadOf, EventConstruct, AnyHandler, HandlerFor
  events.ts              OrderPlaced event + AllocateInventory / SendOrderReceivedEmail handlers
  event-emitter.ts       EventEmitter (register / emit)
  event-emitter.spec.ts  Jest tests
```

## Running tests

```sh
npm test     # bunx jest
```

> **Note:** tests run through `@swc/jest`, which **strips types without type-checking**.
> A type error will not fail the test run — it surfaces at runtime or not at all. To
> verify the compile-time guarantees above, run a type-check separately:
>
> ```sh
> npx tsc --noEmit
> ```

## Known trade-offs

- **Minification:** the registry key is `Class.name`. If events are ever shipped through
  a minifier that renames classes, names can collide. Not an issue for this Node/Bun/Jest
  setup; add an explicit `static eventName` fallback if that ever changes.
- **Runtime payload validation is out of scope.** Payload types are erased at runtime, so
  untrusted input (HTTP bodies, queues) should be validated at the I/O boundary with a
  schema library (Zod/Valibot). The emitter only guarantees compile-time correctness.
- **Handlers are classes only** (no plain functions) and the payload is passed separately
  at `emit` time (events don't carry their own data). Both were deliberate scoping
  choices — see `SESSION.md`.
