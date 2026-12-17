import { useNavigate } from "react-router-dom";

import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Global, non-dismissible modal shown anywhere in the app when the JWT
 * expires mid-session (401 from any authenticated API call, or — once the
 * real-time module wires this up — a rejected WebSocket auth handshake).
 * Mounted once in the app shell (see App.tsx).
 */
export function SessionExpiredModal() {
  const { sessionExpired, returnTo, acknowledgeSessionExpired } = useAuth();
  const navigate = useNavigate();

  function handleLoginAgain() {
    acknowledgeSessionExpired();
    navigate("/login", { state: { returnTo } });
  }

  return (
    <Dialog open={sessionExpired}>
      <DialogContent
        hideCloseButton
        // Non-dismissible: block Escape and outside-click so this can only
        // close via the explicit "Log in again" action.
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogTitle>Your session has expired</DialogTitle>
        <DialogDescription>
          For your security, you've been logged out. Log in again to continue where you left off.
        </DialogDescription>
        <Button className="mt-6 w-full" onClick={handleLoginAgain}>
          Log in again
        </Button>
      </DialogContent>
    </Dialog>
  );
}
