import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, CircleX } from 'lucide-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { Toaster } from 'sonner';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { useTheme } from './lib/theme';
import './index.css';
import 'sonner/dist/styles.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => count < 2 && (!error?.response || error.response.status >= 500),
    },
  },
});

const TOAST_MS = 4000;

function ThemedToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      theme={resolved}
      position="top-center"
      richColors
      closeButton
      offset={0}
      mobileOffset={0}
      visibleToasts={1}
      icons={{
        success: <CircleCheck strokeWidth={2.25} aria-hidden />,
        error: <CircleX strokeWidth={2.25} aria-hidden />,
        warning: <CircleAlert strokeWidth={2.25} aria-hidden />,
      }}
      toastOptions={{ duration: TOAST_MS }}
    />
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
          <ThemedToaster />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
