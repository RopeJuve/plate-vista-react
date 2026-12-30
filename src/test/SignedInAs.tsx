import { useEffect, type ReactNode } from "react";
import { useAuth } from "../contexts/AuthContext";

/** What `PrivateRoute` tells the screens about who signed in. */
const SignedInAs = ({ role, position, children }: { role: string; position?: string; children: ReactNode }) => {
  const { user, setUser } = useAuth();
  useEffect(() => setUser({ _id: "employee-1", role, position }), [role, position, setUser]);
  return user ? <>{children}</> : null;
};

export default SignedInAs;
