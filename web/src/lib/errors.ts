import { BaseError, decodeErrorResult, type Hex, ContractFunctionRevertedError, HttpRequestError, InsufficientFundsError, TimeoutError, ResourceUnavailableRpcError, SwitchChainError, UserRejectedRequestError } from "viem";
import { curveAbi, kitAbi, picturesAbi, routerAbi } from "@/generated/abis";
import { chain, native } from "./network";

const known = [...routerAbi, ...curveAbi, ...kitAbi, ...picturesAbi].filter((x) => x.type === "error");

const declined = "You declined the request in your wallet. Nothing was sent.";
const waiting = "Your wallet already has a request waiting. Open it and answer that one first.";

const reasons: Record<string, string> = {
  InsufficientOutput: "The price moved past your slippage limit. Nothing was swapped. Try again, or raise the limit.",
  ExcessiveInput: "The price moved past your slippage limit. Nothing was swapped. Try again, or raise the limit.",
  InsufficientAmount: "The pool's ratio changed while you were confirming. Try again.",
  Expired: "The request waited too long and expired. Try again.",
  ClaimedRecently: "You already claimed today. You can claim again 24 hours after your last claim.",
  ERC20InsufficientBalance: "Your balance is too low for this amount.",
  InsufficientLiquidityMinted: "This amount is too small to add. Try a larger one.",
  InsufficientLiquidityBurned: "This amount is too small to remove. Try a larger one.",
  InvalidName: "The contract refused this name. Use English letters, digits and single spaces, up to 32 characters.",
  InvalidSymbol: "The contract refused this symbol. Use 2 to 10 English letters and digits.",
  InvalidSupply: "The contract refused this supply. Use a whole number from 1 to 1,000,000,000,000,000.",
  TooLittle: "The price moved past your slippage limit. Nothing was traded. Try again, or raise the limit.",
  AlreadyMoved: "This token has just moved to its pool. Trade it on the Swap page.",
  PoolNotOpenYet: "This pool opens by itself when the curve reaches its goal. Nobody can add to it before.",
  WouldBeLost: "Tokens sent to this address would be lost, so the token refused. To sell, use the Sell button.",
  PoolNotEmpty: "The move to the pool was stopped by a safety check. You can still sell on the curve.",
  BadPrice: "The test price could not be read, so no token can be created now. Trading is not affected.",
  WrongEnding: "The address found for this token did not match. Go back to the details and try again.",
  NotCreator: "Only the wallet that created this token can change its picture.",
  NotJpeg: "The contract refused this picture. Choose it again.",
  TooLarge: "The contract refused this picture because it is too large.",
  NoPicture: "This token has no picture to remove.",
  AlreadySeeded: "The first pools are already open.",
};

/** The network could not be reached. Wallets report their own failures differently, so this is never one of those. */
export const isOutage = (error: unknown) => error instanceof BaseError && Boolean(error.walk((e) => e instanceof HttpRequestError || e instanceof TimeoutError));

/** The gas estimate also sees trades that wait for the next block, so it can fail after a good dry run. It gives only a code. */
function nameOf(error: BaseError) {
  const data = (error.walk((e) => typeof (e as { data?: unknown }).data === "string") as { data?: Hex } | null)?.data;
  if (!data) return;
  try {
    return decodeErrorResult({ abi: known, data }).errorName;
  } catch {
    return; // a code from some other contract
  }
}

export function explain(error: unknown): string {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return declined;
    if (error.walk((e) => e instanceof ResourceUnavailableRpcError)) return waiting;
    if (error.walk((e) => e instanceof SwitchChainError || (e as Error)?.name === "ConnectorChainMismatchError")) return `Your wallet did not switch to ${chain.name}, so nothing was sent. Add or choose that network in your wallet, then try again.`;
    if (error.walk((e) => e instanceof InsufficientFundsError)) return `You need more ${native.symbol} to cover this and the network fee.`;
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && reasons[name]) return reasons[name];
      return `The contract refused this${name ? ` (${name})` : ""}. Nothing was changed.`;
    }
    const name = nameOf(error);
    if (name && reasons[name]) return reasons[name];
    if (isOutage(error)) return `${chain.name} is not answering, so this was not sent to your wallet. Try again when it returns.`;
    return error.shortMessage;
  }
  // Some wallets pass their own error through without our library naming it.
  const code = (error as { code?: number } | null)?.code;
  if (code === 4001) return declined;
  if (code === -32002) return waiting;
  return error instanceof Error ? error.message : "Something went wrong. Nothing was confirmed.";
}
