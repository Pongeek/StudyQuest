// Stand-in for @clerk/nextjs in end-to-end tests only (see next.config.ts).
import type { ReactNode } from "react";

export const ClerkProvider = ({ children }: { children: ReactNode }) => <>{children}</>;
export const UserButton = () => <span>Test user</span>;
export const SignIn = () => <p>Sign in</p>;
export const SignUp = () => <p>Sign up</p>;
