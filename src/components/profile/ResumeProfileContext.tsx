"use client";

// Carries the id of the resume profile currently open on /profile down to the
// section forms, so "+ Add experience" etc. create rows in that profile.

import { createContext, useContext } from "react";

const ResumeProfileContext = createContext<number | null>(null);

export function ResumeProfileProvider({
  id,
  children,
}: {
  id: number;
  children: React.ReactNode;
}) {
  return <ResumeProfileContext.Provider value={id}>{children}</ResumeProfileContext.Provider>;
}

export function useResumeProfileId(): number | null {
  return useContext(ResumeProfileContext);
}
