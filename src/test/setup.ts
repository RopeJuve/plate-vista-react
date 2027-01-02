import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import "./setupMsw";

// Stripe's fields can't run here. The wrapper's own test unmocks it.
vi.mock("../features/checkout/StripePaymentFields", () => import("../mocks/FakePaymentFields"));

afterEach(() => cleanup());
