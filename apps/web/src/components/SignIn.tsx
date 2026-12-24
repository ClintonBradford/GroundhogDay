import { useAuthActions } from '@convex-dev/auth/react';
import { useOauth, useSignInWithDiscord } from '@convex-dev/auth/methods/discord/react';
import { useQuery } from 'convex/react';
import { useState } from 'react';
import { api } from '../../convex/_generated/api';

/** "Continue with Discord", with the errors a start or a returning flow can report. */
export function SignInWithDiscord() {
  const { signIn } = useSignInWithDiscord(api.auth);
  const { flowError } = useOauth();
  const [startError, setStartError] = useState<string | null>(null);

  const flowMessage = (() => {
    if (flowError === null) return null;
    switch (flowError.error) {
      case 'ACCESS_DENIED':
        return 'Sign-in was cancelled.';
      case 'EXPIRED':
        return 'That sign-in took too long. Please try again.';
      case 'INVALID_FLOW':
        return "That sign-in can't be finished here. Please try again.";
      case 'OTHER_ERROR':
        console.error('Discord sign-in failed:', flowError.cause);
        return 'Something went wrong signing in. Please try again.';
      default:
        flowError satisfies never;
        return 'Something went wrong signing in. Please try again.';
    }
  })();

  return (
    <>
      {(flowMessage ?? startError) && (
        <p role="alert" className="alert">
          {flowMessage ?? startError}
        </p>
      )}
      <button
        type="button"
        className="button"
        onClick={async () => {
          setStartError(null);
          const result = await signIn();
          if (result.status === 'redirect') return;
          switch (result.userError.error) {
            case 'OTHER_ERROR':
              console.error('Discord sign-in failed to start:', result.userError.cause);
              setStartError("Couldn't start Discord sign-in. Please try again.");
              return;
            default:
              result.userError.error satisfies never;
              setStartError("Couldn't start Discord sign-in. Please try again.");
          }
        }}
      >
        Continue with Discord
      </button>
    </>
  );
}

/** Who is signed in, with a way out. */
export function SignedInAs() {
  const me = useQuery(api.users.me);
  const { signOut } = useAuthActions();
  return (
    <p className="muted">
      Signed in{me ? ` as ${me.name}` : ''} ·{' '}
      <button type="button" className="link" onClick={() => void signOut()}>
        sign out
      </button>
    </p>
  );
}
