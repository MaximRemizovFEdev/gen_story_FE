"use client";

import React, { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { GenerationFlowState, NormalizedOperation } from "../types/ApiService";
import { useGenerationProcess } from "./useGenerationProcess";

type InferredGenerationProcessValue = ReturnType<typeof useGenerationProcess>;
type GenerationProcessValue = Omit<
  InferredGenerationProcessValue,
  "activeFlow" | "activeOperation" | "recoverOperation" | "retryFailedGeneration"
> & {
  activeFlow: GenerationFlowState | null;
  activeOperation: NormalizedOperation | null;
  recoverOperation: (
    draftId?: string | null,
    options?: { explicit?: boolean; signal?: AbortSignal },
  ) => Promise<NormalizedOperation | null>;
  retryFailedGeneration: () => Promise<{ draftId: string; operation?: unknown } | null> | null;
};
const GenerationProcessContext = createContext<GenerationProcessValue | null>(null);

export function GenerationProcessProvider({ children }: { children: ReactNode }) {
  const value = useGenerationProcess() as GenerationProcessValue;
  return (
    <GenerationProcessContext.Provider value={value}>
      {children}
    </GenerationProcessContext.Provider>
  );
}

export function useGenerationProcessContext() {
  const value = useContext(GenerationProcessContext);
  if (!value) {
    throw new Error(
      "useGenerationProcessContext must be used inside GenerationProcessProvider",
    );
  }
  return value;
}
