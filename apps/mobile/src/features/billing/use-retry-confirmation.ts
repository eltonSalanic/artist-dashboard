import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { storeHasSubscription } from '@/features/billing/purchases';
import { reportError } from '@/lib/report-error';

/**
 * "Try again" while a purchase waits on the API. Polling again only helps if
 * the store still has the subscription; once it has ended (test subscriptions
 * end within the hour), the API can never agree, and the screen sat on
 * "Try again" for good. So ask the store first: still subscribed waits again,
 * ended goes back to the buy button.
 */
export function useRetryConfirmation(
  userId: string,
  { confirm, reset }: { confirm: () => void; reset: () => void },
) {
  const [retrying, setRetrying] = useState(false);

  const retry = useCallback(async () => {
    setRetrying(true);
    try {
      if (await storeHasSubscription(userId)) {
        confirm();
      } else {
        reset();
        Alert.alert(
          'Your subscription has ended',
          'There’s nothing to confirm any more. Subscribe again to open the band back up.',
        );
      }
    } catch (error) {
      // The store couldn't be asked: polling the API again is the best left.
      reportError(error, { where: 'billing.retryConfirmation' });
      confirm();
    } finally {
      setRetrying(false);
    }
  }, [userId, confirm, reset]);

  return { retry, retrying };
}
