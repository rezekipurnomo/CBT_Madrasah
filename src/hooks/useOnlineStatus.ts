import { useEffect, useState } from 'react';
import { getServiceWorkerState, subscribeServiceWorker, ServiceWorkerState } from '../utils/pwaService';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function useServiceWorkerStatus(): ServiceWorkerState {
  const [state, setState] = useState<ServiceWorkerState>(() => getServiceWorkerState());

  useEffect(() => {
    return subscribeServiceWorker(setState);
  }, []);

  return state;
}
