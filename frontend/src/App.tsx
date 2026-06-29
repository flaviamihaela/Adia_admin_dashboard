import { GoogleLogin, googleLogout } from "@react-oauth/google";
import { jwtDecode } from "./jwt";
import { useAuth } from "./auth";
import { GalleryPanel } from "./GalleryPanel";

export function App() {
  const { isAuthenticated, login, logout, email, name, picture } = useAuth();

  if (!isAuthenticated) {
    return (
      <div className="login-page">
        <div className="login-card">
          <h1>adia.club</h1>
          <p className="muted">Admin dashboard</p>
          <GoogleLogin
            onSuccess={(res) => {
              if (!res.credential) return;
              const profile = jwtDecode(res.credential);
              if (profile?.email) {
                login(res.credential, {
                  email: profile.email,
                  name: profile.name,
                  picture: profile.picture,
                });
              }
            }}
            onError={() => {}}
            useOneTap
          />
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          adia.club admin
        </div>
        <div className="user-menu">
          {picture && <img src={picture} alt="" className="avatar" />}
          <span>{name ?? email}</span>
          <button
            className="btn ghost"
            onClick={() => {
              googleLogout();
              logout();
            }}
          >
            Sign out
          </button>
        </div>
      </header>
      <main>
        <GalleryPanel />
      </main>
    </div>
  );
}
