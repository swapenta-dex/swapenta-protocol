import { BaseError, ContractFunctionRevertedError, InsufficientFundsError, UserRejectedRequestError } from "viem";
import { native } from "./network";

const reasons: Record<string, string> = {
  InsufficientOutput: "The price moved past your slippage limit. Nothing was swapped. Try again, or raise the limit.",
  ExcessiveInput: "The price moved past your slippage limit. Nothing was swapped. Try again, or raise the limit.",
  InsufficientAmount: "The pool's ratio changed while you were confirming. Try again.",
  Expired: "The request waited too long and expired. Try again.",
  ClaimedRecently: "You already claimed today. You can claim again 24 hours after your last claim.",
  ERC20InsufficientBalance: "Your balance is too low for this amount.",
  InsufficientLiquidityMinted: "This amount is too small to add. Try a larger one.",
  InsufficientLiquidityBurned: "This amount is too small to remove. Try a larger one.",
  AlreadySeeded: "The first pools are already open.",
};

export function explain(error: unknown): string {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return "You declined the request in your wallet. Nothing was sent.";
    if (error.walk((e) => e instanceof InsufficientFundsError)) return `You need more ${native.symbol} to cover this and the network fee.`;
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && reasons[name]) return reasons[name];
      return `The contract refused this${name ? ` (${name})` : ""}. Nothing was changed.`;
    }
    return error.shortMessage;
  }
  return error instanceof Error ? error.message : "Something went wrong. Nothing was confirmed.";
}
