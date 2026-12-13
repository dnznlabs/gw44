// The package's library surface: what another project imports to resolve gateway URLs itself.
// A name is added here when a consumer needs it, not because the core exports it.
export { type Gateway, type GatewayOptions, type GatewayResult, createGateway } from "./core/gateway.ts";
export { type GatewayErrorKind, GatewayError } from "./core/errors.ts";
export { type GatewayResponse, type Rpc, RpcRevert } from "./core/ports.ts";
export { type Pins, parsePin, parsePins } from "./core/target.ts";
export { type Chains, type FetchRpcOptions, createFetchRpc } from "./adapters/rpc/fetch.ts";
export { type MemoryCalls, createMemoryRpc, memoryKey } from "./adapters/rpc/memory.ts";
