import { NavLink } from "react-router-dom";
import { ShieldCheck, Wallet } from "lucide-react";

const links = [
  { name: "Dashboard", path: "/" },
  { name: "Elections", path: "/elections" },
  { name: "Voting", path: "/voting" },
  { name: "Results", path: "/results" },
  { name: "Verification", path: "/verification" },
  { name: "Admin", path: "/admin" },
];

function Navbar() {
  return (
    <header className="navbar">
      <NavLink to="/" className="brand">
        <ShieldCheck size={27} />
        <span>VoteSecure</span>
      </NavLink>

      <nav className="nav-links">
        {links.map((link) => (
          <NavLink
            key={link.path}
            to={link.path}
            end={link.path === "/"}
            className={({ isActive }) =>
              isActive ? "nav-link active" : "nav-link"
            }
          >
            {link.name}
          </NavLink>
        ))}
      </nav>

      <button className="wallet-button" type="button">
        <Wallet size={17} />
        Connect Wallet
      </button>
    </header>
  );
}

export default Navbar;