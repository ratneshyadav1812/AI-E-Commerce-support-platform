import { Link, useLocation, useNavigate } from "react-router-dom";
import { Headphones, LogOut, ShieldAlert, LayoutDashboard, Ticket } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!user) return null;

  const isStaff = user.role === "support_agent" || user.role === "admin";

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={isStaff ? "/support" : "/dashboard"} className="brand">
          <span className="brand-badge">
            <Headphones size={18} />
          </span>
          <span>ShopAssist AI</span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          {!isStaff && (
            <Link
              to="/dashboard"
              className={`nav-link ${location.pathname === "/dashboard" ? "active" : ""}`}
            >
              <LayoutDashboard size={16} />
              My Dashboard
            </Link>
          )}
          {isStaff && (
            <>
              <Link
                to="/support"
                className={`nav-link ${location.pathname === "/support" ? "active" : ""}`}
              >
                <Ticket size={16} />
                Support Queue
              </Link>
              <Link
                to="/escalations"
                className={`nav-link ${location.pathname === "/escalations" ? "active" : ""}`}
              >
                <ShieldAlert size={16} />
                Escalations
              </Link>
            </>
          )}
        </nav>

        <div className="nav-user">
          <span className="user-chip">
            <strong>{user.name}</strong>
            <span className="badge badge-blue">{user.role.replace("_", " ")}</span>
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            <LogOut size={15} />
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
