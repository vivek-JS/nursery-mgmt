import React, { createContext, useContext } from "react";

const BoardUiContext = createContext({ fontScale: 1.12 });

export function BoardUiProvider({ fontScale, children }) {
  return <BoardUiContext.Provider value={{ fontScale }}>{children}</BoardUiContext.Provider>;
}

export function useBoardUi() {
  return useContext(BoardUiContext);
}

export function boardRem(base, scale = 1.12) {
  return `calc(${base} * ${scale})`;
}
