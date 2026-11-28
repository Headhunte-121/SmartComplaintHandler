/** Root component: theme and authentication providers around the router. */
import React, { useEffect } from 'react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import AppRouter from './router/AppRouter';
import { fetchAndCacheCampusBuildings } from './data/iiitnrCampusData';

export default function App() {
  useEffect(() => {
    // Automatically load database campus infrastructure on mount
    fetchAndCacheCampusBuildings().catch((err) => {
      console.warn('Campus infrastructure background load notice:', err);
    });
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ThemeProvider>
  );
}
