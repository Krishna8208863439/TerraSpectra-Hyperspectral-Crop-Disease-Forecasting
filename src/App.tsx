import { useEffect, useState } from 'react';
import { api } from './api';
import { AuthModal } from './components/AuthModal';
import { PublicSite } from './components/PublicSite';
import { Workbench } from './components/Workbench';
import type { SessionInfo } from './types';

export default function App() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [adminClaimed, setAdminClaimed] = useState<boolean>(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [view, setView] = useState<'public' | 'workbench'>('public');

  useEffect(() => {
    api
      .getAuthStatus()
      .then((res) => {
        setAdminClaimed(res.adminClaimed);
        if (res.session) {
          setSession(res.session);
        }
      })
      .catch(() => {});
  }, []);

  const handleAuthenticated = (newSession: SessionInfo) => {
    setSession(newSession);
    if (newSession.role === 'admin') {
      setAdminClaimed(true);
    }
    setView('workbench');
  };

  const handleSignOut = async () => {
    await api.logout();
    setSession(null);
    setView('public');
  };

  if (view === 'workbench' && session) {
    return (
      <Workbench
        session={session}
        onExitToPublic={() => setView('public')}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <>
      <PublicSite
        session={session}
        onOpenAuth={() => setAuthModalOpen(true)}
        onEnterWorkbench={() => setView('workbench')}
      />
      <AuthModal
        isOpen={authModalOpen}
        adminClaimed={adminClaimed}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </>
  );
}
