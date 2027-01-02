import type { ReactNode } from "react";
import type { CheckoutState } from "./checkoutState";

export type StoppedState = Extract<
  CheckoutState,
  {
    stage:
      | "timeUp"
      | "expired"
      | "stopped"
      | "alreadyPaid"
      | "none"
      | "failed"
      | "beingConfirmed"
      | "settling"
      | "paymentFailed";
  }
>;

type Failed = Extract<StoppedState, { stage: "failed" }>;

export type StoppedMessage = { title: string; text: ReactNode };

type Reason<S extends StoppedState> = Exclude<S["stage"], "failed"> | Failed["why"];

/** What the guest reads for each reason they can't pay now. */
export type StoppedTexts<S extends StoppedState = StoppedState> = Record<Reason<S>, StoppedMessage>;

export const messageFor = <S extends StoppedState>(texts: StoppedTexts<S>, state: S): StoppedMessage =>
  texts[(state.stage === "failed" ? state.why : state.stage) as Reason<S>];
