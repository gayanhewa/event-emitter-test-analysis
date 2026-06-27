import { HandlerFor, PayloadOf } from "./types";

class OrderPlaced {
  declare readonly payload: { orderId: string };
}

class AllocateInventory implements HandlerFor<OrderPlaced> {
  handle(payload: PayloadOf<OrderPlaced>): void {
    console.log(`AllocateInventory for orderId ${payload.orderId}`);
  }
}

class SendOrderReceivedEmail implements HandlerFor<OrderPlaced> {
  handle(payload: PayloadOf<OrderPlaced>): void {
    console.log(`SendOrderReceivedEmail for orderId ${payload.orderId}`);
  }
}

export { OrderPlaced, AllocateInventory, SendOrderReceivedEmail };
